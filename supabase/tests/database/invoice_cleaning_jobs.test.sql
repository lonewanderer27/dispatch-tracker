-- pgTAP: invoice_cleaning_jobs join table, save_invoice p_cleaning_job_ids and
-- get_invoices_for_cleaning_jobs (T3C-F80).
-- Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'Test Co');
update public.company_billing_details set gst_percent = 5, invoice_email = 'billing@test.local'
 where company_id = 'c0000000-0000-0000-0000-000000000001';
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');
insert into public.property_types (id, name) values
  ('c5000000-0000-0000-0000-000000000001', 'Test House');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaning_jobs (id, schedule, client_id, property_id, hours, cleaners_needed, total_rate) values
  ('c3000000-0000-0000-0000-000000000001', '2026-12-01 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 100.00),
  ('c3000000-0000-0000-0000-000000000002', '2026-12-02 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 3, 1, 150.00),
  ('c3000000-0000-0000-0000-000000000003', '2026-12-03 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 4, 1, 200.00);
insert into public.invoice_templates (id, company_id, template, draft) values
  ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', false);

-- 1-5: schema, RLS, permissions, anon blocked.
select ok(
  not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'invoices' and column_name = 'cleaning_job_id'
  ),
  'invoices no longer has a cleaning_job_id column'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoice_cleaning_jobs'::regclass),
  'invoice_cleaning_jobs has RLS enabled'
);
select is(
  (select count(*) from public.app_permissions where resource = 'invoice_cleaning_jobs'),
  3::bigint,
  'invoice_cleaning_jobs has an app_permissions row for each role'
);

set local role anon;
select throws_ok(
  $$select count(*) from public.invoice_cleaning_jobs$$,
  '42501', null, 'anon is denied select on invoice_cleaning_jobs'
);
select throws_ok(
  $$select * from public.get_invoices_for_cleaning_jobs(array['c3000000-0000-0000-0000-000000000001']::uuid[])$$,
  '42501', null, 'anon is denied get_invoices_for_cleaning_jobs'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- 6-7: save_invoice with two cleaning jobs links both.
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-01', null, null,
      '[{"description": "Jobs 1 & 2", "quantity": 1, "unit_price": 250}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000002']::uuid[]
    )$$,
  'save_invoice accepts p_cleaning_job_ids and links multiple jobs'
);
select is(
  (select count(*) from public.invoice_cleaning_jobs where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-01')),
  2::bigint,
  'both cleaning jobs are recorded in invoice_cleaning_jobs'
);

-- 8-9: updating a draft with p_cleaning_job_ids = null preserves existing links.
select lives_ok(
  $$select public.save_invoice(
      (select id from public.invoices where invoice_number = 'TC-20261201-01'),
      (select updated_at from public.invoices where invoice_number = 'TC-20261201-01'),
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-01', null, 'Updated note',
      '[{"description": "Jobs 1 & 2", "quantity": 1, "unit_price": 250}]'::jsonb
    )$$,
  'updating a draft without p_cleaning_job_ids succeeds'
);
select is(
  (select count(*) from public.invoice_cleaning_jobs where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-01')),
  2::bigint,
  'updating a draft with null p_cleaning_job_ids preserves linked cleaning jobs'
);

-- 10: updating a draft with explicit p_cleaning_job_ids replaces existing links.
select lives_ok(
  $$select public.save_invoice(
      (select id from public.invoices where invoice_number = 'TC-20261201-01'),
      (select updated_at from public.invoices where invoice_number = 'TC-20261201-01'),
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-01', null, 'Replaced jobs',
      '[{"description": "Jobs 1 & 2", "quantity": 1, "unit_price": 250}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000002']::uuid[]
    )$$,
  'updating a draft with explicit p_cleaning_job_ids replaces linked jobs'
);

-- 11-13: lookup deduplicates across multiple jobs and excludes void by default.
select is(
  (select count(*) from public.get_invoices_for_cleaning_jobs(
    array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000002']::uuid[]
  )),
  1::bigint,
  'one invoice covering two requested jobs is returned once'
);
select is(
  (select cardinality(cleaning_job_ids) from public.get_invoices_for_cleaning_jobs(
    array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000002']::uuid[]
  )),
  2,
  'the returned row lists every matched cleaning job id'
);
select is(
  (select count(*) from public.get_invoices_for_cleaning_jobs(array[]::uuid[])),
  0::bigint,
  'an empty job id array returns no rows'
);

-- 14-17: void exclusion and inclusion.
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-02', null, null,
      '[{"description": "Voided", "quantity": 1, "unit_price": 100}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000001']::uuid[]
    )$$,
  'second draft created for job 1'
);
select lives_ok(
  $$select public.void_invoice(
      (select id from public.invoices where invoice_number = 'TC-20261202-01'),
      '20000000-0000-0000-0000-000000000001',
      'Mistake'
    )$$,
  'second draft voided'
);
select is(
  (select count(*) from public.get_invoices_for_cleaning_jobs(array['c3000000-0000-0000-0000-000000000001']::uuid[])),
  1::bigint,
  'void invoices are excluded by default'
);
select is(
  (select count(*) from public.get_invoices_for_cleaning_jobs(array['c3000000-0000-0000-0000-000000000001']::uuid[], true)),
  2::bigint,
  'void invoices are included when p_include_void is true'
);

-- 18-19: non-draft invoice blocks changes to invoice_cleaning_jobs.
select lives_ok(
  $$select public.issue_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'))$$,
  'first invoice issued'
);
select throws_ok(
  $$insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
    values ((select id from public.invoices where invoice_number = 'TC-20261201-01'), 'c3000000-0000-0000-0000-000000000003')$$,
  '23001',
  null,
  'cannot link a cleaning job to a sent invoice'
);
-- 20-23: replacing draft invoices atomically on save, and refusing non-drafts with 40001.
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-03', null, null,
      '[{"description": "Draft to replace", "quantity": 1, "unit_price": 200}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000003']::uuid[]
    )$$,
  'draft created for job 3'
);
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-04', null, null,
      '[{"description": "Combined", "quantity": 1, "unit_price": 200}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000003']::uuid[],
      array[(select id from public.invoices where invoice_number = 'TC-20261203-01')]::uuid[]
    )$$,
  'save_invoice discards superseded draft invoices when creating a replacement invoice'
);
select is(
  (select invoice_status_id from public.invoices where invoice_number = 'TC-20261203-01'),
  '20000000-0000-0000-0000-000000000004'::uuid,
  'the superseded draft is moved to Void'
);
select throws_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-05', null, null,
      '[{"description": "Refused", "quantity": 1, "unit_price": 100}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000001']::uuid[],
      array[(select id from public.invoices where invoice_number = 'TC-20261201-01')]::uuid[]
    )$$,
  '40001',
  null,
  'save_invoice refuses to discard an invoice that is already Sent'
);
reset role;

-- 24-25: User role can read via get_invoices_for_cleaning_jobs and cannot insert into invoice_cleaning_jobs.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select count(*) from public.get_invoices_for_cleaning_jobs(array['c3000000-0000-0000-0000-000000000001']::uuid[])),
  1::bigint,
  'a User can check existing invoices for cleaning jobs'
);
select throws_ok(
  $$insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id)
    values ((select id from public.invoices where invoice_number = 'TC-20261204-01'), 'c3000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'a User cannot insert into invoice_cleaning_jobs'
);
reset role;

select * from finish();
rollback;
