import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  listingPhotoUrl,
  listingVariants,
  variantKey,
  variantLabel,
} from "@/lib/listings";
import { lineId, type CartLine } from "@/lib/cart-shared";

export type QuoteLine = {
  id: string;
  listingId: string;
  variantKey: string | null;
  quantity: number;
  cardName: string;
  variantLabel: string | null;
  imageUrl: string | null;
  unitPrice: number | null;
  /** Unidades disponibles ahora (0 = agotada / no disponible). */
  available: number;
};

/** Precio, nombre y stock actuales de cada línea del carrito. */
export async function quoteCart(lines: CartLine[]): Promise<QuoteLine[]> {
  if (lines.length === 0) return [];
  const supabase = await createClient();
  const ids = [...new Set(lines.map((l) => l.listingId))];
  const [{ data: listings }, { data: photos }] = await Promise.all([
    supabase
      .from("listings")
      .select(
        "id, format, kind, for_sale, status, card_name, image_url, languages, quantity, price_cop, language_variants",
      )
      .in("id", ids),
    supabase
      .from("listing_photos")
      .select("listing_id, storage_path, sort_order")
      .in("listing_id", ids)
      .order("sort_order"),
  ]);

  const byId = new Map((listings ?? []).map((l) => [l.id, l]));
  const photoBy = new Map<string, string>();
  for (const p of photos ?? []) {
    if (!photoBy.has(p.listing_id)) photoBy.set(p.listing_id, listingPhotoUrl(p.storage_path));
  }

  return lines.map((line) => {
    const l = byId.get(line.listingId);
    const base: QuoteLine = {
      id: lineId(line),
      listingId: line.listingId,
      variantKey: line.variantKey,
      quantity: line.quantity,
      cardName: l?.card_name ?? "Producto no disponible",
      variantLabel: null,
      imageUrl: l ? (l.image_url ?? photoBy.get(l.id) ?? null) : null,
      unitPrice: null,
      available: 0,
    };
    if (!l || l.status !== "active" || l.kind !== "offer" || !l.for_sale) return base;

    if (l.format === "deck") {
      if (line.variantKey !== null) return base;
      return { ...base, variantLabel: "Deck completo", unitPrice: l.price_cop, available: l.price_cop ? 1 : 0 };
    }

    const v = listingVariants(l).find((x) => variantKey(x) === line.variantKey);
    if (!v) return base;
    return {
      ...base,
      variantLabel: variantLabel(v),
      unitPrice: v.price_cop,
      available: v.quantity,
    };
  });
}
