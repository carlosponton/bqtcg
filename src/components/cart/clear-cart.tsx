"use client";

import { useEffect } from "react";

import { clearCart } from "@/lib/cart";

/** Vacía el carrito: lo que tenía ya quedó en un pedido. */
export function ClearCart() {
  useEffect(() => {
    clearCart();
  }, []);
  return null;
}
