import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Vence los pedidos sin pagar y devuelve su stock. Lo llama Vercel Cron
 * (vercel.json) con `Authorization: Bearer $CRON_SECRET`. Además
 * `create_order` lo hace en cada compra nueva.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("No autorizado", { status: 401 });
  }
  const { data, error } = await createAdminClient().rpc("release_expired_orders");
  if (error) {
    console.error("[cron release-orders]", error);
    return Response.json({ ok: false }, { status: 500 });
  }
  return Response.json({ ok: true, released: data });
}
