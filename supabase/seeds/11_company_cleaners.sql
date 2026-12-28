-- Local development seed: the companies each cleaner works for. NEVER run against a hosted project.
-- Needs 02_companies.sql and 10_cleaners.sql.

-- Company links for the roster above: most cleaners work for The Tidy Team, with a few
-- assigned to multiple companies so multi-company lists and edit forms can be tested locally.
-- Runs after 10_cleaners.sql, so it looks the cleaners up by full name. Safe to run more than once.
insert into public.company_cleaners (cleaner_id, company_id, created_at)
select c.id, co.id, v.started_at::timestamp at time zone 'America/Edmonton'
from (values
  ('Aimee',  'Calloway',    'The Tidy Team', '2024-06-03 12:00'),
  ('Aimee',  'Calloway',    'Maids in Pink', '2025-02-10 12:00'),
  ('Aimee',  'Calloway',    'Diamond MIP',   '2025-11-03 12:00'),
  ('Jen',    'Ashdown',     'The Tidy Team', '2026-05-18 12:00'),
  ('Joy',    'Lindqvist',   'The Tidy Team', '2025-04-07 12:00'),
  ('Joy',    'Lindqvist',   'Maids in Pink', '2026-02-16 12:00'),
  ('Leigha', 'Fairweather', 'The Tidy Team', '2024-09-16 12:00'),
  ('Lynn',   'Orchard',     'The Tidy Team', '2025-07-14 12:00'),
  ('Nilda',  'Sorrento',    'The Tidy Team', '2025-01-20 12:00'),
  ('Nosh',   'Maddox',      'The Tidy Team', '2025-10-06 12:00'),
  ('Ruth',   'Penhallow',   'The Tidy Team', '2026-01-19 12:00'),
  ('Samira', 'Hollis',      'The Tidy Team', '2026-03-23 12:00'),
  ('Sheng',  'Whitlock',    'The Tidy Team', '2026-08-10 12:00')
) as v(first_name, last_name, company, started_at)
join public.cleaners c on c.first_name = v.first_name and c.last_name = v.last_name
join public.companies co on co.name = v.company
on conflict (cleaner_id, company_id) do nothing;
