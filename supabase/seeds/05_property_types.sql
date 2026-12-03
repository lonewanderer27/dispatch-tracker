-- Local development seed: property types. NEVER run against a hosted project.

-- Reference data: property types (House and Townhouse are in use per The Tidy Team Schedule).
-- Safe to run more than once.
insert into public.property_types (name) values
  ('House'),
  ('Apartment'),
  ('Townhouse'),
  ('Condo'),
  ('Office')
on conflict (name) do nothing;
