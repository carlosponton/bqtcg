import Link from "next/link";
import { Layers, ShieldCheck, Tag } from "lucide-react";

import { SITE_NAME } from "@/lib/site";
import { parseExploreParams } from "@/lib/listings/explore";
import { searchListings } from "@/lib/listings/query";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LogoMark } from "@/components/brand/logo";
import { TradeCart } from "@/components/brand/trade-cart";
import { ListingCard } from "@/components/listings/listing-card";

const PUNTOS = [
  {
    icon: Tag,
    title: "Cartas sueltas",
    description:
      "Cada carta con su idioma, acabado, estado y precio claros. Lo que ves es lo que te llega.",
  },
  {
    icon: Layers,
    title: "Decks",
    description:
      "Arma y guarda tus decks gratis con el buscador o el escáner, y compra los que tengo armados.",
  },
  {
    icon: ShieldCheck,
    title: "Pago seguro",
    description:
      "Arma tu carrito y paga con Mercado Pago (tarjeta o PSE). Envío a toda Colombia o recoges en persona.",
  },
];

export default async function HomePage() {
  const { items } = await searchListings(parseExploreParams({}));
  const latest = items.slice(0, 8);

  return (
    <div className="mx-auto max-w-5xl px-4">
      <section className="grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col items-center gap-6 text-center lg:items-start lg:text-left">
          <span className="inline-flex items-center gap-2 rounded-full border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
            <LogoMark className="size-4" />
            Tienda de Pokémon TCG en Colombia
          </span>
          <h1 className="max-w-2xl text-4xl font-extrabold tracking-tight text-balance sm:text-5xl">
            Cartas de Pokémon TCG en venta, listas para tu deck
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground text-pretty">
            En {SITE_NAME} encuentras cartas sueltas y decks con precio claro
            por idioma y acabado. Arma tu deck en la app y compra las cartas que te
            faltan con pago seguro.
          </p>
          <div className="flex flex-wrap justify-center gap-3 lg:justify-start">
            <Button asChild size="lg">
              <Link href="/explorar">Ver la tienda</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/coleccion/nuevo-deck">Arma tu deck</Link>
            </Button>
          </div>
        </div>
        <TradeCart className="mx-auto w-full max-w-md lg:max-w-none" />
      </section>

      {latest.length > 0 ? (
        <section className="pb-16">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="border-l-4 border-gold pl-3 text-xl font-bold tracking-tight">
              Recién llegadas
            </h2>
            <Link
              href="/explorar"
              className="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Ver todos
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {latest.map((item) => (
              <li key={item.id}>
                <ListingCard item={item} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="grid gap-4 pb-16 sm:grid-cols-3">
        {PUNTOS.map((modo) => (
          <Card key={modo.title}>
            <CardHeader>
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <modo.icon className="size-5" />
              </span>
              <CardTitle className="mt-3">{modo.title}</CardTitle>
              <CardDescription>{modo.description}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </section>

      <section className="mb-20 rounded-xl border bg-secondary/50 p-6 text-center sm:p-10">
        <h2 className="text-2xl font-bold tracking-tight">
          ¿Estás armando un deck?
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-muted-foreground">
          Crea tu cuenta gratis, guarda tus colecciones y decks, y mira qué
          cartas te faltan en la tienda.
        </p>
        <Button asChild className="mt-4">
          <Link href="/registro">Crear cuenta gratis</Link>
        </Button>
      </section>
    </div>
  );
}
