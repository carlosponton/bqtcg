-- Pagos con Mercado Pago (Checkout Pro). Un pedido (`orders`) agrupa las
-- líneas del carrito (`order_items`). Compra como invitado: los datos del
-- comprador van en el pedido; `buyer_id` sólo si tenía sesión.
--
-- Flujo: create_order reserva el stock (lo descuenta ya) y el pedido queda
-- `pending` con `expires_at`; el webhook de Mercado Pago llama a
-- apply_payment; release_expired_orders devuelve el stock de los pedidos
-- vencidos sin pago. Todo se escribe SÓLO desde el servidor con la secret
-- key (las funciones no se exponen a anon/authenticated).

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  -- Token para que el comprador invitado vea su pedido (/pedido/[id]?t=).
  access_token text not null
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  buyer_id uuid references public.profiles (id) on delete set null,
  buyer_name text not null check (char_length(buyer_name) between 2 and 120),
  buyer_email text not null check (char_length(buyer_email) between 3 and 254),
  buyer_phone text not null check (char_length(buyer_phone) between 7 and 20),
  delivery text not null check (delivery in ('shipping', 'pickup')),
  ship_department text,
  ship_city text,
  ship_address text,
  ship_notes text,
  subtotal_cop integer not null check (subtotal_cop > 0),
  shipping_cop integer not null default 0 check (shipping_cop >= 0),
  total_cop integer not null check (total_cop > 0),
  -- pending: esperando pago (stock reservado) · paid · expired: venció sin
  -- pago (stock devuelto) · refunded · conflict: pago que no cuadra o llegó
  -- tarde sin stock → revisar y reembolsar a mano.
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'expired', 'refunded', 'conflict')),
  -- Despacho, lo maneja la tienda.
  fulfillment text not null default 'new'
    check (fulfillment in ('new', 'ready', 'shipped', 'delivered', 'cancelled')),
  tracking text,
  mp_preference_id text,
  mp_init_point text,
  mp_payment_id text,
  mp_status text,
  mp_status_detail text,
  expires_at timestamptz not null default now() + interval '30 minutes',
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_shipping_address check (
    delivery = 'pickup'
    or (ship_city is not null and ship_address is not null)
  )
);

create index if not exists orders_status_expires_idx
  on public.orders (status, expires_at);
create index if not exists orders_created_idx
  on public.orders (created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete restrict,
  -- `idioma|acabado|sello` de language_variants; null = deck completo.
  variant_key text,
  card_name text not null,
  variant_label text,
  image_url text,
  unit_price_cop integer not null check (unit_price_cop > 0),
  quantity integer not null check (quantity between 1 and 99),
  -- La reserva dejó el anuncio sin stock y lo cerró: si se libera, se reabre.
  closed_listing boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists order_items_listing_idx on public.order_items (listing_id);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Nadie escribe desde el cliente; sólo la tienda lee (panel de pedidos).
revoke all on public.orders from anon, authenticated;
revoke all on public.order_items from anon, authenticated;
grant select on public.orders to authenticated;
grant select on public.order_items to authenticated;

drop policy if exists "La tienda ve los pedidos" on public.orders;
create policy "La tienda ve los pedidos"
  on public.orders for select to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_store
  ));

drop policy if exists "La tienda ve las líneas de pedido" on public.order_items;
create policy "La tienda ve las líneas de pedido"
  on public.order_items for select to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_store
  ));
