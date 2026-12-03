-- Local development seed 6 of 6: preferred cleaners (T3C-B33). Needs 03_roster.sql (the cleaners and
-- two clients) and 04_cleaning_jobs.sql (the other clients). Safe to run more than once.
-- Harbour Build has four, so the clients list overflows; Parker Bexley two; Drew Stanhope one; every
-- other client has none, which covers the empty state.

insert into public.preferred_cleaners (client_id, cleaner_id)
select v.client_id::uuid, c.id
from (values
  ('d0000000-0000-0000-0000-000000000002', 'Aimee', 'Calloway'),
  ('d0000000-0000-0000-0000-000000000002', 'Jen', 'Ashdown'),
  ('d0000000-0000-0000-0000-000000000002', 'Joy', 'Lindqvist'),
  ('d0000000-0000-0000-0000-000000000002', 'Lynn', 'Orchard'),
  ('e1000000-0000-0000-0000-000000000001', 'Ruth', 'Penhallow'),
  ('e1000000-0000-0000-0000-000000000001', 'Samira', 'Hollis'),
  ('e1000000-0000-0000-0000-000000000002', 'Nosh', 'Maddox')
) as v(client_id, first_name, last_name)
join public.cleaners c on c.first_name = v.first_name and c.last_name = v.last_name
join public.clients cl on cl.id = v.client_id::uuid
on conflict (client_id, cleaner_id) do nothing;
