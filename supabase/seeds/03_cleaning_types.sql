-- Local development seed: cleaning types. NEVER run against a hosted project.

-- Reference data: cleaning types, each with its pill colour. Safe to run more than once.
insert into public.cleaning_types (name, color_motif) values
  ('Regular', 'lime'),
  ('Deep', 'purple'),
  ('Move-In', 'cyan'),
  ('Move-Out', 'orange'),
  ('Construction', 'gold'),
  ('1500+ Square Feet', 'geekblue'),
  ('Diamond Cleaning', 'magenta')
on conflict (name) do update set color_motif = excluded.color_motif;
