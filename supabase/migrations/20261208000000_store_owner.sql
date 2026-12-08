-- Tienda personal: sólo la(s) cuenta(s) con `profiles.is_store = true`
-- publican anuncios (de venta). El resto de usuarios arma colecciones y decks
-- y compra por WhatsApp.
--
-- `is_store` NO tiene grant de update para `authenticated` (grants por
-- columna en 20260830120000), así que sólo se activa desde el SQL Editor:
--   update public.profiles set is_store = true where username = '<tu_usuario>';

alter table public.profiles
  add column if not exists is_store boolean not null default false;

comment on column public.profiles.is_store is
  'Cuenta de la tienda: la única que puede publicar anuncios (create_listing).';

-- El perfil lo crea el trigger handle_new_user; por si acaso, nadie se
-- inserta a sí mismo como tienda.
drop policy if exists "Cada quien inserta su propio perfil" on public.profiles;
create policy "Cada quien inserta su propio perfil"
  on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id and is_store = false);
