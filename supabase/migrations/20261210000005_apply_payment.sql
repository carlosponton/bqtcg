-- Aplica a un pedido el estado de un pago de Mercado Pago (consultado por el
-- servidor a la API de MP, nunca tomado del webhook tal cual). Idempotente.
--   approved → paid (si el monto cuadra). Si el pedido ya había vencido,
--     intenta re-reservar; si no hay stock queda `conflict` (reembolsar).
--   pending / in_process / authorized → amplía la reserva 3 h (PSE, etc.).
--   refunded / charged_back sobre un pedido pagado → refunded (sin restock:
--     la tienda decide).
--   rejected / cancelled → sólo se anota; el comprador puede reintentar y la
--     reserva vence sola.
-- Devuelve el estado final del pedido.
create or replace function public.apply_payment(
  p_order uuid, p_payment_id text, p_status text, p_status_detail text,
  p_amount numeric
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders%rowtype;
  it record;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then
    raise exception 'pedido_no_encontrado';
  end if;

  if p_status = 'approved' then
    if o.status = 'paid' then
      return o.status;
    end if;
    if o.status not in ('pending', 'expired') then
      return o.status;
    end if;

    if p_amount is null or p_amount < o.total_cop then
      update public.orders set status = 'conflict', mp_payment_id = p_payment_id,
        mp_status = p_status, mp_status_detail = 'monto_no_cuadra',
        updated_at = now()
      where id = p_order;
      return 'conflict';
    end if;

    if o.status = 'expired' then
      begin
        for it in
          select id, listing_id, variant_key, quantity from public.order_items
          where order_id = p_order order by listing_id, variant_key
        loop
          perform public.listing_take(it.listing_id, it.variant_key, it.quantity);
        end loop;
      exception when others then
        update public.orders set status = 'conflict',
          mp_payment_id = p_payment_id, mp_status = p_status,
          mp_status_detail = 'pago_tardio_sin_stock', updated_at = now()
        where id = p_order;
        return 'conflict';
      end;
    end if;

    update public.listings l set status = 'closed', updated_at = now()
      from public.order_items i
      where i.order_id = p_order and i.listing_id = l.id
        and l.format = 'deck' and l.status = 'reserved';

    update public.orders set status = 'paid', paid_at = now(),
      mp_payment_id = p_payment_id, mp_status = p_status,
      mp_status_detail = p_status_detail, updated_at = now()
    where id = p_order;
    return 'paid';
  end if;

  if p_status in ('refunded', 'charged_back') then
    if o.status = 'paid' and o.mp_payment_id = p_payment_id then
      update public.orders set status = 'refunded', mp_status = p_status,
        mp_status_detail = p_status_detail, updated_at = now()
      where id = p_order;
      return 'refunded';
    end if;
    return o.status;
  end if;

  if o.status = 'pending' then
    update public.orders set
      mp_payment_id = p_payment_id, mp_status = p_status,
      mp_status_detail = p_status_detail,
      expires_at = case
        when p_status in ('pending', 'in_process', 'authorized', 'in_mediation')
          then greatest(expires_at, now() + interval '3 hours')
        else expires_at end,
      updated_at = now()
    where id = p_order;
  end if;
  return o.status;
end;
$$;

revoke execute on function public.apply_payment(uuid, text, text, text, numeric)
  from public, anon, authenticated;
