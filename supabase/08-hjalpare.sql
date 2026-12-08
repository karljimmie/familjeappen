-- Lagistik – hjälpare (kör efter 01–07)
-- En hjälpare (t.ex. Farmor) ser bara de lämningar och hämtningar hon är satt på, i alla familjer hon hjälper.
-- Hon kommer aldrig åt familjens övriga data.

-- Koppling: vilken inloggad person som är hjälparen i en familj
create table if not exists helper_links (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  member_id uuid not null unique references members(id) on delete cascade,
  invite_email text,
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table helper_links enable row level security;
drop policy if exists helper_links_read on helper_links;
drop policy if exists helper_links_write on helper_links;
create policy helper_links_read on helper_links for select to authenticated using (is_member(household_id) or user_id = auth.uid());
create policy helper_links_write on helper_links for all to authenticated using (is_editor(household_id)) with check (is_editor(household_id));

-- Hjälparens uppdrag. Räknas ut av familjens app och innehåller bara det hjälparen behöver se.
create table if not exists helper_tasks (
  household_id uuid not null references households(id) on delete cascade,
  key text not null,
  member_id uuid not null references members(id) on delete cascade,
  day date not null,
  time text not null default '',
  kind text not null,                 -- 'l' = lämna, 'h' = hämta
  kids text not null default '',
  place text not null default '',
  note text not null default '',
  family text not null default '',
  updated_at timestamptz not null default now(),
  primary key (household_id, key)
);
create index if not exists helper_tasks_member on helper_tasks(member_id, day);
alter table helper_tasks enable row level security;
drop policy if exists helper_tasks_read on helper_tasks;
drop policy if exists helper_tasks_write on helper_tasks;
create policy helper_tasks_read on helper_tasks for select to authenticated using (
  is_member(household_id)
  or exists (select 1 from helper_links l where l.member_id = helper_tasks.member_id and l.user_id = auth.uid())
);
create policy helper_tasks_write on helper_tasks for all to authenticated using (is_editor(household_id)) with check (is_editor(household_id));

grant select, insert, update, delete on table helper_links, helper_tasks to authenticated;
revoke all on table helper_links, helper_tasks from anon;
grant select, insert, update, delete on table helper_links, helper_tasks to service_role;

-- Hjälparen loggar in: koppla inbjudan till kontot
create or replace function claim_helper_invites() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update helper_links set user_id = auth.uid(), invite_email = null
   where user_id is null and invite_email is not null
     and lower(invite_email) = lower(auth.jwt() ->> 'email');
  get diagnostics n = row_count;
  return n;
end $$;

-- Vilka familjer hjälper jag? (bara familjens namn och vad familjen kallar mig)
create or replace function my_helping()
returns table(household_id uuid, member_id uuid, family text, helper_name text)
language sql stable security definer set search_path = public as $$
  select l.household_id, l.member_id, h.name, m.name
  from helper_links l
  join households h on h.id = l.household_id
  join members m on m.id = l.member_id
  where l.user_id = auth.uid();
$$;

revoke execute on function claim_helper_invites(), my_helping() from anon, public;
grant execute on function claim_helper_invites(), my_helping() to authenticated;

-- Aviseringar: en hjälpare utan egen familj kan också ha en telefon registrerad
alter table push_subs alter column household_id drop not null;
