-- pgTAP: get_cleaning_jobs returns each job's pets (null when none).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

select is(
  (select pets from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  'One friendly dog, keep the side gate shut',
  'a seeded job returns its pets'
);

select is(
  (select pets from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000002'),
  null::text,
  'a seeded job without pets returns null'
);

select * from finish();
rollback;
