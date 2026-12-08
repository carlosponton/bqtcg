import { finishLabel, languageLabel, stampLabel } from "@/lib/listings";

type Item = {
  language: string;
  quantity: number;
  finish?: string | null;
  stamp?: string | null;
};

type Row = { language: string; units: number; distinct: number };

/** Inglés y español siempre primero (aunque estén en cero); luego el resto. */
const PINNED = ["en", "es"];

export function summarizeByLanguage(items: Item[]): {
  rows: Row[];
  units: number;
  distinct: number;
} {
  const map = new Map<string, Row>();
  for (const lang of PINNED) map.set(lang, { language: lang, units: 0, distinct: 0 });
  for (const it of items) {
    const row = map.get(it.language) ?? { language: it.language, units: 0, distinct: 0 };
    row.units += it.quantity ?? 1;
    row.distinct += 1;
    map.set(it.language, row);
  }
  const rows = [...map.values()]
    .filter((r) => PINNED.includes(r.language) || r.units > 0)
    .sort((a, b) => {
      const pa = PINNED.indexOf(a.language);
      const pb = PINNED.indexOf(b.language);
      if (pa !== -1 || pb !== -1) return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb);
      return b.units - a.units;
    });
  return {
    rows,
    units: rows.reduce((n, r) => n + r.units, 0),
    distinct: rows.reduce((n, r) => n + r.distinct, 0),
  };
}

/** Unidades por sello (Liga…) y por acabado especial (sin "normal"). */
export function summarizeSpecials(items: Item[]): { label: string; units: number; stamp: boolean }[] {
  const stamps = new Map<string, number>();
  const finishes = new Map<string, number>();
  for (const it of items) {
    const q = it.quantity ?? 1;
    if (it.stamp && it.stamp !== "none") stamps.set(it.stamp, (stamps.get(it.stamp) ?? 0) + q);
    if (it.finish && it.finish !== "normal") finishes.set(it.finish, (finishes.get(it.finish) ?? 0) + q);
  }
  const by = (a: { units: number }, b: { units: number }) => b.units - a.units;
  return [
    ...[...stamps].map(([k, units]) => ({ label: stampLabel(k), units, stamp: true })).sort(by),
    ...[...finishes].map(([k, units]) => ({ label: finishLabel(k), units, stamp: false })).sort(by),
  ];
}

/**
 * Conteo de cartas por idioma: unidades (suma de `quantity`) y cartas
 * distintas (filas de `collection_items`). Debajo, sellos (Liga…) y acabados
 * especiales.
 */
export function LanguageSummary({
  items,
  title = "Cartas por idioma",
}: {
  items: Item[];
  title?: string;
}) {
  const { rows, units, distinct } = summarizeByLanguage(items);
  const specials = summarizeSpecials(items);

  return (
    <section className="rounded-lg border p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium">{title}</h2>
        <p className="text-xs text-muted-foreground">
          {units} {units === 1 ? "carta" : "cartas"} · {distinct}{" "}
          {distinct === 1 ? "distinta" : "distintas"}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {rows.map((r) => (
          <div key={r.language} className="rounded-md bg-muted/50 px-3 py-2">
            <dt className="text-xs text-muted-foreground">
              {languageLabel(r.language)}
            </dt>
            <dd className="text-xl font-semibold tabular-nums">{r.units}</dd>
            <dd className="text-[11px] text-muted-foreground">
              {r.distinct} {r.distinct === 1 ? "distinta" : "distintas"}
            </dd>
          </div>
        ))}
      </dl>
      {specials.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-1.5 text-xs">
          {specials.map((s) => (
            <li
              key={`${s.stamp}-${s.label}`}
              className={
                s.stamp
                  ? "rounded-full bg-gold/15 px-2.5 py-1 font-medium text-foreground"
                  : "rounded-full bg-muted px-2.5 py-1 text-muted-foreground"
              }
            >
              {s.label}: <span className="tabular-nums">{s.units}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
