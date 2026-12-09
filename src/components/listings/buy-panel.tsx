"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  formatCOP,
  variantKey,
  variantLabel,
  type LanguageVariant,
} from "@/lib/listings";
import { addToCart, lineId, useCart } from "@/lib/cart";
import { Button } from "@/components/ui/button";
import { QuantityStepper } from "@/components/cart/quantity-stepper";
import { cn } from "@/lib/utils";

/**
 * Compra de una carta suelta: el comprador elige idioma + acabado + sello
 * (cada variante con su precio y stock) y la cantidad, y la agrega al carrito.
 */
export function BuyPanel({
  listingId,
  variants,
  cardName,
  negotiable,
  paymentsEnabled,
  ownerView = false,
}: {
  listingId: string;
  variants: LanguageVariant[];
  cardName: string;
  negotiable: boolean;
  /** false = falta configurar Mercado Pago */
  paymentsEnabled: boolean;
  /** la tienda viendo su propio anuncio: sólo la lista, sin CTA */
  ownerView?: boolean;
}) {
  const router = useRouter();
  const cart = useCart();
  const inStock = variants.filter((v) => v.quantity > 0);
  const [selected, setSelected] = useState<string | null>(
    inStock.length === 1 ? variantKey(inStock[0]) : null,
  );
  const [qty, setQty] = useState(1);
  const choice = inStock.find((v) => variantKey(v) === selected) ?? null;

  const inCart = choice
    ? (cart.find((l) => lineId(l) === lineId({ listingId, variantKey: variantKey(choice) }))
        ?.quantity ?? 0)
    : 0;
  const maxAdd = choice ? Math.max(0, choice.quantity - inCart) : 0;

  function add(goToCart: boolean) {
    if (!choice || maxAdd === 0) return;
    addToCart(
      { listingId, variantKey: variantKey(choice), quantity: Math.min(qty, maxAdd) },
      choice.quantity,
    );
    setQty(1);
    if (goToCart) {
      router.push("/carrito");
    } else {
      toast.success(`${cardName} (${variantLabel(choice)}) agregada al carrito`, {
        action: { label: "Ver carrito", onClick: () => router.push("/carrito") },
      });
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2" role="radiogroup" aria-label="Variante">
        {variants.map((v) => {
          const soldOut = v.quantity <= 0;
          const key = variantKey(v);
          const active = key === selected;
          return (
            <li key={key}>
              <button
                type="button"
                role="radio"
                aria-checked={active}
                disabled={soldOut || ownerView}
                onClick={() => {
                  setSelected(key);
                  setQty(1);
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors",
                  active
                    ? "border-primary bg-primary/5 ring-2 ring-primary/30"
                    : "hover:border-foreground/30",
                  soldOut && "cursor-not-allowed opacity-50",
                )}
              >
                <span>
                  <span className="block text-sm font-medium">
                    {variantLabel(v)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {soldOut
                      ? "Agotada"
                      : `${v.quantity} ${v.quantity === 1 ? "disponible" : "disponibles"}`}
                  </span>
                </span>
                <span className="text-base font-semibold tabular-nums">
                  {formatCOP(v.price_cop)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {negotiable ? (
        <p className="text-xs text-muted-foreground">Precio negociable.</p>
      ) : null}

      {ownerView ? null : inStock.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Esta carta está agotada por ahora.
        </p>
      ) : !paymentsEnabled ? (
        <p className="text-sm text-muted-foreground">
          Muy pronto podrás comprar en línea.
        </p>
      ) : !choice ? (
        <Button className="w-full" disabled>
          Elige idioma y acabado
        </Button>
      ) : maxAdd === 0 ? (
        <Button className="w-full" variant="outline" onClick={() => router.push("/carrito")}>
          Ya tienes todas las disponibles en el carrito
        </Button>
      ) : (
        <div className="flex flex-col gap-2">
          {maxAdd > 1 ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">Cantidad</span>
              <QuantityStepper value={Math.min(qty, maxAdd)} max={maxAdd} onChange={setQty} />
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="lg" onClick={() => add(false)}>
              Agregar al carrito
            </Button>
            <Button size="lg" onClick={() => add(true)}>
              Comprar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
