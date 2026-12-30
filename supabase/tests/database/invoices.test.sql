-- pgTAP: invoices, invoice_lines, the invoice functions and template variants (T3C-B73).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(101);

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
insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'Test Co'),
  ('c0000000-0000-0000-0000-000000000002', 'Test Co 2'),
  ('c0000000-0000-0000-0000-000000000003', 'The Test Team');
-- Company 01 has a GST rate; company 02 has none (inserting a company creates its empty billing row, 0068).
update public.company_billing_details set gst_percent = 5, invoice_email = 'billing@test.local'
 where company_id = 'c0000000-0000-0000-0000-000000000001';
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client'),
  ('c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Other Client');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code)
values ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Testville', 'NSW', '2000', 'AU');
insert into public.cleaning_jobs (id, schedule, client_id, property_id, hours, cleaners_needed, total_rate)
values ('c3000000-0000-0000-0000-000000000001', '2026-12-01 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 50.00);
-- Templates: 01 is the one the tests use (approved, company 01); 02 belongs to company 02; 03 is a draft;
-- 04 is a second style (variant) of company 01.
insert into public.invoice_templates (id, company_id, template, draft) values
  ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', false),
  ('c8000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', '<p>Template</p>', false);
insert into public.invoice_templates (id, company_id, template, version)
values ('c8000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', 2);
insert into public.invoice_templates (id, company_id, template, draft, variant)
values ('c8000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001', '<p>Modern</p>', false, 'modern');

-- Template variants.
select is(
  (select variant from public.invoice_templates where id = 'c8000000-0000-0000-0000-000000000001'),
  'classic',
  'a template with no variant is classic'
);
select lives_ok(
  $$insert into public.invoice_templates (company_id, template, draft, variant, version) values ('c0000000-0000-0000-0000-000000000001', '<p>Modern 2</p>', true, 'modern', 2)$$,
  'a second version of a variant can be added'
);
select throws_ok(
  $$insert into public.invoice_templates (company_id, template, draft, variant, version) values ('c0000000-0000-0000-0000-000000000001', '<p>Dup</p>', true, 'modern', 2)$$,
  '23505',
  null,
  'a company cannot have the same variant and version twice'
);
select throws_ok(
  $$insert into public.invoice_templates (company_id, template, draft, variant) values ('c0000000-0000-0000-0000-000000000001', '<p>Blank</p>', true, '  ')$$,
  '23514',
  null,
  'a variant cannot be blank'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoices'::regclass),
  'invoices has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoice_lines'::regclass),
  'invoice_lines has RLS enabled'
);

select is(
  public.invoice_number_prefix('c0000000-0000-0000-0000-000000000001'),
  'TC',
  'the number prefix is the initials of the company name'
);
select is(
  public.invoice_number_prefix('c0000000-0000-0000-0000-000000000003'),
  'TT',
  'a leading The is left out of the prefix'
);
select is(
  public.invoice_number_prefix('99999999-9999-9999-9999-999999999999'),
  'INV',
  'an unknown company gets the INV prefix'
);

set local role anon;
select throws_ok(
  $$select count(*) from public.invoices$$,
  '42501',
  null,
  'anon is denied select on invoices'
);
select throws_ok(
  $$select count(*) from public.invoice_lines$$,
  '42501',
  null,
  'anon is denied select on invoice_lines'
);
reset role;

-- Act as Carol (Admin role): can write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select throws_ok(
  $$select public.price_invoice_lines('[]'::jsonb, 'c0000000-0000-0000-0000-000000000001')$$,
  '22023',
  null,
  'pricing needs at least one line'
);
select throws_ok(
  $$select public.price_invoice_lines('[{"description": "Clean", "quantity": 0, "unit_price": 10}]'::jsonb, 'c0000000-0000-0000-0000-000000000001')$$,
  '22023',
  null,
  'a line quantity must be above 0'
);
select throws_ok(
  $$select public.price_invoice_lines('[{"description": " ", "quantity": 1, "unit_price": 10}]'::jsonb, 'c0000000-0000-0000-0000-000000000001')$$,
  '22023',
  null,
  'a line needs a description'
);
select throws_ok(
  $$select public.price_invoice_lines('[{"description": "Clean", "quantity": 1, "unit_price": 10}]'::jsonb, 'c0000000-0000-0000-0000-000000000002')$$,
  '22023',
  null,
  'pricing needs the issuing company to have a GST rate'
);
select is(
  public.price_invoice_lines('[{"description": "Clean", "quantity": 2, "unit_price": 100}, {"description": "Extra", "quantity": 1, "unit_price": 50.5}]'::jsonb, 'c0000000-0000-0000-0000-000000000001') - 'lines',
  '{"gst_percent": 5.00, "subtotal": 250.50, "gst_amount": 12.53, "tip": 0.00, "total": 263.03, "total_hours": 0, "show_qty": true, "show_hours": false}'::jsonb,
  'pricing returns the subtotal, GST, tip, total, and show flags rounded to cents'
);
select is(
  public.price_invoice_lines('[{"service_date": "2026-12-01", "customer_name": "Alex", "service_address": "1 Main St", "hours": 2.5, "unit_price": 30}]'::jsonb, 'c0000000-0000-0000-0000-000000000001', 15.00, false, true) - 'lines',
  '{"gst_percent": 5.00, "subtotal": 75.00, "gst_amount": 3.75, "tip": 15.00, "total": 93.75, "total_hours": 2.50, "show_qty": false, "show_hours": true}'::jsonb,
  'pricing adds non-taxable tip after GST and sums hours in Hours-only mode'
);
select is(
  public.price_invoice_lines('[{"description": "Clean", "quantity": 2, "hours": 4.5, "unit_price": 100}]'::jsonb, 'c0000000-0000-0000-0000-000000000001', 0, true, true) - 'lines',
  '{"gst_percent": 5.00, "subtotal": 200.00, "gst_amount": 10.00, "tip": 0.00, "total": 210.00, "total_hours": 4.50, "show_qty": true, "show_hours": true}'::jsonb,
  'pricing uses quantity for subtotal and sums hours when both Qty and Hours are enabled'
);
select throws_ok(
  $$select public.price_invoice_lines('[{"description": "Clean", "quantity": 1, "unit_price": 10}]'::jsonb, 'c0000000-0000-0000-0000-000000000001', 0, false, false)$$,
  '22023',
  null,
  'pricing requires at least one of Qty or Hours'
);
select throws_ok(
  $$select public.price_invoice_lines('[{"description": "Clean", "quantity": 1, "unit_price": 10}]'::jsonb, 'c0000000-0000-0000-0000-000000000001', 0, false, true)$$,
  '22023',
  null,
  'pricing requires positive hours when Hours is enabled'
);
select throws_ok(
  $$select public.price_invoice_lines('[{"description": "Clean", "quantity": 1, "unit_price": 10}]'::jsonb, 'c0000000-0000-0000-0000-000000000001', -1)$$,
  '22023',
  null,
  'pricing rejects a negative tip'
);

-- save_invoice creates a draft invoice with its lines, number and totals.
select lives_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001', '2026-12-01', '2026-12-15', ' First note ',
      '[{"description": "Clean", "quantity": 2, "unit_price": 100}, {"description": "Extra", "quantity": 1, "unit_price": 50.5}]'::jsonb, ' First terms ')$$,
  'an Admin can create an invoice with save_invoice'
);
select is(
  (select terms_and_conditions from public.invoices where invoice_number = 'TC-20261201-01'),
  'First terms',
  'save_invoice stores the trimmed terms and conditions'
);
select is(
  (select invoice_number from public.invoices where notes = 'First note'),
  'TC-20261201-01',
  'the first invoice of a company and day is number 01'
);
select is(
  (select invoice_status_id from public.invoices where invoice_number = 'TC-20261201-01'),
  '20000000-0000-0000-0000-000000000001'::uuid,
  'a saved invoice is a draft'
);
select is(
  (select (subtotal, gst_percent, gst_amount, tip, total, total_hours, show_qty, show_hours)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(250.50,5.00,12.53,0.00,263.03,0.00,t,f)',
  'the invoice stores the computed totals, tip, total_hours and column flags'
);
select is(
  (select count(*) from public.invoice_lines where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-01')),
  2::bigint,
  'the invoice has its two lines'
);
select lives_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
      '[{"service_date": "2026-11-30", "customer_name": "Alex Client", "service_address": "10 Main St", "hours": 4.5, "unit_price": 30}]'::jsonb,
      null, null, null, 25.00, false, true)$$,
  'an invoice can bill a company with line details, hours-only mode, and an optional tip'
);
select is(
  (select invoice_number from public.invoices where bill_to_company_id = 'c0000000-0000-0000-0000-000000000002'),
  'TC-20261201-02',
  'the second invoice of the day is number 02'
);
select is(
  (select (subtotal, gst_amount, tip, total, total_hours, show_qty, show_hours)::text from public.invoices where invoice_number = 'TC-20261201-02'),
  '(135.00,6.75,25.00,166.75,4.50,f,t)',
  'save_invoice stores tip, total with tip, total_hours and column flags'
);
select is(
  (select (description, service_date, customer_name, service_address, quantity, hours)::text
     from public.invoice_lines
    where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-02')),
  '(,2026-11-30,"Alex Client","10 Main St",,4.50)',
  'save_invoice stores per-line service_date, customer_name, service_address and separate hours'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
      '[{"description": "Both", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'an invoice cannot bill a client and a company'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', null, null, 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
      '[{"description": "None", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'an invoice must bill a client or a company'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
      '[{"description": "Self", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'a company cannot bill itself'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000002', '2026-12-01', null, null,
      '[{"description": "Wrong template", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'the template must belong to the issuing company'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000003', '2026-12-01', null, null,
      '[{"description": "Draft template", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'a draft template cannot be used for an invoice'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001', '2026-12-10', '2026-12-01', null,
      '[{"description": "Due early", "quantity": 1, "unit_price": 10}]'::jsonb)$$,
  '23514',
  null,
  'the due date cannot be before the invoice date'
);

-- Updating a draft: compare-and-set on updated_at, lines replaced.
select throws_ok(
  $$select public.save_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), '2000-01-01 00:00:00+00', 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, 'Stale', '[{"description": "Only", "quantity": 1, "unit_price": 1}]'::jsonb)$$,
  '40001',
  null,
  'a stale save is refused'
);
select lives_ok(
  $$select public.save_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), (select updated_at from public.invoices where invoice_number = 'TC-20261201-01'), 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000004', '2026-12-01', null, 'Edited', '[{"description": "Only", "quantity": 3, "unit_price": 20}]'::jsonb)$$,
  'a draft can be saved again with the updated_at it was loaded with'
);
select is(
  (select (notes, total, invoice_number)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(Edited,63.00,TC-20261201-01)',
  'the edit changed the notes and total and kept the number'
);
select is(
  (select count(*) from public.invoice_lines where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-01')),
  1::bigint,
  'the edit replaced the lines'
);
select is(
  (select invoice_template_id from public.invoices where invoice_number = 'TC-20261201-01'),
  'c8000000-0000-0000-0000-000000000004'::uuid,
  'the edit changed the template (style)'
);

-- get_invoices.
select is(
  (select count(*) from public.get_invoices('TC-')),
  2::bigint,
  'the list returns both invoices'
);
select is(
  (select total_count from public.get_invoices('TC-', null, false, 'number', 'asc', 1, 1)),
  2::bigint,
  'the list reports the total count with a page of one'
);
select is(
  (select invoice_number from public.get_invoices('other', null, false, 'date', 'desc', 1, 10)),
  null,
  'a search with no match returns nothing'
);
select is(
  (select bill_to_name || '/' || bill_to_kind from public.get_invoices('TC-20261201-02', null, false, 'date', 'desc', 1, 10)),
  'Test Co 2/company',
  'a search by number finds a company-billed invoice'
);
select is(
  (select bill_to_name || '/' || bill_to_kind from public.get_invoices('test client', null, false, 'date', 'desc', 1, 10)),
  'Test Client/client',
  'a search by bill-to name finds a client-billed invoice'
);
select throws_ok(
  $$select * from public.get_invoices(null, null, false, 'bogus', 'asc', 1, 10)$$,
  '22023',
  null,
  'an invalid sort column is refused'
);

-- issue_invoice: Draft to Sent, locks the template.
select lives_ok(
  $$select public.issue_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'))$$,
  'an Admin can issue a draft invoice'
);
select is(
  (select invoice_status_id from public.invoices where invoice_number = 'TC-20261201-01'),
  '20000000-0000-0000-0000-000000000002'::uuid,
  'the issued invoice is Sent'
);
select is(
  (select locked from public.invoice_templates where id = 'c8000000-0000-0000-0000-000000000004'),
  true,
  'issuing locked the template'
);
select throws_ok(
  $$select public.issue_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'))$$,
  '40001',
  null,
  'a sent invoice cannot be issued again'
);
select throws_ok(
  $$select public.save_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), (select updated_at from public.invoices where invoice_number = 'TC-20261201-01'), 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000004', '2026-12-01', null, 'Late edit', '[{"description": "Late", "quantity": 1, "unit_price": 1}]'::jsonb)$$,
  '40001',
  null,
  'a sent invoice cannot be saved'
);
select throws_ok(
  $$update public.invoices set notes = 'Direct edit' where invoice_number = 'TC-20261201-01'$$,
  '23001',
  null,
  'a sent invoice cannot be edited directly'
);
select throws_ok(
  $$insert into public.invoice_lines (invoice_id, position, description, quantity, unit_price) values ((select id from public.invoices where invoice_number = 'TC-20261201-01'), 5, 'Late line', 1, 1)$$,
  '23001',
  null,
  'a line cannot be added to a sent invoice'
);
select throws_ok(
  $$delete from public.invoice_lines where invoice_id = (select id from public.invoices where invoice_number = 'TC-20261201-01')$$,
  '23001',
  null,
  'a line cannot be deleted from a sent invoice'
);

-- mark_invoice_paid and unmark_invoice_paid.
select throws_ok(
  $$select public.mark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-02'), '20000000-0000-0000-0000-000000000001', current_date)$$,
  '22023',
  null,
  'only a sent invoice can be marked paid'
);
select throws_ok(
  $$select public.mark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002', current_date + 5)$$,
  '22023',
  null,
  'the paid date cannot be in the future'
);
select throws_ok(
  $$select public.mark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002', null)$$,
  '22023',
  null,
  'the paid date is required'
);
select lives_ok(
  $$select public.mark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002', current_date, ' Bank transfer ', 'REF-1')$$,
  'an Admin can mark a sent invoice paid'
);
select is(
  (select (i.invoice_status_id, i.paid_on = current_date, p.payment_method, p.payment_reference)::text
     from public.invoices i
     join public.payments p on p.invoice_id = i.id
    where i.invoice_number = 'TC-20261201-01'),
  '(20000000-0000-0000-0000-000000000003,t,"Bank transfer",REF-1)',
  'marking paid sets the status, paid_on, and payment row details'
);
select throws_ok(
  $$select public.mark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002', current_date)$$,
  '40001',
  null,
  'a stale mark paid is refused'
);
select throws_ok(
  $$select public.void_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000003', 'Oops')$$,
  '22023',
  null,
  'a paid invoice cannot be voided'
);
select throws_ok(
  $$select public.unmark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-02'), '20000000-0000-0000-0000-000000000002')$$,
  '22023',
  null,
  'only a paid invoice can be unmarked'
);
select lives_ok(
  $$select public.unmark_invoice_paid((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000003')$$,
  'an Admin can unmark a paid invoice'
);
select is(
  (select (invoice_status_id, paid_on, paid_amount)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(20000000-0000-0000-0000-000000000002,,0.00)',
  'unmarking sets Sent and clears paid_on and paid_amount'
);

-- void_invoice.
select lives_ok(
  $$select public.void_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002', ' Wrong client ')$$,
  'an Admin can void a sent invoice'
);
select is(
  (select (invoice_status_id, void_reason)::text from public.invoices where invoice_number = 'TC-20261201-01'),
  '(20000000-0000-0000-0000-000000000004,"Wrong client")',
  'voiding sets the status and the reason'
);
select throws_ok(
  $$select public.void_invoice((select id from public.invoices where invoice_number = 'TC-20261201-01'), '20000000-0000-0000-0000-000000000002')$$,
  '40001',
  null,
  'a void invoice cannot be voided again'
);
select lives_ok(
  $$select public.void_invoice((select id from public.invoices where invoice_number = 'TC-20261201-02'), '20000000-0000-0000-0000-000000000001')$$,
  'an Admin can void a draft invoice'
);
select throws_ok(
  $$select public.void_invoice((select id from public.invoices where invoice_number = 'TC-20261201-02'), '20000000-0000-0000-0000-000000000004')$$,
  '22023',
  null,
  'a void invoice cannot be voided with Void as the expected status'
);

-- The list hides void invoices unless asked.
select is(
  (select count(*) from public.get_invoices('TC-')),
  0::bigint,
  'void invoices are not in the list by default'
);
select is(
  (select count(*) from public.get_invoices('TC-', null, true)),
  2::bigint,
  'include void brings them back'
);
select is(
  (select count(*) from public.get_invoices('TC-', array['20000000-0000-0000-0000-000000000004']::uuid[])),
  2::bigint,
  'filtering by the Void status shows them'
);

-- Nobody deletes an invoice.
select throws_ok(
  $$delete from public.invoices where invoice_number = 'TC-20261201-02'$$,
  '42501',
  null,
  'an Admin cannot delete an invoice'
);
reset role;
select throws_ok(
  $$delete from public.invoices where invoice_number = 'TC-20261201-02'$$,
  '23001',
  null,
  'not even the table owner can delete an invoice'
);

-- Void is final.
select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000002', paid_on = null where invoice_number = 'TC-20261201-01'$$,
  '23514',
  null,
  'a void invoice cannot move to another status'
);

-- Constraints as owner.
select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000003' where invoice_number = 'TC-20261201-01'$$,
  '23514',
  null,
  'a void invoice cannot be marked paid (status move)'
);
select ok(
  not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'invoices' and column_name = 'data'
  ),
  'invoices no longer has the unused data column'
);
select lives_ok(
  $$insert into public.invoices (id, issued_by_company_id, client_id, invoice_template_id, invoice_number)
    values ('c9000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'TC-MANUAL-01')$$,
  'a draft invoice can be inserted directly'
);
select throws_ok(
  $$insert into public.invoice_lines (invoice_id, position, quantity, unit_price) values ('c9000000-0000-0000-0000-000000000001', 2, 1, 10)$$,
  '23514',
  null,
  'an invoice line without description or service details is rejected'
);
select throws_ok(
  $$insert into public.invoice_lines (invoice_id, position, description, quantity, hours, unit_price) values ('c9000000-0000-0000-0000-000000000001', 3, 'No qty or hrs', null, null, 10)$$,
  '23514',
  null,
  'an invoice line with neither quantity nor hours is rejected'
);
select throws_ok(
  $$insert into public.invoices (issued_by_company_id, client_id, invoice_template_id, invoice_number, show_qty, show_hours) values ('c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'TC-MANUAL-NO-COLS', false, false)$$,
  '23514',
  null,
  'an invoice with both show_qty and show_hours false is rejected'
);
select throws_ok(
  $$insert into public.invoice_templates (company_id, template, variant, version, default_show_qty, default_show_hours) values ('c0000000-0000-0000-0000-000000000001', '<p>X</p>', 'classic', 99, false, false)$$,
  '23514',
  null,
  'a template with both default_show_qty and default_show_hours false is rejected'
);
select throws_ok(
  $$insert into public.invoices (issued_by_company_id, client_id, invoice_template_id, invoice_number) values ('c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', 'TC-MANUAL-01')$$,
  '23505',
  null,
  'an invoice number is unique'
);
select throws_ok(
  $$update public.invoices set invoice_status_id = '20000000-0000-0000-0000-000000000003' where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23514',
  null,
  'a draft cannot skip to Paid'
);
select throws_ok(
  $$update public.invoices set paid_on = current_date where id = 'c9000000-0000-0000-0000-000000000001'$$,
  '23514',
  null,
  'paid_on requires Paid status'
);
select throws_ok(
  $$insert into public.invoices (client_id, issued_by_company_id, invoice_status_id, invoice_template_id, invoice_number) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000001', 'TC-MANUAL-03')$$,
  '23514',
  null,
  'a new invoice must be a draft'
);

-- Act as Alice (User role): can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from public.invoices) >= 1,
  'a User can read invoices'
);
select ok(
  (select count(*) from public.invoice_lines) >= 1,
  'a User can read invoice lines'
);
select ok(
  (select count(*) from public.get_invoices(null, null, true)) >= 1,
  'a User can use the invoice list'
);
select throws_ok(
  $$select public.save_invoice(null, null, 'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null, '[{"description": "X", "quantity": 1, "unit_price": 1}]'::jsonb)$$,
  '42501',
  null,
  'a User cannot save an invoice'
);
select throws_ok(
  $$select public.issue_invoice('c9000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'a User cannot issue an invoice'
);
select throws_ok(
  $$select public.void_invoice('c9000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'a User cannot void an invoice'
);
select throws_ok(
  $$select public.mark_invoice_paid('c9000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', current_date)$$,
  '42501',
  null,
  'a User cannot mark an invoice paid'
);
select throws_ok(
  $$select public.unmark_invoice_paid('c9000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003')$$,
  '42501',
  null,
  'a User cannot unmark an invoice paid'
);
select throws_ok(
  $$insert into public.invoice_lines (invoice_id, position, description, quantity, unit_price) values ('c9000000-0000-0000-0000-000000000001', 1, 'X', 1, 1)$$,
  '42501',
  null,
  'a User cannot insert an invoice line'
);
select lives_ok(
  $$update public.invoices set notes = 'User edit'$$,
  'a User update is silently filtered by RLS'
);
reset role;

select is(
  (select count(*) from public.invoices where notes = 'User edit'),
  0::bigint,
  'the User update changed nothing'
);

-- Permissions: nobody may delete invoices; lines follow the usual matrix.
select is(
  (select count(*) from public.app_permissions where resource = 'invoices' and "delete"),
  0::bigint,
  'no role may delete invoices'
);
select is(
  (select count(*) from public.app_permissions where resource = 'invoice_lines'),
  3::bigint,
  'invoice_lines has a permission row for each role'
);

select * from finish();
rollback;
