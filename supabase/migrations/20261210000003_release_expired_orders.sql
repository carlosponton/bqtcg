-- Vence los pedidos `pending` cuyo `expires_at` ya pasó y devuelve su stock.
-- Se llama al crear un pedido (create_order) y desde el cron
-- /api/cron/release-orders. Devuelve cuántos pedidos venció.
create or replace function public.release_expired_orders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  o record;
  it record;
  n integer := 0;
begin
  for o in
    select id from public.orders
    where status = 'pending' and expires_at < now()
    order by created_at
    for update skip locked
  loop
    update public.orders set status = 'expired', updated_at = now()
      where id = o.id;
    for it in
      select listing_id, variant_key, quantity, closed_listing
      from public.order_items where order_id = o.id
      order by listing_id
    loop
      perform public.listing_restock(it.listing_id, it.variant_key,
        it.quantity, it.closed_listing);
    end loop;
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke execute on function public.release_expired_orders()
  from public, anon, authenticated;
