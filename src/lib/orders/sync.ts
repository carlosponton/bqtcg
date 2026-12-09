import "server-only";

import { getPayment } from "@/lib/mercadopago";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Consulta un pago a la API de Mercado Pago (con el access token: es la
 * fuente de verdad, nunca el cuerpo del webhook ni los query params del
 * retorno) y lo aplica a su pedido (`external_reference`). Idempotente.
 * Devuelve el estado del pedido, o null si el pago no es de un pedido nuestro.
 */
export async function syncPayment(paymentId: string): Promise<string | null> {
  if (!/^\d{1,20}$/.test(paymentId)) return null;
  const payment = await getPayment(paymentId);
  const orderId = payment.external_reference;
  if (!orderId || !UUID_RE.test(orderId)) return null;

  const amount = payment.currency_id === "COP" ? Number(payment.transaction_amount) : 0;

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("apply_payment", {
    p_order: orderId,
    p_payment_id: String(payment.id),
    p_status: payment.status,
    p_status_detail: payment.status_detail ?? "",
    p_amount: amount,
  });
  if (error) {
    if (error.message.includes("pedido_no_encontrado")) return null;
    throw new Error(`apply_payment: ${error.message}`);
  }
  return data;
}
