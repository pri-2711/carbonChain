-- Run in the Supabase SQL Editor, then run seed.sql.
create table if not exists public.emission_factors (
  source_key text primary key,
  label      text not null,
  unit       text not null,
  factor     numeric check (factor >= 0),  -- NULL means unknown
  reference  text not null
);

-- The publishable key may read the factors and nothing else.
alter table public.emission_factors enable row level security;
revoke all on public.emission_factors from anon, authenticated;
grant select on public.emission_factors to anon, authenticated;

drop policy if exists "Anyone can read emission factors" on public.emission_factors;
create policy "Anyone can read emission factors"
  on public.emission_factors for select
  to anon, authenticated
  using (true);
