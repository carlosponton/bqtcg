-- Inventario por acabado y sello: una carta de la colección ahora dice si es
-- normal / holo / reverse… (`finish`) y si trae sello de Liga, Prerelease…
-- (`stamp`). Valores en `FINISHES` / `STAMPS` de src/lib/listings.ts
-- (validados con Zod en la server action; sin check para poder sumar valores).

alter table public.collection_items
  add column if not exists finish text not null default 'normal',
  add column if not exists stamp text not null default 'none';
