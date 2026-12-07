-- Lagistik – databasens grund (etapp 1, del 1)
-- Kör hela filen en gång i Supabase: SQL Editor → New query → klistra in → Run.
-- Skapar tabeller, säkerhetsregler (bara familjen ser sin data) och live-synk.

create extension if not exists pgcrypto;

-- Hushåll (en familj)
create table if not exists households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Familjen',
  settings jsonb not null default '{}'::jsonb,   -- butiksordning, hemvyns rutor, vanliga varor, favoriter
  created_at timestamptz not null default now()
);

-- Personer i hushållet: familj, barn och hjälpare
create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,  -- satt när personen loggar in
  invite_email text,                                           -- e-post som får gå med
  name text not null,
  color text not null default '#557089',
  avatar text not null default 'init',       -- init | icon | img
  icon text default 'star',
  img_url text,
  role text not null default 'view' check (role in ('edit','view')),
  is_kid boolean not null default false,
  is_helper boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists members_user_household on members(household_id, user_id) where user_id is not null;

-- Hjälpfunktioner för säkerhetsreglerna
create or replace function is_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from members where household_id = hid and user_id = auth.uid());
$$;
create or replace function is_editor(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from members where household_id = hid and user_id = auth.uid() and role = 'edit');
$$;

-- Skapa ett nytt hushåll med mig som redigerare
create or replace function create_household(hname text, my_name text, my_color text)
returns uuid language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'Inte inloggad'; end if;
  insert into households(name) values (coalesce(nullif(hname,''),'Familjen')) returning id into hid;
  insert into members(household_id, user_id, name, color, role, sort)
    values (hid, auth.uid(), my_name, coalesce(my_color,'#557089'), 'edit', 0);
  return hid;
end $$;

-- Gå med i hushåll som jag är inbjuden till (matchar min e-post)
create or replace function claim_invites() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update members set user_id = auth.uid(), invite_email = null
   where user_id is null and invite_email is not null
     and lower(invite_email) = lower(auth.jwt() ->> 'email');
  get diagnostics n = row_count;
  return n;
end $$;

-- Platser för lämna och hämta (dagar = schema per veckodag 0–6)
create table if not exists places (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  kid_ids uuid[] not null default '{}',
  days jsonb not null default '{}'::jsonb,
  sort int not null default 0
);

-- Ändringar för enstaka dagar (plats eller aktivitet)
create table if not exists job_overrides (
  household_id uuid not null references households(id) on delete cascade,
  job_key text not null,
  date date not null,
  data jsonb not null default '{}'::jsonb,
  primary key (household_id, job_key, date)
);

-- Händelser: egna och speglade från Google Kalender
create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  title text not null,
  date date not null,
  time text,
  end_time text,
  rep text not null default 'n',          -- n | w | 2w
  who uuid[] not null default '{}',
  drop_by text,                           -- person-id, '' = ingen vald, '-' = behövs inte
  pick_by text,
  pick_time text,
  source text,                            -- null = egen, annars t.ex. 'google', 'Edlevo'
  external_id text,                       -- id i Google eller iCal
  updated_at timestamptz not null default now()
);
create unique index if not exists events_external on events(household_id, source, external_id) where external_id is not null;

-- Veckans mat
create table if not exists meals (
  household_id uuid not null references households(id) on delete cascade,
  date date not null,
  dish text not null default '',
  primary key (household_id, date)
);

-- Inköpslistan
create table if not exists shop_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  cat text not null default 'Övrigt',
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

-- Externa kalendrar (bara de man själv lagt till)
create table if not exists calendars (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  source text not null,
  name text not null,
  url text,
  who uuid[] not null default '{}',
  last_synced timestamptz
);

-- Säkerhet: läsa = medlem, ändra = redigerare
do $$
declare t text;
begin
  foreach t in array array['places','job_overrides','events','meals','shop_items','calendars'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "las_%1$s" on %1$I', t);
    execute format('drop policy if exists "andra_%1$s" on %1$I', t);
    execute format('create policy "las_%1$s" on %1$I for select using (is_member(household_id))', t);
    execute format('create policy "andra_%1$s" on %1$I for all using (is_editor(household_id)) with check (is_editor(household_id))', t);
  end loop;
end $$;


alter table households enable row level security;
drop policy if exists "las_households" on households;
drop policy if exists "andra_households" on households;
create policy "las_households" on households for select using (is_member(id));
create policy "andra_households" on households for update using (is_editor(id)) with check (is_editor(id));

alter table members enable row level security;
drop policy if exists "las_members" on members;
drop policy if exists "andra_members" on members;
create policy "las_members" on members for select using (is_member(household_id));
create policy "andra_members" on members for all using (is_editor(household_id)) with check (is_editor(household_id));

-- Live-synk mellan enheter
do $$
declare t text;
begin
  foreach t in array array['households','members','places','job_overrides','events','meals','shop_items','calendars'] loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
