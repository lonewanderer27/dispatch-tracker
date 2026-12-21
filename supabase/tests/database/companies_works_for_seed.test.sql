-- pgTAP: the seeded companies, default flag, and who works for whom. Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(*)
     from public.company_subcontractors cs
     join public.companies p on p.id = cs.company_id
     join public.companies s on s.id = cs.subcontractor_id
    where s.name = 'The Tidy Team'
      and p.name in ('Maids in Pink', 'Diamond MIP')),
  2::bigint,
  'The Tidy Team works for Maids in Pink and Diamond MIP'
);

select is(
  (select count(*)
     from public.company_subcontractors cs
     join public.companies p on p.id = cs.company_id
    where p.name = 'The Tidy Team'),
  0::bigint,
  'The Tidy Team has no subcontractors'
);

select is(
  (select count(*)
     from public.company_subcontractors cs
     join public.companies s on s.id = cs.subcontractor_id
    where s.name in ('Maids in Pink', 'Diamond MIP')),
  0::bigint,
  'Maids in Pink and Diamond MIP do not work for any company'
);

select is(
  (select count(*) from public.company_subcontractors),
  2::bigint,
  'those two links are the only subcontractor relationships in the seed'
);

select is(
  (select "default" from public.companies where name = 'The Tidy Team'),
  true,
  'The Tidy Team is marked default = true'
);

select is(
  (select count(*) from public.companies where "default" = false and name in ('Maids in Pink', 'Diamond MIP')),
  2::bigint,
  'Maids in Pink and Diamond MIP are marked default = false'
);

select * from finish();
rollback;
