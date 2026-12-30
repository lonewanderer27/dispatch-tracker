-- pgTAP: get_cleaning_jobs sorted by status (p_sort_by => 'status') in life-cycle order.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;

-- The local seed (12_properties.sql to 18_cleaning_job_items.sql) adds demo rows; remove them inside this transaction (it rolls back) so the exact counts below hold.
alter table public.invoice_cleaning_jobs disable trigger invoice_cleaning_jobs_block_non_draft;
delete from public.invoice_cleaning_jobs where cleaning_job_id::text like 'e3000000%';
alter table public.invoice_cleaning_jobs enable trigger invoice_cleaning_jobs_block_non_draft;
alter table public.cleaning_jobs disable trigger cleaning_jobs_enforce_cancelled_rules;
delete from public.cleaning_jobs where id::text like 'e3000000%';
alter table public.cleaning_jobs enable trigger cleaning_jobs_enforce_cancelled_rules;
delete from public.properties where id::text like 'e2000000%';
select plan(5);

-- Fixed test identity. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). These tests were written for a User, so give the test users that role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;

-- Fixture rows. The statuses are the seeded ones (supabase/seeds/04_cleaning_statuses.sql):
--   Booked      10000000-0000-0000-0000-000000000001   sort_order 1
--   Confirmed   10000000-0000-0000-0000-000000000002   sort_order 2
--   In Progress 10000000-0000-0000-0000-000000000003   sort_order 3
--   Done        10000000-0000-0000-0000-000000000004   sort_order 4
-- plus one status added "by an admin", which keeps the default sort_order 1000:
--   Archived    c7000000-0000-0000-0000-000000000001
-- Jobs, newest first:
--   J1 now()         Booked
--   J2 1 day ago     Booked
--   J3 2 days ago    Confirmed
--   J4 3 days ago    In Progress
--   J5 4 days ago    Done
--   J6 5 days ago    Archived
insert into public.cleaning_statuses (id, name) values ('c7000000-0000-0000-0000-000000000001', 'Archived');
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code)
values ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Testville', 'NSW', '2000', 'AU');
insert into public.cleaning_jobs (id, schedule, client_id, property_id, cleaning_status_id, hours, cleaners_needed, total_rate) values
  ('c3000000-0000-0000-0000-000000000001', now(),                     'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 1, 10),
  ('c3000000-0000-0000-0000-000000000002', now() - interval '1 day',  'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 1, 10),
  ('c3000000-0000-0000-0000-000000000003', now() - interval '2 days', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 1, 1, 10),
  ('c3000000-0000-0000-0000-000000000004', now() - interval '3 days', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 1, 1, 10),
  ('c3000000-0000-0000-0000-000000000005', now() - interval '4 days', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 1, 1, 10),
  ('c3000000-0000-0000-0000-000000000006', now() - interval '5 days', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001', 1, 1, 10);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

-- Only check seeded statuses by their fixed UUIDs (e2e tests may add other statuses with sort_order < 1000).
select results_eq(
  $$select name from public.cleaning_statuses where id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000004') order by sort_order$$,
  $$values ('Booked'::text), ('Confirmed'), ('In Progress'), ('Done')$$,
  'the four seeded statuses are in life-cycle order'
);

select results_eq(
  $$select id from public.get_cleaning_jobs(p_sort_by => 'status', p_sort_dir => 'asc')$$,
  $$values ('c3000000-0000-0000-0000-000000000001'::uuid), ('c3000000-0000-0000-0000-000000000002'::uuid), ('c3000000-0000-0000-0000-000000000003'::uuid), ('c3000000-0000-0000-0000-000000000004'::uuid), ('c3000000-0000-0000-0000-000000000005'::uuid), ('c3000000-0000-0000-0000-000000000006'::uuid)$$,
  'ascending is Booked, Confirmed, In Progress, Done, then a status added later; same status newest first'
);

select results_eq(
  $$select id from public.get_cleaning_jobs(p_sort_by => 'status', p_sort_dir => 'desc')$$,
  $$values ('c3000000-0000-0000-0000-000000000006'::uuid), ('c3000000-0000-0000-0000-000000000005'::uuid), ('c3000000-0000-0000-0000-000000000004'::uuid), ('c3000000-0000-0000-0000-000000000003'::uuid), ('c3000000-0000-0000-0000-000000000001'::uuid), ('c3000000-0000-0000-0000-000000000002'::uuid)$$,
  'descending is the reverse of the life cycle; same status is still newest first'
);

select results_eq(
  $$select id from public.get_cleaning_jobs(p_sort_by => 'status', p_sort_dir => 'asc', p_cleaning_status_ids => array['10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004']::uuid[])$$,
  $$values ('c3000000-0000-0000-0000-000000000001'::uuid), ('c3000000-0000-0000-0000-000000000002'::uuid), ('c3000000-0000-0000-0000-000000000005'::uuid)$$,
  'the status sort combines with the status filter'
);

select results_eq(
  $$select id from public.get_cleaning_jobs(p_sort_by => 'status', p_sort_dir => 'asc', p_page => 2, p_page_size => 2)$$,
  $$values ('c3000000-0000-0000-0000-000000000003'::uuid), ('c3000000-0000-0000-0000-000000000004'::uuid)$$,
  'paging follows the status order'
);
reset role;

select * from finish();
rollback;