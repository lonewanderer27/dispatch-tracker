-- Local development seed: allotted capacity hours per cleaner. NEVER run against a hosted project.
-- Needs 10_cleaners.sql. Safe to run more than once.

insert into public.cleaners_hours (cleaner_id, hours, effective_period)
select c.id, v.hours, daterange('2026-01-01', null, '[)')
from (values
  ('Aimee',  'Calloway',    40),
  ('Jen',    'Ashdown',     40),
  ('Joy',    'Lindqvist',   32),
  ('Leigha', 'Fairweather', 40),
  ('Lynn',   'Orchard',     24),
  ('Nilda',  'Sorrento',    40),
  ('Nosh',   'Maddox',      32),
  ('Ruth',   'Penhallow',   40),
  ('Samira', 'Hollis',      30),
  ('Sheng',  'Whitlock',    40)
) as v(first_name, last_name, hours)
join public.cleaners c on c.first_name = v.first_name and c.last_name = v.last_name
where not exists (
  select 1 from public.cleaners_hours ch where ch.cleaner_id = c.id
);
