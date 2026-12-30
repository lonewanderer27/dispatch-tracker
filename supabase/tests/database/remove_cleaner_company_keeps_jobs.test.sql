-- pgTAP: removing a cleaner's company link must not change past cleaning jobs.
-- A job's company comes from its client, and its cleaners come from cleaning_job_assignments, so
-- deleting company_cleaners rows must leave get_cleaning_jobs and get_cleaners_for_cleaning_job_id
-- exactly as they were. This is a regression guard: if a future change makes job history depend on
-- the links, this file fails. The removal is a hard delete on purpose (see the plan's Step 11).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;

-- The local seed (12_properties.sql to 18_cleaning_job_items.sql) adds demo rows; remove them inside this transaction (it rolls back) so the snapshots are small and exact.
alter table public.invoice_cleaning_jobs disable trigger invoice_cleaning_jobs_block_non_draft;
delete from public.invoice_cleaning_jobs where cleaning_job_id::text like 'e3000000%';
alter table public.invoice_cleaning_jobs enable trigger invoice_cleaning_jobs_block_non_draft;
alter table public.cleaning_jobs disable trigger cleaning_jobs_enforce_cancelled_rules;
delete from public.cleaning_jobs where id::text like 'e3000000%';
alter table public.cleaning_jobs enable trigger cleaning_jobs_enforce_cancelled_rules;
delete from public.properties where id::text like 'e2000000%';
select plan(6);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give Carol the Admin role, which may delete company links.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixture rows, inserted as the table owner (bypasses RLS).
--   Zed Adams works for Alpha Co (company_cleaners row).
--   Job J1 (2026-12-01, client Xavier of Alpha Co) is assigned to Zed.
insert into public.companies (id, name, color_motif) values
  ('c0000000-0000-0000-0000-000000000001', 'Alpha Co', 'red');
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Xavier');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaners (id, first_name, last_name) values
  ('c2000000-0000-0000-0000-000000000001', 'Zed', 'Adams');
insert into public.company_cleaners (cleaner_id, company_id) values
  ('c2000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');
insert into public.cleaning_jobs (id, schedule, client_id, property_id, hours, cleaners_needed, total_rate) values
  ('c3000000-0000-0000-0000-000000000001', '2026-12-01 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 50.00);
insert into public.cleaning_job_assignments (cleaner_id, cleaning_job_id) values
  ('c2000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000001');

-- Snapshot the past job and its cleaners before the link is removed (as the owner, so every row is seen).
create temp table snap_jobs as select * from public.get_cleaning_jobs();
create temp table snap_cleaners as select * from public.get_cleaners_for_cleaning_job_id('c3000000-0000-0000-0000-000000000001');

-- Without this, the comparisons below would also pass if both sides were empty.
select isnt_empty($$select * from snap_jobs$$, 'the snapshot holds the past job');

-- Act as Carol (Admin): remove Zed's link to Alpha Co, through the same hard delete the web uses.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$delete from public.company_cleaners where cleaner_id = 'c2000000-0000-0000-0000-000000000001' and company_id = 'c0000000-0000-0000-0000-000000000001'$$,
  'an Admin removes a cleaner''s company link'
);
reset role;

select is(
  (select count(*) from public.company_cleaners where cleaner_id = 'c2000000-0000-0000-0000-000000000001'),
  0::bigint,
  'Zed has no company link left, so the removal really happened'
);

select results_eq(
  $$select * from public.get_cleaning_jobs()$$,
  $$select * from snap_jobs$$,
  'past jobs are unchanged after the link is removed'
);

select results_eq(
  $$select * from public.get_cleaning_jobs(p_company_ids => array['c0000000-0000-0000-0000-000000000001']::uuid[])$$,
  $$select * from snap_jobs$$,
  'the job still belongs to Alpha Co in the company filter'
);

select results_eq(
  $$select * from public.get_cleaners_for_cleaning_job_id('c3000000-0000-0000-0000-000000000001')$$,
  $$select * from snap_cleaners$$,
  'the job still lists Zed as its cleaner'
);

select * from finish();
rollback;
