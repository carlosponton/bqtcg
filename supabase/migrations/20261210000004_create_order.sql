-- Crea un pedido desde el carrito y reserva su stock (todo o nada).
-- Lo llama SÓLO el servidor (secret key) tras validar con Zod; los precios
-- salen de la base, nunca del cliente. payload:
--   {buyer_id?, buyer_name, buyer_email, buyer_phone, delivery,
--    ship_department?, ship_city?, ship_address?, ship_notes?,
--    shipping_cop, minutes,
--    items: [{listing_id, variant_key|null, variant_label|null, quantity}]}
-- Devuelve {id, access_token, total_cop}.
create or replace function public.create_order(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  oid uuid;
  tok text;
  it record;
  r jsonb;
  subtotal integer := 0;
  shipping integer := greatest(0, coalesce((payload->>'shipping_cop')::integer, 0));
  minutes integer := least(120, greatest(10, coalesce((payload->>'minutes')::integer, 30)));
  n integer := 0;
begin
  perform public.release_expired_orders();

  if payload->>'delivery' = 'pickup' then
    shipping := 0;
  end if;

  insert into public.orders (
    buyer_id, buyer_name, buyer_email, buyer_phone, delivery,
    ship_department, ship_city, ship_address, ship_notes,
    subtotal_cop, shipping_cop, total_cop, expires_at
  ) values (
    nullif(payload->>'buyer_id', '')::uuid,
    payload->>'buyer_name', payload->>'buyer_email', payload->>'buyer_phone',
    payload->>'delivery',
    nullif(payload->>'ship_department', ''), nullif(payload->>'ship_city', ''),
    nullif(payload->>'ship_address', ''), nullif(payload->>'ship_notes', ''),
    1, shipping, 1, now() + make_interval(mins => minutes)
  ) returning id, access_token into oid, tok;

  for it in
    select * from jsonb_to_recordset(payload->'items')
      as x(listing_id uuid, variant_key text, variant_label text, quantity integer)
    order by listing_id, variant_key
  loop
    if it.quantity is null or it.quantity < 1 or it.quantity > 99 then
      raise exception 'linea_invalida:%', it.listing_id;
    end if;
    r := public.listing_take(it.listing_id, it.variant_key, it.quantity);
    insert into public.order_items (
      order_id, listing_id, variant_key, card_name, variant_label, image_url,
      unit_price_cop, quantity, closed_listing
    ) values (
      oid, it.listing_id, it.variant_key, r->>'card_name', it.variant_label,
      r->>'image_url', (r->>'price')::integer, it.quantity,
      (r->>'closed')::boolean
    );
    subtotal := subtotal + (r->>'price')::integer * it.quantity;
    n := n + 1;
  end loop;

  if n = 0 then
    raise exception 'carrito_vacio';
  end if;

  update public.orders set
    subtotal_cop = subtotal,
    total_cop = subtotal + shipping
  where id = oid;

  return jsonb_build_object('id', oid, 'access_token', tok,
    'total_cop', subtotal + shipping);
end;
$$;

revoke execute on function public.create_order(jsonb)
  from public, anon, authenticated;
