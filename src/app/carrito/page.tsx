import type { Metadata } from "next";

import { createClient } from "@/lib/supabase/server";
import { mercadoPagoEnabled } from "@/lib/mercadopago";
import { SHIPPING_COST_COP } from "@/lib/site";
import { CartView } from "@/components/cart/cart-view";

export const metadata: Metadata = {
  title: "Carrito",
  robots: { index: false },
};

export default async function CarritoPage() {
  const supabase = await createClient();
  const [{ data: store }, { data: auth }] = await Promise.all([
    supabase.from("profiles").select("city").eq("is_store", true).limit(1).maybeSingle(),
    supabase.auth.getUser(),
  ]);

  let buyer: { name: string; email: string } | null = null;
  if (auth.user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", auth.user.id)
      .maybeSingle();
    buyer = { name: profile?.display_name ?? "", email: auth.user.email ?? "" };
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Tu carrito</h1>
      <CartView
        paymentsEnabled={mercadoPagoEnabled()}
        shippingCost={SHIPPING_COST_COP}
        pickupCity={store?.city ?? null}
        buyer={buyer}
      />
    </div>
  );
}
