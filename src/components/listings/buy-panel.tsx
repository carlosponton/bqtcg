"use client";

import { useState } from "react";

import {
  formatCOP,
  variantKey,
  variantLabel,
  whatsappLink,
  type LanguageVariant,
} from "@/lib/listings";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Compra de una carta suelta: el comprador elige idioma + acabado (cada
 * variante con su precio y stock) y el mensaje de WhatsApp lo menciona.
 */
export function BuyPanel({
  variants,
  cardName,
  listingUrl,
  storeWhatsapp,
  negotiable,
  ownerView = false,
}: {
  variants: LanguageVariant[];
  cardName: string;
  listingUrl: string;
  /** null = la tienda no tiene WhatsApp en su perfil */
  storeWhatsapp: string | null;
  negotiable: boolean;
  /** la tienda viendo su propio anuncio: sólo la lista, sin CTA */
  ownerView?: boolean;
}) {
  const inStock = variants.filter((v) => v.quantity > 0);
  const [selected, setSelected] = useState<string | null>(
    inStock.length === 1 ? variantKey(inStock[0]) : null,
  );
  const choice = inStock.find((v) => variantKey(v) === selected) ?? null;

  const message = choice
    ? `Hola, quiero comprar "${cardName}" (${variantLabel(choice)}, ${formatCOP(choice.price_cop)}). Lo vi aquí: ${listingUrl}`
    : "";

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
                onClick={() => setSelected(key)}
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
      ) : !storeWhatsapp ? (
        <p className="text-sm text-muted-foreground">
          Pronto podrás comprar esta carta por WhatsApp.
        </p>
      ) : choice ? (
        <Button asChild className="w-full">
          <a
            href={whatsappLink(storeWhatsapp, message)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Comprar por WhatsApp
          </a>
        </Button>
      ) : (
        <Button className="w-full" disabled>
          Elige idioma y acabado
        </Button>
      )}
    </div>
  );
}
