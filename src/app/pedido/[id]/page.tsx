import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { CheckCircle2Icon, ClockIcon, AlertTriangleIcon, XCircleIcon } from "lucide-react";

import { createAdminClient } from "@/lib/supabase/admin";
import { syncPayment } from "@/lib/orders/sync";
import { formatCOP } from "@/lib/listings";
import { Button } from "@/components/ui/button";
import { CardThumb } from "@/components/cards/card-thumb";
import { ClearCart } from "@/components/cart/clear-cart";

export const metadata: Metadata = {
  title: "Tu pedido",
  robots: { index: false },
};

/** Fuera del componente: la página es dinámica (lee el pedido en cada visita). */
function isPast(iso: string) {
  return new Date(iso).getTime() <= Date.now();
}

function sameToken(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export default async function PedidoPage({
  params,
  searchParams,
}: PageProps<"/pedido/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t : "";
  const paymentId = typeof sp.payment_id === "string" ? sp.payment_id : null;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !token) notFound();

  const admin = createAdminClient();
  const load = () =>
    admin.from("orders").select("*").eq("id", id).maybeSingle().then((r) => r.data);

  let order = await load();
  if (!order || !sameToken(order.access_token, token)) notFound();

  // Al volver de Mercado Pago: aplica el pago ya (el webhook puede tardar o,
  // en local, no llegar). syncPayment consulta el pago a la API de MP.
  if (paymentId && order.status === "pending") {
    try {
      await syncPayment(paymentId);
      order = (await load()) ?? order;
    } catch (e) {
      console.error("[pedido] syncPayment", e);
    }
  }

  const { data: items } = await admin
    .from("order_items")
    .select("id, listing_id, card_name, variant_label, image_url, unit_price_cop, quantity")
    .eq("order_id", id)
    .order("created_at");

  const pendingOpen = order.status === "pending" && !isPast(order.expires_at);
  const rejected =
    order.status === "pending" && ["rejected", "cancelled"].includes(order.mp_status ?? "");

  const view =
    order.status === "paid"
      ? {
          icon: <CheckCircle2Icon className="size-8 text-green-600" />,
          title: "¡Pago recibido!",
          text:
            order.delivery === "shipping"
              ? "Preparamos tu pedido y te escribimos al celular con la guía de envío."
              : "Te escribimos al celular para coordinar la entrega.",
        }
      : order.status === "pending" && rejected
        ? {
            icon: <XCircleIcon className="size-8 text-destructive" />,
            title: "El pago no se completó",
            text: "Puedes intentarlo de nuevo con otro medio de pago mientras tus cartas siguen apartadas.",
          }
        : pendingOpen
          ? {
              icon: <ClockIcon className="size-8 text-gold" />,
              title: order.mp_status ? "Pago en proceso" : "Esperando tu pago",
              text: order.mp_status
                ? "Mercado Pago está confirmando tu pago (PSE puede tardar unos minutos). Recarga esta página más tarde."
                : "Tus cartas están apartadas. Completa el pago para confirmar el pedido.",
            }
          : order.status === "conflict"
            ? {
                icon: <AlertTriangleIcon className="size-8 text-gold" />,
                title: "Recibimos tu pago, pero hay que revisarlo",
                text: "Algo no cuadró (por ejemplo, el pago llegó cuando la carta ya no estaba). Te contactamos para resolverlo o devolverte el dinero.",
              }
            : order.status === "refunded"
              ? {
                  icon: <XCircleIcon className="size-8 text-muted-foreground" />,
                  title: "Pedido reembolsado",
                  text: "El pago de este pedido fue devuelto.",
                }
              : {
                  icon: <XCircleIcon className="size-8 text-muted-foreground" />,
                  title: "Este pedido venció",
                  text: "No recibimos el pago a tiempo y las cartas volvieron a la tienda.",
                };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      {order.status === "paid" || pendingOpen ? <ClearCart /> : null}

      <div className="flex items-start gap-3">
        {view.icon}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{view.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{view.text}</p>
        </div>
      </div>

      {pendingOpen && order.mp_init_point && (!order.mp_status || rejected) ? (
        <Button asChild size="lg" className="mt-5 w-full sm:w-auto">
          <a href={order.mp_init_point}>
            {rejected ? "Intentar de nuevo" : "Pagar con Mercado Pago"}
          </a>
        </Button>
      ) : null}

      <section className="mt-8 rounded-xl border">
        <ul className="divide-y">
          {(items ?? []).map((i) => (
            <li key={i.id} className="flex items-center gap-3 p-3">
              <CardThumb src={i.image_url} alt={i.card_name} className="w-10 shrink-0" />
              <div className="min-w-0 flex-1">
                <Link href={`/anuncio/${i.listing_id}`} className="truncate text-sm font-medium hover:underline">
                  {i.card_name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {[i.variant_label, `×${i.quantity}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className="text-sm tabular-nums">{formatCOP(i.unit_price_cop * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t p-3 text-sm">
          <dt className="text-muted-foreground">Envío</dt>
          <dd className="tabular-nums">{order.shipping_cop ? formatCOP(order.shipping_cop) : "Gratis"}</dd>
          <dt className="font-semibold">Total</dt>
          <dd className="font-semibold tabular-nums">{formatCOP(order.total_cop)}</dd>
        </dl>
      </section>

      <section className="mt-6 text-sm">
        <h2 className="mb-1 font-medium">Entrega</h2>
        {order.delivery === "shipping" ? (
          <p className="text-muted-foreground">
            Envío a {order.ship_address}, {order.ship_city}
            {order.ship_department ? `, ${order.ship_department}` : ""}.
          </p>
        ) : (
          <p className="text-muted-foreground">Recoger en persona (coordinamos por tu celular).</p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Pedido {order.id.slice(0, 8).toUpperCase()} · guarda el enlace de esta página para consultar tu pedido.
        </p>
      </section>
    </div>
  );
}
