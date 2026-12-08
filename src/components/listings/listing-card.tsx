import Link from "next/link";

import {
  conditionLabel,
  DECK_LABEL,
  finishLabel,
  formatCOP,
  languagesLabel,
  stampLabel,
} from "@/lib/listings";
import type { ListingListItem } from "@/lib/listings/query";
import { Badge } from "@/components/ui/badge";
import { CardThumb } from "@/components/cards/card-thumb";

/** Tarjeta de producto para la cuadrícula de la tienda (`/explorar`) y la home. */
export function ListingCard({ item }: { item: ListingListItem }) {
  return (
    <Link
      href={`/anuncio/${item.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/20"
    >
      <div className="relative bg-muted/40">
        <CardThumb
          src={item.image}
          alt={item.card_name}
          className="w-full transition-transform group-hover:scale-[1.02]"
        />
        {item.format === "deck" || item.stamps.length > 0 ? (
          <div className="absolute bottom-2 right-2 flex gap-1">
            {item.format === "deck" ? <Badge>{DECK_LABEL}</Badge> : null}
            {item.stamps.map((st) => (
              <Badge key={st} className="bg-gold text-foreground">
                {stampLabel(st)}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-2.5">
        <p className="line-clamp-2 text-sm leading-tight font-medium">
          {item.card_name}
        </p>
        {item.set_name ? (
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {item.set_name}
          </p>
        ) : null}

        <div className="mt-auto pt-1.5">
          {item.price_cop != null ? (
            <p className="text-sm font-semibold">
              {item.price_varies ? (
                <span className="mr-1 text-xs font-normal text-muted-foreground">
                  desde
                </span>
              ) : null}
              {formatCOP(item.price_cop)}
              {item.price_negotiable ? (
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  neg.
                </span>
              ) : null}
            </p>
          ) : null}

          <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
            {languagesLabel(item.languages)}
            {item.finishes.length
              ? ` · ${item.finishes.map((f) => finishLabel(f, true)).join(", ")}`
              : ""}
            {item.condition ? ` · ${conditionLabel(item.condition).split(" ")[0]}` : ""}
          </p>
        </div>
      </div>
    </Link>
  );
}
