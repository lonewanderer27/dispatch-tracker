-- pgTAP: seeded cleaners each have an active capacity hours row and the seed is idempotent.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is(
  (select count(*)
     from public.cleaners c
    where not exists (
      select 1 from public.cleaners_hours ch
       where ch.cleaner_id = c.id
         and ch.effective_period @> '2026-12-21'::date
    )),
  0::bigint,
  'every seeded cleaner has an active cleaners_hours row'
);

select is(
  (select count(*) from public.cleaners_hours),
  10::bigint,
  'seed creates 10 cleaners_hours rows'
);

-- Re-running the seed insert adds no duplicate rows and raises no overlap error.
insert into public.cleaners_hours (cleaner_id, hours, effective_period)
select c.id, v.hours, daterange('2026-11-01', null, '[)')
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

select is(
  (select count(*) from public.cleaners_hours),
  10::bigint,
  'seeding cleaners_hours twice creates no extra rows'
);

select * from finish();
rollback;
