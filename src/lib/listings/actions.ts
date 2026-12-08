"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { resolveCard } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";
import { isStoreOwner } from "@/lib/store";
import {
  DEFAULT_FINISH,
  DEFAULT_STAMP,
  FINISHES,
  STAMPS,
  variantKey,
  variantsTotals,
  type LanguageVariant,
} from "@/lib/listings";
import type { Database, Json } from "@/types/database";

type ListingUpdate = Database["public"]["Tables"]["listings"]["Update"];

/** Tienda personal: todo anuncio es de venta (kind=offer, for_sale). */
export type CreateListingInput = {
  format?: "single" | "deck";
  source_collection_item_id?: string | null;
  source_collection_id?: string | null;
  card_id?: string | null;
  custom_card_name?: string | null;
  card_name: string;
  card_image?: string | null;
  /** Carta suelta: idiomas con su cantidad y precio. */
  variants?: LanguageVariant[];
  /** Deck: idiomas del anuncio; array vacío = "cualquier idioma". */
  languages: string[];
  condition?: string | null;
  quantity: number;
  price_cop?: number | null;
  price_negotiable: boolean;
  description?: string | null;
  city: string;
  photo_paths: string[];
};

export type CreateListingResult =
  | { ok: true; id: string }
  | { ok: false; error: string; field?: keyof CreateListingInput };

const LANG = ["es", "en", "jp", "pt", "fr", "de", "it", "other"] as const;
const COND = ["M", "NM", "LP", "MP", "HP", "DMG", "graded"] as const;

const FINISH = FINISHES.map((f) => f.value) as [
  (typeof FINISHES)[number]["value"],
  ...(typeof FINISHES)[number]["value"][],
];

const STAMP = STAMPS.map((f) => f.value) as [
  (typeof STAMPS)[number]["value"],
  ...(typeof STAMPS)[number]["value"][],
];

/** Variantes idioma + acabado + sello; `minQty` 1 al publicar, 0 al editar. */
function variantsSchema(minQty: 0 | 1) {
  return z
    .array(
      z.object({
        language: z.enum(LANG, { error: "Elige el idioma." }),
        finish: z.enum(FINISH).catch(DEFAULT_FINISH),
        stamp: z.enum(STAMP).catch(DEFAULT_STAMP),
        quantity: z.coerce
          .number({ error: "Revisa la cantidad." })
          .int({ error: "Revisa la cantidad." })
          .min(minQty, { error: "Revisa la cantidad." })
          .max(999),
        price_cop: z.coerce
          .number({ error: "Ponle precio a cada idioma." })
          .int({ error: "Ponle precio a cada idioma." })
          .min(1, { error: "Ponle precio a cada idioma." })
          .max(99_999_999),
      }),
    )
    .min(1, { error: "Agrega al menos un idioma con su precio." })
    .max(24)
    .refine((vs) => new Set(vs.map(variantKey)).size === vs.length, {
      error: "Repetiste una variante (mismo idioma, acabado y sello).",
    })
    .refine((vs) => vs.some((v) => v.quantity > 0), {
      error: "Al menos un idioma debe tener cantidad.",
    });
}

/** Lee el JSON del input oculto `variants` de `LanguageVariantsEditor`. */
function readVariantsField(value: FormDataEntryValue | null): unknown {
  if (typeof value !== "string" || !value) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

const schema = z
  .object({
    format: z.enum(["single", "deck"]).catch("single"),
    source_collection_item_id: z.uuid().nullish(),
    source_collection_id: z.uuid().nullish(),
    card_id: z.string().trim().nullish(),
    custom_card_name: z.string().trim().max(120).nullish(),
    card_name: z.string().trim().max(160).default(""),
    card_image: z.string().trim().nullish(),
    variants: variantsSchema(1).optional(),
    languages: z.array(z.enum(LANG)).max(8).default([]),
    condition: z.union([z.enum(COND), z.literal(""), z.null()]).optional(),
    quantity: z.coerce.number().int().min(1).max(999).catch(1),
    price_cop: z.coerce.number().int().min(0).max(99_999_999).nullish(),
    price_negotiable: z.boolean().catch(false),
    description: z.string().trim().max(1000).nullish(),
    city: z.string().trim().min(1, { error: "Elige tu ciudad." }).max(60),
    photo_paths: z.array(z.string().trim().min(1)).max(6).default([]),
  })
  .refine((d) => d.format === "deck" || d.card_name.length >= 1, {
    error: "Elige o escribe la carta.",
    path: ["card_name"],
  })
  .refine((d) => d.format !== "deck" || d.source_collection_id != null, {
    error: "Falta el deck de origen.",
    path: ["source_collection_id"],
  })
  .refine((d) => d.format === "deck" || d.variants != null, {
    error: "Agrega al menos un idioma con su precio.",
    path: ["variants"],
  })
  .refine(
    (d) => d.format !== "deck" || (d.price_cop != null && d.price_cop > 0),
    { error: "Ponle un precio a la venta.", path: ["price_cop"] },
  )
  .refine((d) => d.photo_paths.length > 0, {
    error: "Sube al menos una foto real de la carta.",
    path: ["photo_paths"],
  });

export async function createListing(
  input: CreateListingInput,
): Promise<CreateListingResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: first?.message ?? "Revisa los datos del anuncio.",
      field: first?.path[0] as keyof CreateListingInput | undefined,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Inicia sesión para publicar." };
  if (!(await isStoreOwner(user.id))) {
    return { ok: false, error: "Sólo la tienda puede publicar anuncios." };
  }

  const v = parsed.data;
  const isDeck = v.format === "deck";
  const variants = isDeck ? null : (v.variants ?? []);
  const totals = variants ? variantsTotals(variants) : null;

  let resolved: {
    card_id: string | null;
    custom_card_name: string | null;
    card_name: string;
    set_name: string | null;
    image_url: string | null;
  };

  if (isDeck) {
    const { data: deck } = await supabase
      .from("collections")
      .select("id, name, kind, cover_image_url")
      .eq("id", v.source_collection_id!)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!deck || deck.kind !== "deck") {
      return { ok: false, error: "Ese deck ya no existe.", field: "source_collection_id" };
    }
    resolved = {
      card_id: null,
      custom_card_name: deck.name,
      card_name: deck.name,
      set_name: null,
      image_url: deck.cover_image_url,
    };
  } else {
    try {
      resolved = await resolveCard({
        cardId: v.card_id,
        customName: v.custom_card_name,
        cardNameHint: v.card_name,
        imageHint: v.card_image,
      });
    } catch {
      return { ok: false, error: "No se pudo identificar la carta." };
    }
  }

  const payload: Record<string, Json> = {
    kind: "offer",
    format: v.format,
    for_sale: true,
    for_trade: false,
    source_collection_item_id: v.source_collection_item_id ?? null,
    source_collection_id: isDeck ? (v.source_collection_id ?? null) : null,
    card_id: resolved.card_id,
    custom_card_name: resolved.custom_card_name,
    card_name: resolved.card_name,
    set_name: resolved.set_name,
    image_url: resolved.image_url,
    languages: totals
      ? totals.languages
      : v.languages.length
        ? [...new Set(v.languages)]
        : ["any"],
    condition: v.condition || null,
    quantity: totals ? totals.quantity : 1,
    price_cop: totals ? totals.price_cop : (v.price_cop ?? null),
    price_negotiable: v.price_negotiable,
    trade_for: null,
    description: v.description || null,
    city: v.city,
    photo_paths: v.photo_paths,
  };

  const { data, error } = await supabase.rpc("create_listing", { payload });

  if (error || !data) {
    const msg = error?.message ?? "";
    return {
      ok: false,
      error: msg.includes("foto")
        ? "Este anuncio necesita al menos una foto real de la carta."
        : msg.includes("ciudad")
          ? "Elige tu ciudad."
          : msg.includes("tienda")
            ? "Sólo la tienda puede publicar anuncios."
            : "No se pudo publicar el anuncio. Intenta de nuevo.",
    };
  }

  const listingId = data as string;

  // La RPC no conoce las variantes: se guardan como dueña del anuncio.
  if (variants) {
    const { error: vErr } = await supabase
      .from("listings")
      .update({ language_variants: variants })
      .eq("id", listingId)
      .eq("user_id", user.id);
    if (vErr) {
      console.error("[createListing] language_variants", vErr.message);
    }
  }

  revalidatePath("/coleccion");
  if (isDeck && v.source_collection_id) {
    revalidatePath(`/coleccion/${v.source_collection_id}`);
  }
  revalidatePath("/panel");
  return { ok: true, id: listingId };
}

// --- Gestión de anuncios propios (desde /panel) --------------------------

export type ListingActionResult = { ok: true } | { ok: false; error: string };

const MANAGE_STATUS = ["active", "reserved", "closed"] as const;

async function ownListingMutation(
  id: string,
  patch: ListingUpdate,
  extraEq?: { column: string; value: string },
): Promise<ListingActionResult> {
  if (!z.uuid().safeParse(id).success) {
    return { ok: false, error: "Anuncio no válido." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Inicia sesión." };

  let q = supabase
    .from("listings")
    .update(patch)
    .eq("id", id)
    .eq("user_id", user.id);
  if (extraEq) q = q.eq(extraEq.column, extraEq.value);

  const { error } = await q;
  if (error) return { ok: false, error: "No se pudo actualizar el anuncio." };

  revalidatePath("/panel");
  revalidatePath("/explorar");
  revalidatePath(`/anuncio/${id}`);
  return { ok: true };
}

/** Cambia el estado del anuncio: activo / reservado / cerrado. */
export async function setListingStatus(
  id: string,
  status: (typeof MANAGE_STATUS)[number],
): Promise<ListingActionResult> {
  if (!MANAGE_STATUS.includes(status)) {
    return { ok: false, error: "Estado no válido." };
  }
  return ownListingMutation(id, { status });
}

const BUMP_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 h

/** Sube el anuncio al tope del feed (sólo si está activo y no se subió hace poco). */
export async function bumpListing(id: string): Promise<ListingActionResult> {
  if (!z.uuid().safeParse(id).success) {
    return { ok: false, error: "Anuncio no válido." };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Inicia sesión." };

  const { data: row } = await supabase
    .from("listings")
    .select("bumped_at, status")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!row) return { ok: false, error: "Anuncio no encontrado." };
  if (row.status !== "active") {
    return { ok: false, error: "Solo puedes subir anuncios activos." };
  }
  if (Date.now() - new Date(row.bumped_at).getTime() < BUMP_COOLDOWN_MS) {
    return {
      ok: false,
      error: "Ya lo subiste hace poco. Puedes volver a subirlo en unas horas.",
    };
  }

  return ownListingMutation(id, { bumped_at: new Date().toISOString() });
}

/** Baja el anuncio (borrado suave: queda como "removed"). */
export async function removeListing(id: string): Promise<ListingActionResult> {
  return ownListingMutation(id, { status: "removed" });
}

/** Reemplaza el set de fotos de un anuncio propio (vía RPC SECURITY DEFINER). */
export async function saveListingPhotos(
  listingId: string,
  paths: string[],
): Promise<ListingActionResult> {
  if (!z.uuid().safeParse(listingId).success) {
    return { ok: false, error: "Anuncio no válido." };
  }
  const clean = paths.map((p) => p.trim()).filter(Boolean).slice(0, 6);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Inicia sesión." };

  const { error } = await supabase.rpc("replace_listing_photos", {
    p_listing_id: listingId,
    p_paths: clean,
  });

  if (error) {
    return {
      ok: false,
      error: error.message.includes("foto")
        ? "El anuncio necesita al menos una foto."
        : "No se pudieron guardar las fotos.",
    };
  }

  revalidatePath("/panel");
  revalidatePath("/explorar");
  revalidatePath(`/anuncio/${listingId}`);
  return { ok: true };
}

// --- Editar un anuncio propio -----------------------------------------------

export type EditListingState = {
  error?: string;
  fieldErrors?: Partial<Record<string, string>>;
};

const editSchema = z
  .object({
    id: z.uuid(),
    variants: variantsSchema(0).optional(),
    languages: z.array(z.enum(LANG)).max(8).default([]),
    condition: z.union([z.enum(COND), z.literal("")]).default(""),
    quantity: z.coerce.number().int().min(1).max(999).catch(1),
    price_cop: z.coerce.number().int().min(0).max(99_999_999).nullish(),
    price_negotiable: z.boolean(),
    description: z.string().trim().max(1000).nullish(),
  })
  .refine(
    (d) => d.variants != null || (d.price_cop != null && d.price_cop > 0),
    { error: "Ponle un precio a la venta.", path: ["price_cop"] },
  );

export async function updateListing(
  _prev: EditListingState,
  formData: FormData,
): Promise<EditListingState> {
  const raw = {
    id: String(formData.get("id") ?? ""),
    variants: readVariantsField(formData.get("variants")),
    languages:
      formData.get("any_language") === "on"
        ? []
        : formData.getAll("languages").map(String),
    condition: String(formData.get("condition") ?? ""),
    quantity: formData.get("quantity"),
    price_cop: formData.get("price_cop") || null,
    price_negotiable: formData.get("price_negotiable") === "on",
    description: formData.get("description"),
  };

  const parsed = editSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] ??= issue.message;
    }
    return { error: "Revisa los datos.", fieldErrors };
  }

  const v = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Inicia sesión." };

  const totals = v.variants ? variantsTotals(v.variants) : null;

  const patch: ListingUpdate = {
    for_sale: true,
    for_trade: false,
    ...(totals
      ? {
          languages: totals.languages,
          quantity: totals.quantity,
          price_cop: totals.price_cop,
          language_variants: v.variants,
        }
      : {
          languages: v.languages.length ? [...new Set(v.languages)] : ["any"],
          quantity: v.quantity,
          price_cop: v.price_cop ?? null,
        }),
    condition: v.condition || null,
    price_negotiable: v.price_negotiable,
    trade_for: null,
    description: v.description?.trim() || null,
  };

  const { error } = await supabase
    .from("listings")
    .update(patch)
    .eq("id", v.id)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo guardar. Revisa los datos e intenta de nuevo." };
  }

  revalidatePath("/panel");
  revalidatePath("/explorar");
  revalidatePath(`/anuncio/${v.id}`);
  redirect("/panel");
}
