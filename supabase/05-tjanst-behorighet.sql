-- Lagistik – behörighet för Google-synken (kör efter 03-google.sql)
-- Synkfunktionen (google-sync) arbetar med rollen service_role.
-- Nya Supabase-projekt ger inte den rollen åtkomst till tabellerna automatiskt.

grant usage on schema public to service_role;

grant select, insert, update, delete on table
  households, members, places, job_overrides, events, meals, shop_items, calendars, google_link
  to service_role;

-- Gäller även tabeller som läggs till senare
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
