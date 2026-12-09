-- Devuelve al anuncio las unidades de una línea de pedido liberada.
-- Carta suelta: suma a la variante y recalcula los derivados; si la reserva
-- lo había cerrado (p_reopen) y sigue cerrado, lo reactiva. Deck: de
-- `reserved` vuelve a `active`. Si la variante ya no existe (la tienda la
-- borró), no hace nada.
create or replace function public.listing_restock(
  p_listing uuid, p_variant_key text, p_qty integer, p_reopen boolean
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.listings%rowtype;
  v jsonb;
  idx integer;
  el jsonb;
  total integer;
  min_price integer;
begin
  select * into l from public.listings where id = p_listing for update;
  if not found or l.status = 'removed' then
    return;
  end if;

  if l.format = 'deck' then
    if l.status = 'reserved' then
      update public.listings set status = 'active', updated_at = now()
        where id = p_listing;
    end if;
    return;
  end if;

  v := l.language_variants;
  if v is null or jsonb_typeof(v) <> 'array' or p_variant_key is null then
    return;
  end if;

  select t.ord - 1, t.e into idx, el
    from jsonb_array_elements(v) with ordinality as t(e, ord)
    where coalesce(t.e->>'language', '') || '|' ||
          coalesce(t.e->>'finish', 'normal') || '|' ||
          coalesce(t.e->>'stamp', 'none') = p_variant_key
    limit 1;
  if idx is null then
    return;
  end if;

  v := jsonb_set(v, array[idx::text, 'quantity'],
    to_jsonb(coalesce((el->>'quantity')::integer, 0) + p_qty));

  select coalesce(sum((e->>'quantity')::integer), 0) into total
    from jsonb_array_elements(v) e;
  select min((e->>'price_cop')::numeric)::integer into min_price
    from jsonb_array_elements(v) e
    where (e->>'quantity')::integer > 0;

  update public.listings set
    language_variants = v,
    quantity = least(999, greatest(1, total)),
    price_cop = coalesce(min_price, price_cop),
    status = case when p_reopen and status = 'closed' then 'active' else status end,
    updated_at = now()
  where id = p_listing;
end;
$$;

revoke execute on function public.listing_restock(uuid, text, integer, boolean)
  from public, anon, authenticated;
