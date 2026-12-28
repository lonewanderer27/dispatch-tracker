-- pgTAP: get_clients pages, searches and sorts the Clients list in the database.
-- Run with: pnpm test:db   (supabase test db)
-- Names use the token "zqxgc" (Gc Co) or "zqxgd" (Gc Other) so the seeded clients never match.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-0000000000c1', 'Gc Co');
insert into public.clients (id, company_id, name, created_at) values
  ('c2000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-0000000000c1', 'zqxgc Alpha',   '2026-03-01T10:00:00Z'),
  ('c2000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-0000000000c1', 'zqxgc Bravo',   '2026-01-01T10:00:00Z'),
  ('c2000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-0000000000c1', 'zqxgc Charlie', '2026-02-01T10:00:00Z');
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-0000000000c2', 'Gc Other');
insert into public.clients (id, company_id, name) values
  ('c2000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-0000000000c2', 'zqxgd Delta');
insert into public.contacts (client_id, first_name, last_name, contact_no) values
  ('c2000000-0000-0000-0000-000000000003', 'Dana', 'Wrenfield', '0400 000 300');

select is(
  (select count(*) from public.get_clients('zqxgc', 'name', 'asc', 1, 10)),
  3::bigint,
  'a search for the shared token finds all three clients'
);

select is(
  (select name from public.get_clients('zqxgc wrenfield', 'name', 'asc', 1, 10)),
  'zqxgc Charlie',
  'a search finds a client by a contact name, with the client name'
);

select is(
  (select count(*) from public.get_clients('zqxgc alpha bravo', 'name', 'asc', 1, 10)),
  0::bigint,
  'every word must match the same client'
);

select is(
  (select total_count from public.get_clients('zqxgc', 'name', 'asc', 2, 2) limit 1),
  3::bigint,
  'the total counts every match, not only the page'
);

select is(
  (select array_agg(name order by ord) from (
     select name, row_number() over () as ord from public.get_clients('zqxgc', 'name', 'desc', 1, 10)
   ) s),
  array['zqxgc Charlie', 'zqxgc Bravo', 'zqxgc Alpha'],
  'sorting by name descending'
);

select is(
  (select name from public.get_clients('zqxgc', 'name', 'asc', 2, 2)),
  'zqxgc Charlie',
  'page 2 of size 2 holds the last client'
);

select throws_ok(
  $$select * from public.get_clients('zqxgc', 'bogus', 'asc', 1, 10)$$,
  '22023',
  null,
  'an unknown sort column is refused'
);

select is(
  (select count(*) from public.get_clients('zqxgc', 'name', 'asc', 1, 10, array['c0000000-0000-0000-0000-0000000000c1']::uuid[])),
  3::bigint,
  'a company filter keeps only the clients of that company'
);

select is(
  (select name from public.get_clients('zqxgd', 'name', 'asc', 1, 10, array['c0000000-0000-0000-0000-0000000000c2']::uuid[])),
  'zqxgd Delta',
  'a company filter with another company returns its client'
);

select is(
  (select created_at from public.get_clients('zqxgc bravo', 'name', 'asc', 1, 10)),
  '2026-01-01T10:00:00Z'::timestamptz,
  'get_clients returns each client created_at timestamp'
);

select is(
  (select array_agg(name order by ord) from (
     select name, row_number() over () as ord from public.get_clients('zqxgc', 'created_at', 'desc', 1, 10)
   ) s),
  array['zqxgc Alpha', 'zqxgc Charlie', 'zqxgc Bravo'],
  'sorting by created_at descending orders newest clients first'
);

select * from finish();
rollback;
