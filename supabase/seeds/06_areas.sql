-- Local development seed: areas. NEVER run against a hosted project.

-- Reference data: areas. The first five are from "What areas need cleaning?" in The Tidy Team
-- Schedule; the rest are common rooms from online house and move-out cleaning checklists.
-- Safe to run more than once.
insert into public.areas (name) values
  ('Kitchen'),
  ('Bathroom'),
  ('Bedroom'),
  ('Living Area'),
  ('Floor'),
  ('Dining Room'),
  ('Hallway'),
  ('Laundry Room'),
  ('Basement'),
  ('Garage'),
  ('Balcony')
on conflict (name) do nothing;
