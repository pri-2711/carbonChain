-- EXAMPLE ONLY. Edit the names and emails, then run the parts you need in the SQL Editor.
-- People must first create an account on the /account page.

insert into public.cities (name) values ('Example City') on conflict (name) do nothing;

insert into public.villages (city_id, name)
  select id, 'Example Village' from public.cities where name = 'Example City'
  on conflict (city_id, name) do nothing;

-- Make an account the Sarpanch of a village.
insert into public.memberships (user_id, role, village_id)
  select u.id, 'sarpanch', v.id from auth.users u, public.villages v
  where u.email = 'sarpanch@example.com' and v.name = 'Example Village'
  on conflict do nothing;

-- Make an account a city administrator.
insert into public.memberships (user_id, role, city_id)
  select u.id, 'city_admin', c.id from auth.users u, public.cities c
  where u.email = 'cityadmin@example.com' and c.name = 'Example City'
  on conflict do nothing;
