-- Cada 5 minutos vence los pedidos sin pagar y devuelve su stock
-- (release_expired_orders). pg_cron viene en todos los planes de Supabase;
-- si este script falla por permisos, actívalo en Database → Extensions →
-- pg_cron y vuelve a correrlo.
create extension if not exists pg_cron with schema pg_catalog;

select cron.unschedule('release-expired-orders')
  where exists (select 1 from cron.job where jobname = 'release-expired-orders');

select cron.schedule(
  'release-expired-orders',
  '*/5 * * * *',
  'select public.release_expired_orders()'
);
