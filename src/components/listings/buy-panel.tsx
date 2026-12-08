"use client";

import { useState } from "react";

import {
  formatCOP,
  languageLabel,
  whatsappLink,
  type LanguageVariant,
} from "@/lib/listings";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Compra de una carta suelta: el comprador elige el idioma (cada uno con su
 * precio y stock) y el mensaje de WhatsApp a la tienda lo menciona.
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
    inStock.length === 1 ? inStock[0].language : null,
  );
  const choice = inStock.find((v) => v.language === selected) ?? null;

  const message = choice
    ? `Hola, quiero comprar "${cardName}" en ${languageLabel(choice.language).toLowerCase()} (${formatCOP(choice.price_cop)}). Lo vi aquí: ${listingUrl}`
    : "";

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2" role="radiogroup" aria-label="Idioma">
        {variants.map((v) => {
          const soldOut = v.quantity <= 0;
          const active = v.language === selected;
          return (
            <li key={v.language}>
              <button
                type="button"
                role="radio"
                aria-checked={active}
                disabled={soldOut || ownerView}
                onClick={() => setSelected(v.language)}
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
                    {languageLabel(v.language)}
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
            Comprar en {languageLabel(choice.language).toLowerCase()} por
            WhatsApp
          </a>
        </Button>
      ) : (
        <Button className="w-full" disabled>
          Elige el idioma
        </Button>
      )}
    </div>
  );
}
