-- Local development seed: items. NEVER run against a hosted project.

-- Reference data: items cleaners handle. The first eleven are mentioned in at least five job notes
-- in The Tidy Team Schedule; the rest are common appliances and fixtures from online
-- house and move-out cleaning checklists. Safe to run more than once.
insert into public.items (name) values
  ('Oven'),
  ('Stove'),
  ('Fridge'),
  ('Cabinet'),
  ('Window'),
  ('Blind'),
  ('Baseboard'),
  ('Wall'),
  ('Carpet'),
  ('Couch'),
  ('Stairs'),
  ('Dishwasher'),
  ('Microwave'),
  ('Range Hood'),
  ('Light Fixture'),
  ('Ceiling Fan'),
  ('Vent Cover'),
  ('Light Switch'),
  ('Door Handle'),
  ('Window Sill'),
  ('Drawer'),
  ('Mirror'),
  ('Toilet'),
  ('Shower'),
  ('Bathtub'),
  ('Sink'),
  ('Countertop'),
  ('Washing Machine'),
  ('Dryer')
on conflict (name) do nothing;
