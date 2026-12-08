"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { createListing, type CreateListingInput } from "@/lib/listings/actions";
import {
  removeStoragePhotos,
  uploadListingPhotos,
} from "@/lib/listings/photo-upload";
import { CITIES } from "@/lib/site";
import { CONDITIONS } from "@/lib/listings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CardPicker } from "@/components/cards/card-picker";
import { CardThumb } from "@/components/cards/card-thumb";
import { PhotoUploader } from "@/components/listings/photo-uploader";
import { LanguageVariantsEditor } from "@/components/listings/language-variants-editor";
import { LanguageMultiPicker } from "@/components/listings/language-multi-picker";

type FromCollection = {
  id: string;
  card_id: string | null;
  custom_card_name: string | null;
  card_name: string;
  image_url: string | null;
  language: string;
  finish: string;
  stamp: string;
  quantity: number;
  condition: string | null;
};

type Deck = {
  id: string;
  name: string;
  coverImage: string | null;
};

type Props = {
  userId: string;
  defaultCity: string | null;
  fromCollectionItem?: FromCollection | null;
  /** publicar un deck completo desde /coleccion/[id] */
  deck?: Deck | null;
};

export function PublishForm({
  userId,
  defaultCity,
  fromCollectionItem,
  deck,
}: Props) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const isDeck = Boolean(deck);
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Carta del catálogo elegida, para el precio de referencia de TCGplayer.
  const [catalogCardId, setCatalogCardId] = useState<string | null>(
    fromCollectionItem?.card_id ?? null,
  );
  const onCardSelect = useCallback(
    (card: { id: string; name: string } | null) => setCatalogCardId(card?.id ?? null),
    [],
  );

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const fd = new FormData(e.currentTarget);

    const cardName = isDeck
      ? (deck?.name ?? "")
      : String(fd.get("card_name") ?? "").trim();

    if (!isDeck && !cardName) {
      setError("Elige una carta del catálogo o escríbela a mano.");
      return;
    }
    const variants = isDeck
      ? undefined
      : (JSON.parse(String(fd.get("variants") ?? "[]")) as CreateListingInput["variants"]);
    if (isDeck && !(Number(fd.get("price_cop")) > 0)) {
      setError("Ponle un precio a la venta.");
      return;
    }
    if (variants && variants.some((v) => !(v.price_cop > 0))) {
      setError("Ponle precio a cada idioma.");
      return;
    }
    if (files.length === 0) {
      setError("Sube al menos una foto real.");
      return;
    }
    if (!String(fd.get("city") ?? "").trim()) {
      setError("Elige tu ciudad.");
      return;
    }

    setPending(true);

    let photoPaths: string[] = [];
    try {
      photoPaths = await uploadListingPhotos(files, userId);
    } catch (e) {
      setPending(false);
      setError(
        e instanceof Error && e.message
          ? `No se pudieron subir las fotos. ${e.message}`
          : "No se pudieron subir las fotos. Revisa tu conexión e intenta de nuevo.",
      );
      return;
    }

    const input: CreateListingInput = {
      format: isDeck ? "deck" : "single",
      source_collection_item_id: fromCollectionItem?.id ?? null,
      source_collection_id: isDeck ? (deck?.id ?? null) : null,
      card_id: isDeck ? null : (fd.get("card_id") as string) || null,
      custom_card_name: isDeck
        ? (deck?.name ?? null)
        : (fd.get("custom_card_name") as string) || null,
      card_name: cardName,
      card_image: isDeck
        ? (deck?.coverImage ?? null)
        : (fd.get("card_image") as string) || null,
      variants,
      languages:
        fd.get("any_language") === "on"
          ? []
          : (fd.getAll("languages") as string[]),
      condition: (fd.get("condition") as string) || null,
      quantity: isDeck ? 1 : Number(fd.get("quantity") || 1),
      price_cop: isDeck ? Number(fd.get("price_cop") || 0) || null : null,
      price_negotiable: fd.get("price_negotiable") === "on",
      description: (fd.get("description") as string) || null,
      city: (fd.get("city") as string) || "",
      photo_paths: photoPaths,
    };

    const res = await createListing(input);

    if (!res.ok) {
      setPending(false);
      setError(res.error);
      if (photoPaths.length) void removeStoragePhotos(photoPaths);
      return;
    }

    router.push(`/anuncio/${res.id}`);
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-5">
      {isDeck ? (
        <div className="flex items-center gap-3 rounded-md border bg-muted/40 px-3 py-2">
          <CardThumb
            src={deck?.coverImage ?? null}
            alt={deck?.name ?? "Deck"}
            className="w-12 shrink-0"
          />
          <div className="min-w-0 text-sm">
            <p className="font-medium">Deck: {deck?.name}</p>
            <p className="text-xs text-muted-foreground">
              Se guardará una copia de las cartas del deck con el anuncio.
            </p>
          </div>
        </div>
      ) : fromCollectionItem ? (
        <p className="rounded-md bg-muted px-3 py-2 text-sm">
          Publicando desde tu inventario:{" "}
          <span className="font-medium">{fromCollectionItem.card_name}</span>
        </p>
      ) : null}

      {!isDeck ? (
        <div className="flex flex-col gap-1.5">
          <Label>Carta</Label>
          <CardPicker
            userId={userId}
            defaultCardId={fromCollectionItem?.card_id ?? undefined}
            defaultCustomName={fromCollectionItem?.custom_card_name ?? undefined}
            defaultCardName={fromCollectionItem?.card_name ?? undefined}
            defaultImage={fromCollectionItem?.image_url ?? undefined}
            locked={Boolean(fromCollectionItem)}
            onSelect={onCardSelect}
          />
        </div>
      ) : null}

      {isDeck ? (
        <LanguageMultiPicker defaultLanguages={["es"]} />
      ) : (
        <LanguageVariantsEditor
          cardId={catalogCardId}
          defaultVariants={[
            {
              language: fromCollectionItem?.language ?? "es",
              finish: fromCollectionItem?.finish,
              stamp: fromCollectionItem?.stamp,
              quantity: fromCollectionItem?.quantity ?? 1,
            },
          ]}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="condition">Estado</Label>
          <Select
            name="condition"
            defaultValue={fromCollectionItem?.condition ?? undefined}
          >
            <SelectTrigger id="condition">
              <SelectValue placeholder="Sin especificar" />
            </SelectTrigger>
            <SelectContent>
              {CONDITIONS.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="city">Ciudad</Label>
          <Select name="city" defaultValue={defaultCity ?? undefined}>
            <SelectTrigger id="city">
              <SelectValue placeholder="Selecciona tu ciudad" />
            </SelectTrigger>
            <SelectContent>
              {CITIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {isDeck ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="price_cop">Precio (COP)</Label>
            <Input
              id="price_cop"
              name="price_cop"
              type="number"
              inputMode="numeric"
              min={0}
              step={100}
              placeholder="15000"
            />
          </div>
        ) : null}
        <label className="flex items-end gap-2 pb-2 text-sm">
          <input type="checkbox" name="price_negotiable" className="size-4" />
          Precio negociable
        </label>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>{isDeck ? "Fotos del deck real" : "Fotos de la carta real"}</Label>
        <PhotoUploader value={files} onChange={setFiles} max={6} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="description">Descripción (opcional)</Label>
        <Textarea
          id="description"
          name="description"
          rows={3}
          maxLength={1000}
          placeholder={
            isDeck
              ? "Detalles: formato (Standard/Expanded), estado general, fundas, dados, etc."
              : "Detalles: centrado, bordes, si viene en funda/toploader, etc."
          }
        />
      </div>

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending
          ? "Publicando…"
          : isDeck
            ? "Publicar deck"
            : "Publicar anuncio"}
      </Button>
    </form>
  );
}
