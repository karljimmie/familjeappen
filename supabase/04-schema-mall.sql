-- Lagistik – schema som synkar Google Kalender var 5:e minut (MALL)
-- Byt DIN_CRON_NYCKEL mot samma värde som du sparat som CRON_KEY i Supabase (Edge Functions → Secrets).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('lagistik-google-sync') where exists (select 1 from cron.job where jobname = 'lagistik-google-sync');
select cron.schedule('lagistik-google-sync', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://mvxhwdthjtszgxmjjymx.supabase.co/functions/v1/google-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', 'DIN_CRON_NYCKEL'),
    body := '{"action":"cron"}'::jsonb
  );
$$);
