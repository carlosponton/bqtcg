/** Tipos y utilidades del carrito usables en cliente y servidor. */

export type CartLine = {
  listingId: string;
  /** `idioma|acabado|sello`; null = deck completo. */
  variantKey: string | null;
  quantity: number;
};

export const lineId = (l: Pick<CartLine, "listingId" | "variantKey">) =>
  `${l.listingId}::${l.variantKey ?? "deck"}`;
