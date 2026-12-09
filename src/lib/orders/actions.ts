"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isStoreOwner } from "@/lib/store";
import { createPreference, mercadoPagoEnabled } from "@/lib/mercadopago";
import { variantLabel } from "@/lib/listings";
import { ORDER_RESERVATION_MINUTES, SHIPPING_COST_COP } from "@/lib/site";
import { quoteCart, type QuoteLine } from "@/lib/orders/quote";
import { cartLinesSchema, checkoutSchema } from "@/lib/validation/checkout";
import type { Json, OrderFulfillment } from "@/types/database";

/** Precio y stock actuales del carrito (el carrito vive en el navegador). */
export async function getCartQuote(raw: unknown): Promise<QuoteLine[]> {
  const parsed = cartLinesSchema.safeParse(raw);
  if (!parsed.success) return [];
  return quoteCart(parsed.data);
}

export type CheckoutState = {
  error?: string;
  fieldErrors?: Partial<Record<string, string>>;
  /** Lo que se envió, para no vaciar el formulario si hay un error. */
  values?: Partial<Record<string, string>>;
};

const FORM_FIELDS = [
  "buyer_name",
  "buyer_email",
  "buyer_phone",
  "ship_department",
  "ship_city",
  "ship_address",
  "ship_notes",
] as const;

function labelFromKey(key: string | null): string | null {
  if (!key) return "Deck completo";
  const [language, finish, stamp] = key.split("|");
  return variantLabel({ language, finish, stamp });
}

/** Traduce los errores de create_order (`codigo:Nombre`) a un mensaje. */
function orderErrorMessage(msg: string): string {
  const m = /(sin_stock|no_disponible|linea_invalida|carrito_vacio):?([^\n]*)/.exec(msg);
  const name = m?.[2]?.trim();
  switch (m?.[1]) {
    case "sin_stock":
      return `No queda suficiente stock de “${name}”. Revisa tu carrito.`;
    case "no_disponible":
      return `“${name}” ya no está disponible. Quítalo del carrito.`;
    case "linea_invalida":
      return `Hay un producto del carrito que cambió (“${name}”). Quítalo y vuelve a agregarlo.`;
    case "carrito_vacio":
      return "Tu carrito está vacío.";
    default:
      return "No pudimos crear tu pedido. Intenta de nuevo.";
  }
}

export async function startCheckout(
  _prev: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const values = Object.fromEntries(
    FORM_FIELDS.map((k) => [k, String(formData.get(k) ?? "")]),
  );
  const fail = (s: Omit<CheckoutState, "values">): CheckoutState => ({ ...s, values });

  if (!mercadoPagoEnabled()) {
    return fail({ error: "Los pagos en línea todavía no están disponibles." });
  }

  let cartRaw: unknown;
  try {
    cartRaw = JSON.parse(String(formData.get("cart") ?? "[]"));
  } catch {
    cartRaw = [];
  }
  const cart = cartLinesSchema.safeParse(cartRaw);
  if (!cart.success) {
    return fail({ error: cart.error.issues[0]?.message ?? "Carrito no válido." });
  }

  const parsed = checkoutSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const k = String(issue.path[0] ?? "form");
      fieldErrors[k] ??= issue.message;
    }
    return fail({ error: "Revisa los datos del formulario.", fieldErrors });
  }
  const input = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const admin = createAdminClient();
  const shipping = input.delivery === "shipping" ? SHIPPING_COST_COP : 0;
  const { data: created, error } = await admin.rpc("create_order", {
    payload: {
      buyer_id: user?.id ?? null,
      buyer_name: input.buyer_name,
      buyer_email: input.buyer_email,
      buyer_phone: input.buyer_phone.replace(/\s/g, ""),
      delivery: input.delivery,
      ship_department: input.delivery === "shipping" ? input.ship_department : null,
      ship_city: input.delivery === "shipping" ? input.ship_city : null,
      ship_address: input.delivery === "shipping" ? input.ship_address : null,
      ship_notes: input.ship_notes ?? null,
      shipping_cop: shipping,
      minutes: ORDER_RESERVATION_MINUTES,
      items: cart.data.map((l) => ({
        listing_id: l.listingId,
        variant_key: l.variantKey,
        variant_label: labelFromKey(l.variantKey),
        quantity: l.quantity,
      })),
    } as Json,
  });
  if (error || !created) {
    return fail({ error: orderErrorMessage(error?.message ?? "") });
  }

  const order = created as { id: string; access_token: string; total_cop: number };
  const [{ data: items }, { data: row }] = await Promise.all([
    admin
      .from("order_items")
      .select("id, card_name, variant_label, image_url, unit_price_cop, quantity")
      .eq("order_id", order.id),
    admin.from("orders").select("expires_at").eq("id", order.id).single(),
  ]);

  let initPoint: string;
  try {
    const pref = await createPreference({
      orderId: order.id,
      accessToken: order.access_token,
      items: [
        ...(items ?? []).map((i) => ({
          id: i.id,
          title: i.variant_label ? `${i.card_name} (${i.variant_label})` : i.card_name,
          quantity: i.quantity,
          unit_price: i.unit_price_cop,
          picture_url: i.image_url,
        })),
        ...(shipping > 0
          ? [{ id: "envio", title: "Envío nacional", quantity: 1, unit_price: shipping }]
          : []),
      ],
      payer: {
        name: input.buyer_name,
        email: input.buyer_email,
        phone: input.buyer_phone.replace(/\s/g, ""),
      },
      expiresAt: new Date(row?.expires_at ?? Date.now() + ORDER_RESERVATION_MINUTES * 60_000),
    });
    initPoint = pref.init_point;
    await admin
      .from("orders")
      .update({ mp_preference_id: pref.id, mp_init_point: pref.init_point })
      .eq("id", order.id);
  } catch (e) {
    console.error("[checkout] Mercado Pago:", e);
    // Libera ya la reserva: el pedido no llegó a tener link de pago.
    await admin
      .from("orders")
      .update({ expires_at: new Date(0).toISOString() })
      .eq("id", order.id);
    await admin.rpc("release_expired_orders");
    return fail({ error: "No pudimos conectar con Mercado Pago. Intenta de nuevo en un momento." });
  }

  revalidatePath("/explorar");
  redirect(initPoint);
}

const FULFILLMENT: [OrderFulfillment, ...OrderFulfillment[]] = [
  "new",
  "ready",
  "shipped",
  "delivered",
  "cancelled",
];

/** La tienda marca el despacho de un pedido pagado. */
export async function setOrderFulfillment(
  orderId: string,
  fulfillment: string,
  tracking?: string,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!(await isStoreOwner(user?.id))) return { ok: false, error: "No autorizado." };

  const parsed = z
    .object({
      orderId: z.uuid(),
      fulfillment: z.enum(FULFILLMENT),
      tracking: z.string().trim().max(120).optional(),
    })
    .safeParse({ orderId, fulfillment, tracking });
  if (!parsed.success) return { ok: false, error: "Datos no válidos." };

  const { error } = await createAdminClient()
    .from("orders")
    .update({
      fulfillment: parsed.data.fulfillment,
      ...(parsed.data.tracking !== undefined
        ? { tracking: parsed.data.tracking || null }
        : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.orderId);
  if (error) return { ok: false, error: "No se pudo guardar." };

  revalidatePath("/panel/pedidos");
  return { ok: true };
}
