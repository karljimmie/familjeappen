-- Lagistik – behörigheter (kör efter 01-grund.sql)
-- Nya Supabase-projekt ger inte inloggade användare åtkomst till tabeller automatiskt.
-- Den här filen ger inloggade användare rätt att använda tabellerna.
-- Vem som ser och ändrar vad styrs fortfarande av säkerhetsreglerna (bara den egna familjen).

grant usage on schema public to authenticated;

grant select, insert, update, delete on table
  households, members, places, job_overrides, events, meals, shop_items, calendars
  to authenticated;

grant execute on function is_member(uuid), is_editor(uuid), create_household(text, text, text), claim_invites() to authenticated;
revoke execute on function create_household(text, text, text), claim_invites() from anon, public;

-- Gäller även tabeller som läggs till senare
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
