import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { SITE_NAME, SITE_URL } from "@/lib/site";

/**
 * Cliente mínimo de la API de Mercado Pago (Checkout Pro) con `fetch`.
 * Credenciales: MP_ACCESS_TOKEN (privada, sólo servidor) y
 * MP_WEBHOOK_SECRET (firma de webhooks).
 */

const API = "https://api.mercadopago.com";

export function mercadoPagoEnabled(): boolean {
  return Boolean(process.env.MP_ACCESS_TOKEN);
}

async function mp<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) throw new Error("Falta MP_ACCESS_TOKEN.");
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Mercado Pago ${res.status} en ${path}: ${body.slice(0, 500)}`);
  }
  return (await res.json()) as T;
}

/** MP no acepta back_urls ni webhooks en localhost: sólo con URL pública https. */
const PUBLIC_SITE = /^https:\/\//.test(SITE_URL) ? SITE_URL.replace(/\/$/, "") : null;

export type PreferenceItem = {
  id: string;
  title: string;
  quantity: number;
  unit_price: number;
  picture_url?: string | null;
};

export async function createPreference(input: {
  orderId: string;
  accessToken: string;
  items: PreferenceItem[];
  payer: { name: string; email: string; phone: string };
  expiresAt: Date;
}): Promise<{ id: string; init_point: string }> {
  const returnUrl = PUBLIC_SITE
    ? `${PUBLIC_SITE}/pedido/${input.orderId}?t=${input.accessToken}`
    : null;
  const [name, ...rest] = input.payer.name.trim().split(/\s+/);

  const body = {
    items: input.items.map((i) => ({
      id: i.id,
      title: i.title.slice(0, 250),
      quantity: i.quantity,
      unit_price: i.unit_price,
      currency_id: "COP",
      ...(i.picture_url?.startsWith("https://") ? { picture_url: i.picture_url } : {}),
    })),
    payer: {
      name,
      surname: rest.join(" ") || undefined,
      email: input.payer.email,
      phone: { number: input.payer.phone },
    },
    external_reference: input.orderId,
    statement_descriptor: SITE_NAME.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 22),
    // Efectivo (Efecty, etc.) tarda días en acreditarse; la reserva de stock
    // es de minutos, así que sólo tarjeta, PSE y saldo en cuenta.
    payment_methods: {
      excluded_payment_types: [{ id: "ticket" }, { id: "atm" }],
      installments: 12,
    },
    expires: true,
    expiration_date_from: new Date().toISOString(),
    expiration_date_to: input.expiresAt.toISOString(),
    ...(returnUrl
      ? {
          back_urls: { success: returnUrl, pending: returnUrl, failure: returnUrl },
          auto_return: "approved",
          notification_url: `${PUBLIC_SITE}/api/mercadopago/webhook`,
        }
      : {}),
  };

  return mp("/checkout/preferences", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "X-Idempotency-Key": input.orderId },
  });
}

export type MpPayment = {
  id: number;
  status: string;
  status_detail: string | null;
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
};

export function getPayment(id: string): Promise<MpPayment> {
  return mp(`/v1/payments/${encodeURIComponent(id)}`);
}

/**
 * Valida la cabecera `x-signature` (`ts=…,v1=…`) de un webhook: HMAC-SHA256
 * con MP_WEBHOOK_SECRET sobre `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`.
 * No es la única defensa: el webhook nunca confía en el cuerpo, siempre
 * vuelve a consultar el pago a la API con el access token.
 * Devuelve null si no hay secreto configurado (no se puede validar).
 */
export function verifyWebhookSignature(input: {
  signature: string | null;
  requestId: string | null;
  dataId: string | null;
}): boolean | null {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return null;
  if (!input.signature || !input.dataId) return false;

  const parts = Object.fromEntries(
    input.signature.split(",").map((kv) => {
      const [k, ...v] = kv.split("=");
      return [k.trim(), v.join("=").trim()];
    }),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;

  const id = /^[a-z0-9]+$/i.test(input.dataId)
    ? input.dataId.toLowerCase()
    : input.dataId;
  let manifest = `id:${id};`;
  if (input.requestId) manifest += `request-id:${input.requestId};`;
  manifest += `ts:${ts};`;

  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}
