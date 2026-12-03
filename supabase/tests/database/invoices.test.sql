-- pgTAP: invoices. RLS, access, constraints.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give the test users a role: User for all, then Admin for Carol.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;

update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixture rows, inserted as the table owner (bypasses RLS).
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code)
values ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Testville', 'NSW', '2000', 'AU');
insert into public.cleaning_jobs (id, schedule, client_id, property_id, est_hours, cleaners_needed, rate)
values ('c3000000-0000-0000-0000-000000000001', '2026-12-01 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 50.00);
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000002', 'Test Co 2');
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Other Client');
-- Templates: 01 is the one the tests use (approved, company 01); 02 belongs to another company; 03 is a draft.
insert into public.invoice_templates (id, company_id, template, draft) values
  ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', false),
  ('c8000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', '<p>Template</p>', false);
insert into public.invoice_templates (id, company_id, template, version)
values ('c8000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', 2);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoices'::regclass),
  'invoices has RLS enabled'
);

set local role anon;
select throws_ok(
  $$select count(*) from public.invoices$$,
  '42501',
  null,
  'anon is denied select on invoices'
);
reset role;

-- Act as Carol (Admin role): can write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  'an Admin can insert into invoices'
);
reset role;

-- Act as Alice (User role): can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from public.invoices) >= 1,
  'a User can read invoices'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'a User cannot insert into invoices'
);

select lives_ok(
  $$update public.invoices set id = id$$,
  'a User update is silently filtered by RLS'
);

select lives_ok(
  $$delete from public.invoices$$,
  'a User delete is silently filtered by RLS'
);
reset role;

select ok(
  (select count(*) from public.invoices) >= 1,
  'rows survive the User update and delete attempts'
);

-- Constraints (as owner).
select is(
  (select invoice_status_id from public.invoices where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001' limit 1),
  '20000000-0000-0000-0000-000000000001'::uuid,
  'new invoices default to the Draft status'
);

select lives_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id, description) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'With a description')$$,
  'description is optional and a job can have more than one invoice'
);

select is(
  (select data from public.invoices where description is null limit 1),
  '{}'::jsonb,
  'data defaults to an empty object'
);

select lives_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id, data) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', '{"client_full_name": "Ellen Park", "subtotal": "$479.00"}')$$,
  'data stores the answers as a JSON object'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id, data) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', '["not", "an", "object"]')$$,
  '23514',
  null,
  'data must be a JSON object'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id, data) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', null)$$,
  '23502',
  null,
  'data is required'
);

-- Sent, paid and void invoices are frozen except for the status (as owner: the trigger applies to every role).
select lives_ok(
  $$insert into public.invoices (id, cleaning_job_id, client_id, invoice_template_id, description) values ('c9000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'Freeze test')$$,
  'a draft invoice can be inserted'
);

select lives_ok(
  $$update public.invoices set description = 'Edited while draft' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  'a draft invoice can be edited'
);

select lives_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000002' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  'a draft invoice can be marked Sent'
);

select throws_ok(
  $$update public.invoices set description = 'Edited after sending' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23001',
  null,
  'a sent invoice cannot have its description changed'
);

select throws_ok(
  $$update public.invoices set data = '{"subtotal": "$1.00"}' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23001',
  null,
  'a sent invoice cannot have its data changed'
);

select lives_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000003' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  'a sent invoice can be marked Paid (status only)'
);

select throws_ok(
  $$update public.invoices set invoice_template_id = 'c8000000-0000-0000-0000-000000000001', description = 'Edited after payment' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23001',
  null,
  'a paid invoice cannot be edited'
);

select lives_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000004' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  'a paid invoice can be voided (status only)'
);

select throws_ok(
  $$update public.invoices set description = 'Edited after voiding' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23001',
  null,
  'a void invoice cannot be edited'
);

select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000001' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23514',
  null,
  'a void invoice cannot be moved to another status'
);

-- Deleting: sent and paid invoices stay; draft and void invoices can go.
select lives_ok(
  $$delete from public.invoices where id = 'c9000000-0000-0000-0000-000000000001'$$,
  'a void invoice can be deleted'
);

select lives_ok(
  $$insert into public.invoices (id, cleaning_job_id, client_id, invoice_template_id) values ('c9000000-0000-0000-0000-000000000002', 'c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  'a draft invoice can be inserted to be sent'
);

select lives_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000002' where id = 'c9000000-0000-0000-0000-000000000002'$$,
  'that draft invoice can be marked Sent'
);

select throws_ok(
  $$delete from public.invoices where id = 'c9000000-0000-0000-0000-000000000002'$$,
  '23001',
  null,
  'a sent invoice cannot be deleted'
);

select lives_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000003' where id = 'c9000000-0000-0000-0000-000000000002'$$,
  'a sent invoice can be marked Paid'
);

select throws_ok(
  $$delete from public.invoices where id = 'c9000000-0000-0000-0000-000000000002'$$,
  '23001',
  null,
  'a paid invoice cannot be deleted'
);

select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000001' where id = 'c9000000-0000-0000-0000-000000000002'$$,
  '23514',
  null,
  'a paid invoice cannot go back to Draft'
);

select lives_ok(
  $$insert into public.invoices (id, cleaning_job_id, client_id, invoice_template_id) values ('c9000000-0000-0000-0000-000000000003', 'c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  'a draft invoice can be inserted for the delete test'
);

select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000003' where id = 'c9000000-0000-0000-0000-000000000003'$$,
  '23514',
  null,
  'a draft invoice cannot skip to Paid'
);

select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000004' where id = 'c9000000-0000-0000-0000-000000000003'$$,
  '23514',
  null,
  'a draft invoice cannot be voided'
);

select lives_ok(
  $$delete from public.invoices where id = 'c9000000-0000-0000-0000-000000000003'$$,
  'a draft invoice can be deleted'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values (null, 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  '23502',
  null,
  'cleaning_job_id is required'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001')$$,
  '23502',
  null,
  'client_id is required'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null)$$,
  '23502',
  null,
  'invoice_template_id is required'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_status_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001')$$,
  '23502',
  null,
  'invoice_status_id cannot be null'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('99999999-9999-9999-9999-999999999999', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  '23503',
  null,
  'cleaning_job_id must exist in cleaning_jobs'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999999', 'c8000000-0000-0000-0000-000000000001')$$,
  '23514',
  null,
  'client_id must exist in clients (the job-client check fires first)'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_status_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001')$$,
  '23514',
  null,
  'a new invoice must be a draft'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999999')$$,
  '23503',
  null,
  'invoice_template_id must exist in invoice_templates'
);

-- Links between the invoice, the job, the client and the template (as owner: the trigger applies to every role).
select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001')$$,
  '23514',
  null,
  'an invoice client must be the client of its cleaning job'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000002')$$,
  '23514',
  null,
  'an invoice template must belong to the company of the client'
);

select throws_ok(
  $$insert into public.invoices (cleaning_job_id, client_id, invoice_template_id) values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000003')$$,
  '23514',
  null,
  'an invoice cannot be created with a draft template'
);

select throws_ok(
  $$update public.invoices set invoice_template_id = 'c8000000-0000-0000-0000-000000000003' where description is null$$,
  '23514',
  null,
  'an invoice cannot be moved to a draft template'
);

select * from finish();
rollback;
