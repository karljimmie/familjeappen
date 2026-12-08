-- Lagistik – Google Kalender (kör efter 01 och 02)
-- Lägger till det som behövs för att synka familjens Google Kalender.

-- Händelser: fält för synken
alter table events add column if not exists deleted boolean not null default false;   -- borttagen i appen, väntar på att tas bort i Google
alter table events add column if not exists sync_state text;                           -- 'push' = ändrad i appen, väntar på att skickas till Google
alter table events add column if not exists recurring_id text;                         -- serie i Google (återkommande händelse)
alter table events add column if not exists all_day boolean not null default false;
alter table events add column if not exists end_date date;

-- Unik koppling mellan händelse och Google-händelse
drop index if exists events_external;
create unique index if not exists events_ext_unique on events(household_id, source, external_id);
create index if not exists events_push on events(household_id) where sync_state = 'push';

-- Kopplingen till Google (bara servern kommer åt den)
create table if not exists google_link (
  household_id uuid primary key references households(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  refresh_token text,
  calendar_id text,
  calendar_name text,
  last_sync timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);
alter table google_link enable row level security;
revoke all on table google_link from anon, authenticated;

-- Status för appen (utan hemligheter)
create or replace function google_status()
returns table(connected boolean, calendar_id text, calendar_name text, last_sync timestamptz, last_error text, connected_by text)
language sql stable security definer set search_path = public as $$
  select g.refresh_token is not null, g.calendar_id, g.calendar_name, g.last_sync, g.last_error,
         (select m.name from members m where m.household_id = g.household_id and m.user_id = g.user_id limit 1)
  from google_link g
  where g.household_id in (select household_id from members where user_id = auth.uid())
  limit 1;
$$;
revoke execute on function google_status() from anon, public;
grant execute on function google_status() to authenticated;
