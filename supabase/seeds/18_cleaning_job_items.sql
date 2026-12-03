-- Local development seed: the items each seeded cleaning job covers. NEVER run against a hosted project.
-- Needs 07_items.sql and 13_cleaning_jobs.sql.
-- Source: the cleaning type of each job and the things named in its notes in the anonymised
-- copy of The Tidy Team Schedule (oven, fridge, cabinets, windows, baseboards, walls, carpet,
-- basement). Safe to run more than once.

-- Items named in the notes (12). They are the specific asks, so they are flagged as priorities.
insert into public.cleaning_job_items (cleaning_job_id, item_id, priority)
select v.job_id::uuid, i.id, true
from (values
  ('e3000000-0000-0000-0000-000000000007', 'Oven'),
  ('e3000000-0000-0000-0000-000000000007', 'Fridge'),
  ('e3000000-0000-0000-0000-000000000078', 'Fridge'),
  ('e3000000-0000-0000-0000-000000000179', 'Cabinet'),
  ('e3000000-0000-0000-0000-000000000193', 'Oven'),
  ('e3000000-0000-0000-0000-000000000193', 'Fridge'),
  ('e3000000-0000-0000-0000-000000000193', 'Window'),
  ('e3000000-0000-0000-0000-000000000193', 'Baseboard'),
  ('e3000000-0000-0000-0000-000000000193', 'Wall'),
  ('e3000000-0000-0000-0000-000000000193', 'Carpet'),
  ('e3000000-0000-0000-0000-000000000388', 'Window'),
  ('e3000000-0000-0000-0000-000000000388', 'Wall')
) as v(job_id, item_name)
join public.items i on i.name = v.item_name
on conflict (cleaning_job_id, item_id) do nothing;
