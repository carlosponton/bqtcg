"use client";

import Link from "next/link";
import { ShoppingCartIcon } from "lucide-react";

import { useCart } from "@/lib/cart";
import { Button } from "@/components/ui/button";

export function CartButton() {
  const count = useCart().reduce((n, l) => n + l.quantity, 0);
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link href="/carrito" aria-label={count ? `Carrito (${count})` : "Carrito"}>
        <ShoppingCartIcon />
        {count > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground tabular-nums">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
