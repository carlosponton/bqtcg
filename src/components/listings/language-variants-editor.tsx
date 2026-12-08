"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";

import { LANGUAGES, type LanguageVariant } from "@/lib/listings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PriceHint } from "@/components/listings/price-hint";

const FIELD =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type Row = { key: number; language: string; quantity: string; price: string };

let nextKey = 0;
const toRow = (v: Partial<LanguageVariant>): Row => ({
  key: nextKey++,
  language: v.language ?? "",
  quantity: v.quantity != null ? String(v.quantity) : "1",
  price: v.price_cop != null ? String(v.price_cop) : "",
});

/**
 * Idiomas de una carta suelta, cada uno con su cantidad y su precio. Escribe
 * el resultado como JSON en un `<input type="hidden" name="variants">`, que
 * leen tanto `PublishForm` (FormData en su `onSubmit`) como `updateListing`.
 * Las filas incompletas se mandan igual; la validación es del servidor.
 */
export function LanguageVariantsEditor({
  defaultVariants,
  cardId,
  allowZero = false,
}: {
  defaultVariants: Partial<LanguageVariant>[];
  /** carta del catálogo, para el precio de referencia de TCGplayer */
  cardId?: string | null;
  /** al editar se puede dejar un idioma en 0 (agotado) */
  allowZero?: boolean;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    (defaultVariants.length ? defaultVariants : [{ language: "es" }]).map(toRow),
  );

  const used = new Set(rows.map((r) => r.language));
  const free = LANGUAGES.filter((l) => !used.has(l.value));

  function update(key: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function addRow() {
    const lang = free[0]?.value ?? "";
    const price = rows.find((r) => r.price)?.price;
    setRows((prev) => [...prev, toRow({ language: lang, price_cop: price ? Number(price) : undefined })]);
  }

  function useReference(market: number) {
    // Rellena los precios vacíos (o todos, si sólo hay una fila).
    setRows((prev) =>
      prev.map((r) =>
        prev.length === 1 || !r.price ? { ...r, price: String(market) } : r,
      ),
    );
  }

  const payload = rows.map((r) => ({
    language: r.language,
    quantity: Number(r.quantity),
    price_cop: Number(r.price),
  }));

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name="variants" value={JSON.stringify(payload)} />

      <div className="flex items-baseline justify-between gap-2">
        <Label>Idioma, cantidad y precio</Label>
        <span className="text-xs text-muted-foreground">Precio en COP</span>
      </div>

      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li
            key={r.key}
            className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)_minmax(0,1fr)_auto] items-center gap-2"
          >
            <select
              aria-label="Idioma"
              value={r.language}
              onChange={(e) => update(r.key, { language: e.target.value })}
              className={FIELD}
            >
              {LANGUAGES.filter(
                (l) => l.value === r.language || !used.has(l.value),
              ).map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
            <Input
              aria-label="Cantidad"
              type="number"
              inputMode="numeric"
              min={allowZero ? 0 : 1}
              max={999}
              value={r.quantity}
              onChange={(e) => update(r.key, { quantity: e.target.value })}
            />
            <Input
              aria-label="Precio (COP)"
              type="number"
              inputMode="numeric"
              min={0}
              step={100}
              placeholder="15000"
              value={r.price}
              onChange={(e) => update(r.key, { price: e.target.value })}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Quitar idioma"
              disabled={rows.length === 1}
              onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
            >
              <X className="size-4" />
            </Button>
          </li>
        ))}
      </ul>

      {free.length > 0 ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={addRow}
        >
          <Plus className="size-4" />
          Agregar idioma
        </Button>
      ) : null}

      {allowZero ? (
        <p className="text-xs text-muted-foreground">
          Pon 0 en un idioma cuando se agote.
        </p>
      ) : null}

      {cardId ? <PriceHint cardId={cardId} onUse={useReference} /> : null}
    </div>
  );
}
