-- Descuenta `p_qty` unidades de un anuncio (reserva de un pedido).
-- Carta suelta: la variante `p_variant_key` (idioma|acabado|sello) de
-- language_variants, recalculando languages / quantity / price_cop; si el
-- anuncio queda sin stock se cierra. Deck (p_variant_key null): pasa a
-- `reserved`. Devuelve {price, closed, card_name, image_url}. Lanza
-- 'sin_stock:<nombre>' si no alcanza. Bloquea la fila del anuncio.
create or replace function public.listing_take(
  p_listing uuid, p_variant_key text, p_qty integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.listings%rowtype;
  v jsonb;
  idx integer;
  el jsonb;
  have integer;
  total integer;
  min_price integer;
  closed boolean := false;
begin
  select * into l from public.listings where id = p_listing for update;
  if not found or l.status <> 'active' or l.kind <> 'offer' or not l.for_sale then
    raise exception 'no_disponible:%', coalesce(l.card_name, p_listing::text);
  end if;

  if l.format = 'deck' then
    if p_variant_key is not null or p_qty <> 1 or l.price_cop is null then
      raise exception 'linea_invalida:%', l.card_name;
    end if;
    update public.listings set status = 'reserved', updated_at = now()
      where id = p_listing;
    return jsonb_build_object('price', l.price_cop, 'closed', false,
      'card_name', l.card_name, 'image_url', l.image_url);
  end if;

  v := l.language_variants;
  if v is null or jsonb_typeof(v) <> 'array' or p_variant_key is null then
    raise exception 'linea_invalida:%', l.card_name;
  end if;

  select t.ord - 1, t.e into idx, el
    from jsonb_array_elements(v) with ordinality as t(e, ord)
    where coalesce(t.e->>'language', '') || '|' ||
          coalesce(t.e->>'finish', 'normal') || '|' ||
          coalesce(t.e->>'stamp', 'none') = p_variant_key
    limit 1;
  if idx is null then
    raise exception 'linea_invalida:%', l.card_name;
  end if;

  have := coalesce((el->>'quantity')::integer, 0);
  if have < p_qty then
    raise exception 'sin_stock:%', l.card_name;
  end if;

  v := jsonb_set(v, array[idx::text, 'quantity'], to_jsonb(have - p_qty));

  select coalesce(sum((e->>'quantity')::integer), 0) into total
    from jsonb_array_elements(v) e;
  select min((e->>'price_cop')::numeric)::integer into min_price
    from jsonb_array_elements(v) e
    where (e->>'quantity')::integer > 0;
  closed := total = 0;

  update public.listings set
    language_variants = v,
    quantity = least(999, greatest(1, total)),
    price_cop = coalesce(min_price, price_cop),
    status = case when closed then 'closed' else status end,
    updated_at = now()
  where id = p_listing;

  return jsonb_build_object(
    'price', round((el->>'price_cop')::numeric)::integer,
    'closed', closed, 'card_name', l.card_name, 'image_url', l.image_url);
end;
$$;

revoke execute on function public.listing_take(uuid, text, integer)
  from public, anon, authenticated;
