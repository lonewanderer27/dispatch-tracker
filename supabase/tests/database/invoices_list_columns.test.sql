-- pgTAP: the Invoices list additions to get_invoices: issuer and bill-to colours, linked jobs, the
-- issuer filter and sort, and search by a linked job's client (T3C-F81).
-- Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- Alice is a User, Carol an Admin.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixtures, inserted as the table owner. Both companies can issue (GST rate and a template each).
insert into public.companies (id, name, color_motif) values
  ('c0000000-0000-0000-0000-000000000001', 'Test Co', 'red'),
  ('c0000000-0000-0000-0000-000000000002', 'Test Co 2', 'cyan');
update public.company_billing_details set gst_percent = 5, invoice_email = 'billing@test.local'
 where company_id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002');
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Ellen Park');
insert into public.property_types (id, name) values
  ('c5000000-0000-0000-0000-000000000001', 'Test House');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
-- Job 01 is the later one, so the list must order the jobs by schedule, not by id.
insert into public.cleaning_jobs (id, schedule, client_id, property_id, hours, cleaners_needed, total_rate) values
  ('c3000000-0000-0000-0000-000000000001', '2026-12-02 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 100.00),
  ('c3000000-0000-0000-0000-000000000002', '2026-12-01 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 3, 1, 150.00);
insert into public.invoice_templates (id, company_id, template, draft) values
  ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', false),
  ('c8000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', '<p>Template</p>', false);

-- 1: anon cannot call the list.
set local role anon;
select throws_ok(
  $$select * from public.get_invoices()$$,
  '42501', null, 'anon is denied get_invoices'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- 2-4: TC-20261201-01 bills Ellen Park for both jobs; TC-20261201-02 bills Test Co 2 for job 02;
-- Test Co 2 issues a third invoice to Test Co with no job.
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      'c1000000-0000-0000-0000-000000000001',
      null,
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-01', null, null,
      '[{"description": "Two cleans", "quantity": 1, "unit_price": 250}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000002']::uuid[]
    )$$,
  'an Admin saves a client-billed invoice with two cleaning jobs'
);
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000001',
      null,
      'c0000000-0000-0000-0000-000000000002',
      'c8000000-0000-0000-0000-000000000001',
      '2026-12-01', null, null,
      '[{"description": "Subcontract", "quantity": 1, "unit_price": 10}]'::jsonb,
      null,
      array['c3000000-0000-0000-0000-000000000002']::uuid[]
    )$$,
  'an Admin saves a company-billed invoice with one cleaning job'
);
select lives_ok(
  $$select public.save_invoice(
      null, null,
      'c0000000-0000-0000-0000-000000000002',
      null,
      'c0000000-0000-0000-0000-000000000001',
      'c8000000-0000-0000-0000-000000000002',
      '2026-12-01', null, null,
      '[{"description": "Back-charge", "quantity": 1, "unit_price": 20}]'::jsonb
    )$$,
  'an Admin saves an invoice issued by the second company with no cleaning job'
);

-- 5-7: issuer and bill-to colours.
select is(
  (select issued_by_name || '/' || issued_by_color from public.get_invoices('TC-20261201-01')),
  'Test Co/red',
  'the list returns the issuer name and colour'
);
select is(
  (select bill_to_color from public.get_invoices('TC-20261201-01')),
  null,
  'a client-billed invoice has no bill-to colour'
);
select is(
  (select bill_to_name || '/' || bill_to_color from public.get_invoices('TC-20261201-02')),
  'Test Co 2/cyan',
  'a company-billed invoice returns the billed company colour'
);

-- 8-12: linked jobs, oldest first.
select is(
  (select jsonb_array_length(linked_jobs) from public.get_invoices('TC-20261201-01')),
  2,
  'the list returns both linked cleaning jobs'
);
select is(
  (select linked_jobs -> 0 ->> 'id' from public.get_invoices('TC-20261201-01')),
  'c3000000-0000-0000-0000-000000000002',
  'the linked jobs are ordered by schedule, oldest first'
);
select is(
  (select linked_jobs -> 0 ->> 'client_name' from public.get_invoices('TC-20261201-01')),
  'Ellen Park',
  'each linked job carries its client name'
);
select is(
  (select (linked_jobs -> 0 ->> 'schedule')::timestamptz from public.get_invoices('TC-20261201-01')),
  '2026-12-01 09:00:00+00'::timestamptz,
  'each linked job carries its schedule'
);
select is(
  (select linked_jobs from public.get_invoices(null, null, false, 'date', 'desc', 1, 10,
     array['c0000000-0000-0000-0000-000000000002']::uuid[])),
  '[]'::jsonb,
  'an invoice with no cleaning job returns an empty array'
);

-- 13-14: the issuer filter.
select is(
  (select count(*) from public.get_invoices(null, null, false, 'date', 'desc', 1, 10,
     array['c0000000-0000-0000-0000-000000000002']::uuid[])),
  1::bigint,
  'the issuer filter keeps only the invoices of that company'
);
select is(
  (select count(*) from public.get_invoices(null, null, false, 'date', 'desc', 1, 10,
     array['c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002']::uuid[])),
  3::bigint,
  'the issuer filter takes several companies'
);

-- 15-16: the issuer sort.
select is(
  (select issued_by_name from public.get_invoices(null, null, false, 'issuer', 'asc', 1, 1,
     array['c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002']::uuid[])),
  'Test Co',
  'sorting by issuer ascending puts Test Co first'
);
select is(
  (select issued_by_name from public.get_invoices(null, null, false, 'issuer', 'desc', 1, 1,
     array['c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002']::uuid[])),
  'Test Co 2',
  'sorting by issuer descending puts Test Co 2 first'
);

-- 17: search finds -02 by its job's client (its bill-to is Test Co 2, not Ellen Park).
select is(
  (select array_agg(invoice_number order by invoice_number)
     from public.get_invoices('ellen', null, false, 'number', 'asc', 1, 10,
       array['c0000000-0000-0000-0000-000000000001']::uuid[])),
  array['TC-20261201-01', 'TC-20261201-02'],
  'the search matches the bill-to name or a linked job client'
);
-- 18-20: the bill-to filter (client, company, or both).
select is(
  (select array_agg(invoice_number order by invoice_number)
     from public.get_invoices(null, null, false, 'number', 'asc', 1, 10, null,
       array['c1000000-0000-0000-0000-000000000001']::uuid[])),
  array['TC-20261201-01'],
  'the bill-to filter keeps only invoices billed to that client'
);
select is(
  (select array_agg(invoice_number order by invoice_number)
     from public.get_invoices(null, null, false, 'number', 'asc', 1, 10, null,
       array['c0000000-0000-0000-0000-000000000002']::uuid[])),
  array['TC-20261201-02'],
  'the bill-to filter keeps only invoices billed to that company'
);
select is(
  (select count(*)
     from public.get_invoices(null, null, false, 'number', 'asc', 1, 10, null,
       array['c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002']::uuid[])),
  2::bigint,
  'the bill-to filter takes both clients and companies'
);
reset role;

-- 21: a User sees the linked jobs too.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select jsonb_array_length(linked_jobs) from public.get_invoices('TC-20261201-01')),
  2,
  'a User sees the linked cleaning jobs'
);
reset role;

select * from finish();
rollback;
