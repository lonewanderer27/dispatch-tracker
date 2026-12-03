-- pgTAP: every seeded client has at least one contact (08_clients.sql and 09_contacts.sql).
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is(
  (select count(*) from public.clients c
     where not exists (select 1 from public.contacts ct where ct.client_id = c.id)),
  0::bigint,
  'every client has at least one contact'
);

select is(
  (select count(*) from public.contacts where id::text like 'e0000000%'),
  17::bigint,
  'the seed has 17 contacts (09_contacts.sql)'
);

-- Re-run one seed insert: it must not create a duplicate.
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('e0000000-0000-0000-0000-000000000101', 'e1000000-0000-0000-0000-000000000001', 'Parker', 'Bexley', '+1 780 555 0101')
on conflict (id) do nothing;

select is(
  (select count(*) from public.contacts where id::text like 'e0000000%'),
  17::bigint,
  'seeding twice creates no duplicate contacts'
);

select * from finish();
rollback;
