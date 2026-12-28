-- pgTAP: seeded clients and company_cleaners have realistic staggered created_at dates (T3C-S130).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(distinct created_at) from public.clients),
  11::bigint,
  'all 11 seeded clients have distinct created_at timestamps'
);

select is(
  (select count(*) from public.clients c
    where exists (
      select 1 from public.cleaning_jobs j
       where j.client_id = c.id
         and c.created_at >= j.schedule
    )),
  0::bigint,
  'every seeded client was created before its cleaning jobs'
);

select is(
  (select count(distinct created_at) from public.company_cleaners),
  13::bigint,
  'all 13 seeded company_cleaners links have distinct started-working-at timestamps'
);

select ok(
  (select min(created_at) < '2025-01-01'::timestamptz
      and max(created_at) < '2026-09-01'::timestamptz
     from public.company_cleaners),
  'seeded company_cleaners start dates span 2024 to August 2026 before demo jobs'
);

-- Re-running the seed inserts creates no duplicates.
insert into public.clients (id, company_id, name, created_at)
select v.id::uuid, co.id, v.name, v.created_at::timestamp at time zone 'America/Edmonton'
from (values
  ('d0000000-0000-0000-0000-000000000001', 'The Tidy Team', 'Sam Newbie', '2026-02-08 10:00')
) as v(id, company, name, created_at)
join public.companies co on co.name = v.company
on conflict (id) do nothing;

insert into public.company_cleaners (cleaner_id, company_id, created_at)
select c.id, co.id, '2024-06-03 12:00'::timestamp at time zone 'America/Edmonton'
from public.cleaners c
join public.companies co on co.name = 'The Tidy Team'
where c.first_name = 'Aimee' and c.last_name = 'Calloway'
on conflict (cleaner_id, company_id) do nothing;

select is(
  (select count(*) from public.clients),
  11::bigint,
  're-seeding clients creates no duplicates'
);

select is(
  (select count(*) from public.company_cleaners),
  13::bigint,
  're-seeding company_cleaners creates no duplicates'
);

select * from finish();
rollback;
