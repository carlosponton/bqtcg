-- Precio y cantidad por idioma en un mismo anuncio (carta suelta):
--   language_variants = [{"language":"es","quantity":3,"price_cop":5000},
--                        {"language":"en","quantity":2,"price_cop":8000}]
-- `languages` / `quantity` / `price_cop` se siguen llenando derivados
-- (idiomas, suma, precio mínimo) para filtros, orden y compatibilidad.
-- Lo escribe la server action como dueña del anuncio (RLS "Editar anuncios
-- propios"), así que no hace falta tocar create_listing. Null en decks.

alter table public.listings
  add column if not exists language_variants jsonb;
