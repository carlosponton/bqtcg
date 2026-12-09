import { verifyWebhookSignature } from "@/lib/mercadopago";
import { syncPayment } from "@/lib/orders/sync";

/**
 * Webhook de Mercado Pago (Tus integraciones → Webhooks, evento "Pagos").
 * Nunca confía en el cuerpo: toma el id del pago y lo consulta a la API con
 * el access token (`syncPayment`). La firma `x-signature` se valida como
 * defensa extra. 200 = recibido; 5xx = MP reintenta más tarde.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  let body: { type?: string; action?: string; data?: { id?: string | number } } = {};
  try {
    body = await request.json();
  } catch {
    // MP también puede notificar sólo por query string.
  }

  const type = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? body.type;
  const dataId =
    url.searchParams.get("data.id") ??
    (body.data?.id != null ? String(body.data.id) : null) ??
    url.searchParams.get("id");

  if (type !== "payment" || !dataId) {
    return Response.json({ ok: true, ignored: true });
  }

  const signature = verifyWebhookSignature({
    signature: request.headers.get("x-signature"),
    requestId: request.headers.get("x-request-id"),
    dataId: url.searchParams.get("data.id") ?? dataId,
  });
  if (signature === false) {
    // No se descarta: el pago se verifica contra la API de MP de todas formas.
    console.warn("[mp-webhook] firma x-signature no coincide para el pago", dataId);
  }

  try {
    const status = await syncPayment(dataId);
    return Response.json({ ok: true, status });
  } catch (e) {
    // Pago inexistente (p. ej. la notificación de prueba del panel de MP):
    // no tiene sentido que MP reintente.
    if (e instanceof Error && e.message.startsWith("Mercado Pago 404")) {
      return Response.json({ ok: true, ignored: "payment_not_found" });
    }
    console.error("[mp-webhook]", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
