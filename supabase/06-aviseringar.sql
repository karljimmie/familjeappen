-- Lagistik – aviseringar (kör efter 01–05)
-- Tabeller för att skicka aviseringar (web push) till familjens telefoner.

-- Serverns nyckelpar för web push. Skapas automatiskt av funktionen "push" första gången.
create table if not exists push_vapid (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);

-- En rad per telefon som har slagit på aviseringar
create table if not exists push_subs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_id uuid references members(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  prefs jsonb not null default '{}'::jsonb,
  last_ok timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

-- Kommande påminnelser. Räknas ut av appen (t.ex. iPaden på väggen), skickas av servern.
create table if not exists push_queue (
  household_id uuid not null references households(id) on delete cascade,
  key text not null,
  member_id uuid not null,
  kind text not null,          -- 'job' (lämna/hämta), 'event' (händelse), 'morning' (morgonsammanfattning)
  day date not null,           -- dagen det gäller (svensk tid)
  at timestamptz,              -- starttid (för job och event)
  title text not null,
  body text not null default '',
  updated_at timestamptz not null default now(),
  primary key (household_id, key)
);
create index if not exists push_queue_day on push_queue(day);

-- Vad som redan har skickats (så inget skickas två gånger)
create table if not exists push_sent (
  sub_id uuid not null references push_subs(id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (sub_id, key)
);

-- Säkerhet: bara servern kommer åt nycklar, prenumerationer och logg
alter table push_vapid enable row level security;
alter table push_subs enable row level security;
alter table push_sent enable row level security;
revoke all on table push_vapid, push_subs, push_sent from anon, authenticated;

-- Kön: familjemedlemmar läser, de som får ändra skriver
alter table push_queue enable row level security;
drop policy if exists push_queue_read on push_queue;
drop policy if exists push_queue_write on push_queue;
create policy push_queue_read on push_queue for select to authenticated using (is_member(household_id));
create policy push_queue_write on push_queue for all to authenticated using (is_editor(household_id)) with check (is_editor(household_id));
grant select, insert, update, delete on table push_queue to authenticated;
revoke all on table push_queue from anon;

-- Servern (funktionen "push") får använda alla tabellerna
grant select, insert, update, delete on table push_vapid, push_subs, push_queue, push_sent to service_role;
