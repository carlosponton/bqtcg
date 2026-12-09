"use client";

import { useRouter } from "next/navigation";

import { addToCart, lineId, useCart } from "@/lib/cart";
import { Button } from "@/components/ui/button";

/** Un deck se vende completo: una unidad, sin variantes. */
export function AddDeckToCart({ listingId }: { listingId: string }) {
  const router = useRouter();
  const cart = useCart();
  const inCart = cart.some((l) => lineId(l) === lineId({ listingId, variantKey: null }));

  if (inCart) {
    return (
      <Button className="mt-3 w-full" variant="outline" onClick={() => router.push("/carrito")}>
        Ya está en tu carrito · Ver carrito
      </Button>
    );
  }
  return (
    <Button
      className="mt-3 w-full"
      size="lg"
      onClick={() => {
        addToCart({ listingId, variantKey: null, quantity: 1 }, 1);
        router.push("/carrito");
      }}
    >
      Comprar deck
    </Button>
  );
}
