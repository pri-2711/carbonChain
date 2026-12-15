-- Household records, villages, cities and roles. Run once in the Supabase SQL Editor, after schema.sql.
-- Safe to run again. It does not touch emission_factors.
-- Only what a household typed is stored; results are calculated on the server each time.

create table if not exists public.cities (
  id   uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) between 1 and 80)
);
create table if not exists public.villages (
  id      uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id),
  name    text not null check (length(btrim(name)) between 1 and 80),
  unique (city_id, name)
);
create table if not exists public.localities (
  id         uuid primary key default gen_random_uuid(),
  village_id uuid not null references public.villages (id) on delete cascade,
  name       text not null check (length(btrim(name)) between 1 and 80),
  unique (village_id, name),
  unique (id, village_id)
);
-- A household is identified by a code, not by a person's name.
create table if not exists public.households (
  id          uuid primary key default gen_random_uuid(),
  village_id  uuid not null,
  locality_id uuid not null,
  code        text not null check (code ~ '^[A-Za-z0-9][A-Za-z0-9 _./-]{0,39}$'),
  owner_id    uuid unique references auth.users (id) on delete set null,
  claim_code  text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  created_at  timestamptz not null default now(),
  unique (village_id, code),
  foreign key (locality_id, village_id) references public.localities (id, village_id) on delete cascade
);
-- One record per household per two-month period. Periods start in an odd month.
create table if not exists public.assessments (
  household_id uuid not null references public.households (id) on delete cascade,
  period       date not null check (extract(day from period) = 1 and extract(month from period)::int % 2 = 1),
  inputs       jsonb not null check (jsonb_typeof(inputs) = 'object' and length(inputs::text) < 4000),
  source       text not null default 'self' check (source in ('self', 'sarpanch', 'csv')),
  updated_by   uuid,
  updated_at   timestamptz not null default now(),
  primary key (household_id, period)
);
-- Sarpanch and city administrators. Rows are added only by the project team, in the SQL Editor.
create table if not exists public.memberships (
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null check (role in ('sarpanch', 'city_admin')),
  village_id uuid references public.villages (id) on delete cascade,
  city_id    uuid references public.cities (id) on delete cascade,
  check ((role = 'sarpanch' and village_id is not null and city_id is null)
      or (role = 'city_admin' and city_id is not null and village_id is null)),
  unique nulls not distinct (user_id, role, village_id, city_id)
);
create table if not exists public.drives (
  id              uuid primary key default gen_random_uuid(),
  village_id      uuid not null references public.villages (id) on delete cascade,
  organisation_id text check (length(organisation_id) <= 60),
  planned_on      date not null,
  trees_planned   integer not null check (trees_planned between 1 and 1000000),
  trees_planted   integer check (trees_planted between 0 and 1000000),
  note            text check (length(note) <= 500),
  created_at      timestamptz not null default now()
);

-- Role checks. "security definer" lets policies use them without recursion.
create or replace function public.is_sarpanch(v uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships where user_id = auth.uid() and role = 'sarpanch' and village_id = v)
$$;
create or replace function public.is_city_admin(c uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships where user_id = auth.uid() and role = 'city_admin' and city_id = c)
$$;
create or replace function public.can_use_household(h uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.households
    where id = h and (owner_id = auth.uid() or public.is_sarpanch(village_id)))
$$;

-- A household account links itself using the code its Sarpanch gave it.
create or replace function public.claim_household(p_code text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare found_id uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.households where owner_id = auth.uid()) then raise exception 'already_linked'; end if;
  update public.households set owner_id = auth.uid()
    where claim_code = lower(btrim(p_code)) and owner_id is null returning id into found_id;
  if found_id is null then raise exception 'invalid_code'; end if;
  return found_id;
end $$;

-- A Sarpanch can unlink an account and issue a new code.
create or replace function public.release_household(p_household uuid) returns text
  language plpgsql security definer set search_path = '' as $$
declare new_code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  update public.households set owner_id = null, claim_code = new_code
    where id = p_household and public.is_sarpanch(village_id);
  if not found then raise exception 'forbidden'; end if;
  return new_code;
end $$;

-- City administrators get figures for their city WITHOUT household ids or codes.
create or replace function public.city_records(p_city uuid, p_period date)
  returns table (village_id uuid, village_name text, locality_id uuid, locality_name text, has_household boolean, inputs jsonb)
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_city_admin(p_city) then raise exception 'forbidden'; end if;
  return query
    select v.id, v.name, l.id, l.name, h.id is not null, a.inputs
    from public.villages v
    left join public.localities l on l.village_id = v.id
    left join public.households h on h.locality_id = l.id
    left join public.assessments a on a.household_id = h.id and a.period = p_period
    where v.city_id = p_city
    order by v.name, l.name;
end $$;

-- Who changed a record is set by the database, not by the client.
create or replace function public.stamp_assessment() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  if not exists (select 1 from public.households h where h.id = new.household_id and public.is_sarpanch(h.village_id)) then
    new.source := 'self';
  end if;
  return new;
end $$;
drop trigger if exists stamp_assessment on public.assessments;
create trigger stamp_assessment before insert or update on public.assessments
  for each row execute function public.stamp_assessment();

-- Row Level Security. Signed-out visitors can read none of these tables.
alter table public.cities enable row level security;
alter table public.villages enable row level security;
alter table public.localities enable row level security;
alter table public.households enable row level security;
alter table public.assessments enable row level security;
alter table public.memberships enable row level security;
alter table public.drives enable row level security;

revoke all on public.cities, public.villages, public.localities, public.households,
  public.assessments, public.memberships, public.drives from anon, authenticated;
grant select on public.cities, public.villages, public.localities, public.households,
  public.assessments, public.memberships, public.drives to authenticated;
grant insert (village_id, name) on public.localities to authenticated;
grant insert (village_id, locality_id, code), update (locality_id, code), delete on public.households to authenticated;
grant insert, update, delete on public.assessments to authenticated;
grant insert (village_id, organisation_id, planned_on, trees_planned, trees_planted, note),
  update (planned_on, trees_planted, note), delete on public.drives to authenticated;

drop policy if exists "read cities" on public.cities;
create policy "read cities" on public.cities for select to authenticated using (true);
drop policy if exists "read villages" on public.villages;
create policy "read villages" on public.villages for select to authenticated using (true);
drop policy if exists "read localities" on public.localities;
create policy "read localities" on public.localities for select to authenticated using (true);
drop policy if exists "sarpanch adds localities" on public.localities;
create policy "sarpanch adds localities" on public.localities for insert to authenticated with check (public.is_sarpanch(village_id));

drop policy if exists "see own or village households" on public.households;
create policy "see own or village households" on public.households for select to authenticated
  using (owner_id = auth.uid() or public.is_sarpanch(village_id));
drop policy if exists "sarpanch adds households" on public.households;
create policy "sarpanch adds households" on public.households for insert to authenticated with check (public.is_sarpanch(village_id));
drop policy if exists "sarpanch edits households" on public.households;
create policy "sarpanch edits households" on public.households for update to authenticated
  using (public.is_sarpanch(village_id)) with check (public.is_sarpanch(village_id));
drop policy if exists "sarpanch removes households" on public.households;
create policy "sarpanch removes households" on public.households for delete to authenticated using (public.is_sarpanch(village_id));

drop policy if exists "own or village records" on public.assessments;
create policy "own or village records" on public.assessments for all to authenticated
  using (public.can_use_household(household_id)) with check (public.can_use_household(household_id));

drop policy if exists "see own roles" on public.memberships;
create policy "see own roles" on public.memberships for select to authenticated using (user_id = auth.uid());

drop policy if exists "sarpanch manages drives" on public.drives;
create policy "sarpanch manages drives" on public.drives for all to authenticated
  using (public.is_sarpanch(village_id)) with check (public.is_sarpanch(village_id));

revoke execute on function public.is_sarpanch(uuid), public.is_city_admin(uuid), public.can_use_household(uuid),
  public.claim_household(text), public.release_household(uuid), public.city_records(uuid, date),
  public.stamp_assessment() from public, anon;
grant execute on function public.is_sarpanch(uuid), public.is_city_admin(uuid), public.can_use_household(uuid),
  public.claim_household(text), public.release_household(uuid), public.city_records(uuid, date) to authenticated;
