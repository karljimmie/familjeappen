-- Lagistik – schema som skickar aviseringar varje minut (MALL)
-- Byt DIN_CRON_NYCKEL mot samma värde som CRON_KEY (samma som i 04).
select cron.unschedule('lagistik-push') where exists (select 1 from cron.job where jobname = 'lagistik-push');
select cron.schedule('lagistik-push', '* * * * *', $$
  select net.http_post(
    url := 'https://mvxhwdthjtszgxmjjymx.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', 'DIN_CRON_NYCKEL'),
    body := '{"action":"cron"}'::jsonb
  );
$$);
