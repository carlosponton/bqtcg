"use client";

import { useSyncExternalStore } from "react";

/**
 * Carrito del comprador (invitado o con sesión) en localStorage. Sólo guarda
 * qué y cuánto; precio, nombre y stock se consultan frescos al servidor
 * (`getCartQuote`) y el precio final lo pone la base al crear el pedido.
 */

import { lineId, type CartLine } from "@/lib/cart-shared";

export { lineId, type CartLine };

const KEY = "elcambista-cart-v1";
const EVENT = "elcambista-cart";
const EMPTY: CartLine[] = [];

let cache: { raw: string | null; lines: CartLine[] } = { raw: null, lines: EMPTY };

function read(): CartLine[] {
  if (typeof window === "undefined") return EMPTY;
  const raw = window.localStorage.getItem(KEY);
  if (raw === cache.raw) return cache.lines;
  let lines: CartLine[] = EMPTY;
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      lines = parsed.filter(
        (l): l is CartLine =>
          l &&
          typeof l.listingId === "string" &&
          (typeof l.variantKey === "string" || l.variantKey === null) &&
          Number.isInteger(l.quantity) &&
          l.quantity > 0,
      );
    }
  } catch {
    lines = EMPTY;
  }
  cache = { raw, lines };
  return lines;
}

function write(lines: CartLine[]) {
  window.localStorage.setItem(KEY, JSON.stringify(lines));
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export const MAX_LINE_QTY = 99;

/** Suma `quantity` a la línea (o la crea), acotado a `max` (stock visible). */
export function addToCart(line: CartLine, max: number = MAX_LINE_QTY) {
  const lines = [...read()];
  const i = lines.findIndex((l) => lineId(l) === lineId(line));
  const cap = Math.min(max, MAX_LINE_QTY);
  if (i >= 0) {
    lines[i] = { ...lines[i], quantity: Math.min(cap, lines[i].quantity + line.quantity) };
  } else {
    lines.push({ ...line, quantity: Math.min(cap, line.quantity) });
  }
  write(lines);
}

export function setLineQuantity(id: string, quantity: number) {
  const lines = read()
    .map((l) => (lineId(l) === id ? { ...l, quantity } : l))
    .filter((l) => l.quantity > 0);
  write(lines);
}

export function removeLine(id: string) {
  write(read().filter((l) => lineId(l) !== id));
}

export function clearCart() {
  write([]);
}
