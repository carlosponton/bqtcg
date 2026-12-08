"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";

import {
  DEFAULT_FINISH,
  DEFAULT_STAMP,
  FINISHES,
  LANGUAGES,
  STAMPS,
  variantKey,
  type LanguageVariant,
} from "@/lib/listings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PriceHint } from "@/components/listings/price-hint";

const FIELD =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type Row = {
  key: number;
  language: string;
  finish: string;
  stamp: string;
  quantity: string;
  price: string;
};

let nextKey = 0;
const toRow = (v: Partial<LanguageVariant>): Row => ({
  key: nextKey++,
  language: v.language ?? "",
  finish: v.finish ?? DEFAULT_FINISH,
  stamp: v.stamp ?? DEFAULT_STAMP,
  quantity: v.quantity != null ? String(v.quantity) : "1",
  price: v.price_cop != null ? String(v.price_cop) : "",
});

/**
 * Variantes de una carta suelta (idioma + acabado + sello), cada una con su cantidad
 * y su precio. Escribe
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

  const used = new Set(rows.map(variantKey));
  const duplicated = used.size < rows.length;

  /** Siguiente combinación libre: mismo idioma de la última fila con otro
   *  acabado; si ya están todos, otro idioma en acabado normal. */
  function nextFree(): { language: string; finish: string; stamp: string } | null {
    const last = rows[rows.length - 1];
    const langs = last
      ? [last.language, ...LANGUAGES.map((l) => l.value).filter((l) => l !== last.language)]
      : LANGUAGES.map((l) => l.value);
    for (const language of langs) {
      for (const f of FINISHES) {
        const stamp = DEFAULT_STAMP;
        if (!used.has(`${language}|${f.value}|${stamp}`)) {
          return { language, finish: f.value, stamp };
        }
      }
    }
    return null;
  }

  function update(key: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function addRow() {
    const next = nextFree();
    if (!next) return;
    setRows((prev) => [...prev, toRow({ ...next, quantity: 1 })]);
  }

  function useReference(market: number, byFinish: Record<string, number>) {
    // Cada fila toma la referencia de su acabado (si TCGplayer la tiene).
    // TCGplayer no separa los sellos (Liga…): si ya tienen precio, se respeta.
    setRows((prev) =>
      prev.map((r) => {
        if (r.stamp !== DEFAULT_STAMP && r.price) return r;
        const key = FINISHES.find((f) => f.value === r.finish)?.tcgplayer;
        const ref = (key && byFinish[key]) || market;
        return { ...r, price: String(ref) };
      }),
    );
  }

  const payload = rows.map((r) => ({
    language: r.language,
    finish: r.finish,
    stamp: r.stamp,
    quantity: Number(r.quantity),
    price_cop: Number(r.price),
  }));

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name="variants" value={JSON.stringify(payload)} />

      <div className="flex items-baseline justify-between gap-2">
        <Label>Variantes: idioma, acabado, sello, cantidad y precio</Label>
        <span className="text-xs text-muted-foreground">Precio en COP</span>
      </div>

      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li
            key={r.key}
            className="grid grid-cols-6 items-center gap-2 rounded-lg border p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_4.5rem_minmax(0,1fr)_auto] sm:border-0 sm:p-0"
          >
            <select
              aria-label="Idioma"
              value={r.language}
              onChange={(e) => update(r.key, { language: e.target.value })}
              className={`${FIELD} col-span-3 sm:col-span-1`}
            >
              {LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Acabado"
              value={r.finish}
              onChange={(e) => update(r.key, { finish: e.target.value })}
              className={`${FIELD} col-span-2 sm:col-span-1`}
            >
              {FINISHES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Quitar fila"
              disabled={rows.length === 1}
              onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
              className="justify-self-end sm:order-last"
            >
              <X className="size-4" />
            </Button>
            <select
              aria-label="Sello"
              value={r.stamp}
              onChange={(e) => update(r.key, { stamp: e.target.value })}
              className={`${FIELD} col-span-2 sm:col-span-1`}
            >
              {STAMPS.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
            <Input
              aria-label="Cantidad"
              type="number"
              inputMode="numeric"
              min={allowZero ? 0 : 1}
              max={999}
              placeholder="Cant."
              value={r.quantity}
              onChange={(e) => update(r.key, { quantity: e.target.value })}
              className="col-span-2 sm:col-span-1"
            />
            <Input
              aria-label="Precio (COP)"
              type="number"
              inputMode="numeric"
              min={0}
              step={100}
              placeholder="Precio"
              value={r.price}
              onChange={(e) => update(r.key, { price: e.target.value })}
              className="col-span-2 sm:col-span-1"
            />
          </li>
        ))}
      </ul>

      {duplicated ? (
        <p className="text-xs text-destructive">
          Hay dos filas con el mismo idioma, acabado y sello. Únelas en una sola.
        </p>
      ) : null}

      {nextFree() ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={addRow}
        >
          <Plus className="size-4" />
          Agregar variante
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
