-- pgTAP: the seeded companies and who they work for (T3C-B59). Runs after db:reset.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is(
  (select works_for_company_id from public.companies where name = 'The Tidy Team'),
  null::uuid,
  'The Tidy Team does not work for anyone'
);

select is(
  (select count(*) from public.companies c join public.companies p on p.id = c.works_for_company_id
    where p.name = 'The Tidy Team' and c.name in ('Total Home Care', 'Maids in Pink', 'Diamond MIP')),
  3::bigint,
  'Total Home Care, Maids in Pink and Diamond MIP work for The Tidy Team'
);

select is(
  (select count(*) from public.companies where works_for_company_id is not null),
  3::bigint,
  'those three are the only subcontractors in the seed'
);

select * from finish();
rollback;
