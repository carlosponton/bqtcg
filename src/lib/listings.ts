import type { ListingKind } from "@/types/database";

export const LANGUAGES = [
  { value: "es", label: "Español" },
  { value: "en", label: "Inglés" },
  { value: "jp", label: "Japonés" },
  { value: "pt", label: "Portugués" },
  { value: "fr", label: "Francés" },
  { value: "de", label: "Alemán" },
  { value: "it", label: "Italiano" },
  { value: "other", label: "Otro" },
] as const;

export const CONDITIONS = [
  { value: "M", label: "Mint (M) — impecable" },
  { value: "NM", label: "Near Mint (NM) — casi perfecta" },
  { value: "LP", label: "Light Play (LP) — desgaste leve" },
  { value: "MP", label: "Moderate Play (MP) — desgaste visible" },
  { value: "HP", label: "Heavy Play (HP) — muy desgastada" },
  { value: "DMG", label: "Damaged (DMG) — dañada" },
  { value: "graded", label: "Gradeada (PSA / BGS / CGC)" },
] as const;

export const KIND_LABELS: Record<ListingKind, string> = {
  offer: "Ofrezco",
  want: "Busco",
};

/** Distintivo para los anuncios de deck completo. */
export const DECK_LABEL = "Deck";

type ListingModes = {
  kind: ListingKind;
  for_sale: boolean;
  for_trade: boolean;
};

/** Etiqueta corta según los modos del anuncio: "Venta", "Cambio", "Venta o cambio", "Busco". */
export function listingModeLabel(l: ListingModes): string {
  if (l.kind === "want") return "Busco";
  if (l.for_sale && l.for_trade) return "Venta o cambio";
  if (l.for_sale) return "Venta";
  if (l.for_trade) return "Cambio";
  return "Ofrezco";
}

export function languageLabel(value: string | null): string {
  return LANGUAGES.find((l) => l.value === value)?.label ?? value ?? "";
}

/** Sentinela en `listings.languages` para "cualquier idioma". */
export const ANY_LANGUAGE = "any";

/**
 * Etiqueta para el (o los) idioma(s) de un anuncio. `["any"]` o vacío =
 * "cualquier idioma"; 1–3 se listan; 4+ se resumen.
 */
export function languagesLabel(values: string[] | null | undefined): string {
  const list = (values ?? []).filter((v) => v !== ANY_LANGUAGE);
  if (list.length === 0) return "Cualquier idioma";
  const labels = list.map(languageLabel);
  return labels.length <= 3 ? labels.join(" · ") : `${labels.length} idiomas`;
}

export function conditionLabel(value: string | null): string {
  if (!value) return "";
  return CONDITIONS.find((c) => c.value === value)?.label ?? value;
}

export function formatCOP(value: number | null | undefined): string {
  if (value == null) return "";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

const STORAGE_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/listing-photos`;

export function listingPhotoUrl(storagePath: string): string {
  return `${STORAGE_BASE}/${storagePath}`;
}

/** Normaliza un teléfono colombiano a formato wa.me (E.164 sin +). */
export function normalizeWhatsapp(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10) digits = `57${digits}`; // celular local sin indicativo
  return digits;
}

export function whatsappLink(phone: string, message: string): string {
  return `https://wa.me/${normalizeWhatsapp(phone)}?text=${encodeURIComponent(message)}`;
}

// --- Precio y cantidad por idioma y acabado (cartas sueltas) ---------------

/**
 * Acabados físicos de una misma carta (mismo número). Full Art / Illustration
 * Rare no van aquí: son cartas distintas del catálogo. `tcgplayer` = clave del
 * precio de referencia de TCGplayer que le corresponde.
 */
export const FINISHES = [
  { value: "normal", label: "Normal", short: "Normal", tcgplayer: "normal" },
  { value: "holo", label: "Holo", short: "Holo", tcgplayer: "holofoil" },
  { value: "reverse", label: "Reverse Holo", short: "Reverse", tcgplayer: "reverse-holofoil" },
  { value: "pokeball", label: "Reverse Poké Ball", short: "Poké Ball", tcgplayer: "reverse-holofoil" },
  { value: "masterball", label: "Reverse Master Ball", short: "Master Ball", tcgplayer: "reverse-holofoil" },
  { value: "cosmos", label: "Holo Cosmos", short: "Cosmos", tcgplayer: "holofoil" },
  { value: "first_edition", label: "1.ª edición", short: "1.ª ed.", tcgplayer: "1st-edition-holofoil" },
] as const;

export const DEFAULT_FINISH = "normal";

export function finishLabel(value: string | null | undefined, short = false): string {
  const f = FINISHES.find((x) => x.value === value);
  if (!f) return value ?? "";
  return short ? f.short : f.label;
}

/** Una variante de un anuncio: idioma + acabado, cuántas hay y a qué precio. */
export type LanguageVariant = {
  language: string;
  finish: string;
  quantity: number;
  price_cop: number;
};

/** "Inglés · Reverse Holo" (el acabado normal no se nombra). */
export function variantLabel(v: Pick<LanguageVariant, "language" | "finish">): string {
  const lang = languageLabel(v.language);
  return v.finish && v.finish !== DEFAULT_FINISH
    ? `${lang} · ${finishLabel(v.finish)}`
    : lang;
}

export const variantKey = (v: Pick<LanguageVariant, "language" | "finish">) =>
  `${v.language}|${v.finish}`;

const LANGUAGE_VALUES: readonly string[] = LANGUAGES.map((l) => l.value);
const FINISH_VALUES: readonly string[] = FINISHES.map((f) => f.value);

/**
 * Lee `listings.language_variants` (jsonb) descartando lo que no sea válido.
 * Las variantes guardadas antes de los acabados se leen como "normal".
 */
export function parseLanguageVariants(raw: unknown): LanguageVariant[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: LanguageVariant[] = [];
  for (const v of raw) {
    if (!v || typeof v !== "object") continue;
    const { language, finish, quantity, price_cop } = v as Record<string, unknown>;
    if (typeof language !== "string" || !LANGUAGE_VALUES.includes(language)) continue;
    const fin =
      typeof finish === "string" && FINISH_VALUES.includes(finish)
        ? finish
        : DEFAULT_FINISH;
    const key = `${language}|${fin}`;
    if (seen.has(key)) continue;
    const q = Number(quantity);
    const p = Number(price_cop);
    if (!Number.isInteger(q) || q < 0 || !Number.isFinite(p) || p <= 0) continue;
    seen.add(key);
    out.push({ language, finish: fin, quantity: q, price_cop: Math.round(p) });
  }
  return out;
}

/**
 * Variantes de un anuncio. Si no tiene `language_variants` (decks, anuncios
 * viejos) se arma una sola a partir de `languages` / `quantity` / `price_cop`.
 */
export function listingVariants(l: {
  language_variants?: unknown;
  languages: string[] | null;
  quantity: number;
  price_cop: number | null;
}): LanguageVariant[] {
  const parsed = parseLanguageVariants(l.language_variants);
  if (parsed.length > 0) return parsed;
  if (l.price_cop == null) return [];
  const langs = (l.languages ?? []).filter((x) => x !== ANY_LANGUAGE);
  if (langs.length === 1) {
    return [
      {
        language: langs[0],
        finish: DEFAULT_FINISH,
        quantity: l.quantity,
        price_cop: l.price_cop,
      },
    ];
  }
  return [];
}

/** Campos derivados que se guardan junto a las variantes. */
export function variantsTotals(variants: LanguageVariant[]): {
  languages: string[];
  quantity: number;
  price_cop: number | null;
} {
  const inStock = variants.filter((v) => v.quantity > 0);
  const base = inStock.length > 0 ? inStock : variants;
  return {
    languages: [...new Set(variants.map((v) => v.language))],
    quantity: Math.max(1, variants.reduce((n, v) => n + v.quantity, 0)),
    price_cop: base.length ? Math.min(...base.map((v) => v.price_cop)) : null,
  };
}
