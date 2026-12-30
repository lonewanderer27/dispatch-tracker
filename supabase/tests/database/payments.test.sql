-- pgTAP: payments table, RLS, triggers, materialized invoices.paid_amount, payment RPCs,
-- get_invoices paid_amount, and get_cleaning_jobs payment_status columns & sorting (T3C-B116).
-- Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(58);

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

-- Fixture rows as table owner.
insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'Test Co');
update public.company_billing_details set gst_percent = 5, invoice_email = 'billing@test.local'
 where company_id = 'c0000000-0000-0000-0000-000000000001';
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Pay Client');
insert into public.property_types (id, name) values
  ('c5000000-0000-0000-0000-000000000001', 'Test House');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
-- Three jobs for Pay Client: j1 (uninvoiced/voided), j2 (draft), j3 (sent/partial/paid).
insert into public.cleaning_jobs (id, schedule, client_id, property_id, hours, cleaners_needed, total_rate) values
  ('c3000000-0000-0000-0000-000000000001', '2026-12-01 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 100.00),
  ('c3000000-0000-0000-0000-000000000002', '2026-12-02 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 100.00),
  ('c3000000-0000-0000-0000-000000000003', '2026-12-03 09:00:00+00', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 2, 1, 200.00);
insert into public.invoice_templates (id, company_id, template, draft) values
  ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Template</p>', false);

-- 1-3: RLS, permissions, and removed columns on invoices.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.payments'::regclass),
  'payments has RLS enabled'
);
select is(
  (select count(*) from public.app_permissions where resource = 'payments'),
  3::bigint,
  'payments has an app_permissions row for each role'
);
select ok(
  not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'invoices'
       and column_name in ('payment_method', 'payment_reference')
  ),
  'payment_method and payment_reference were moved off public.invoices'
);

-- 4-5: anon blocked.
set local role anon;
select throws_ok(
  $$select count(*) from public.payments$$,
  '42501', null, 'anon is denied select on payments'
);
select throws_ok(
  $$select * from public.get_invoice_payments('00000000-0000-0000-0000-000000000000')$$,
  '42501', null, 'anon is denied get_invoice_payments'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- Create three invoices: inv1 (Draft on j1, later voided), inv2 (Draft on j2), inv3 (Sent on j3, total $210.00).
select set_config(
  'test.inv1',
  public.save_invoice(
    null, null,
    'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null,
    'c8000000-0000-0000-0000-000000000001', '2026-12-01', null, null,
    '[{"description": "Job 1", "quantity": 1, "unit_price": 100}]'::jsonb,
    null, array['c3000000-0000-0000-0000-000000000001']::uuid[]
  )::text,
  true
);
select set_config(
  'test.inv2',
  public.save_invoice(
    null, null,
    'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null,
    'c8000000-0000-0000-0000-000000000001', '2026-12-02', null, null,
    '[{"description": "Job 2", "quantity": 1, "unit_price": 100}]'::jsonb,
    null, array['c3000000-0000-0000-0000-000000000002']::uuid[]
  )::text,
  true
);
select set_config(
  'test.inv3',
  public.save_invoice(
    null, null,
    'c0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null,
    'c8000000-0000-0000-0000-000000000001', '2026-12-03', null, null,
    '[{"description": "Job 3", "quantity": 1, "unit_price": 200}]'::jsonb,
    null, array['c3000000-0000-0000-0000-000000000003']::uuid[]
  )::text,
  true
);
select public.void_invoice(current_setting('test.inv1')::uuid, '20000000-0000-0000-0000-000000000001', 'Cancelled');
select public.issue_invoice(current_setting('test.inv3')::uuid);

-- 5-7: initial get_cleaning_jobs payment statuses (void -> no_invoice, draft -> draft, sent -> awaiting_payment).
select is(
  (select payment_status from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000001'),
  'no_invoice',
  'a job whose only invoice was voided shows no_invoice'
);
select is(
  (select payment_status from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000002'),
  'draft',
  'a job with a draft invoice shows draft'
);
select is(
  (select payment_status from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000003'),
  'awaiting_payment',
  'a job with a sent invoice and 0 payments shows awaiting_payment'
);

-- 8-13: validation errors on record_invoice_payment and triggers.
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv2')::uuid, '20000000-0000-0000-0000-000000000001', 10, current_date)$$,
  '22023', null, 'cannot record payment against a draft invoice'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 0, current_date)$$,
  '22023', null, 'payment amount must be greater than 0'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 10, current_date + 5)$$,
  '22023', null, 'payment paid_on cannot be in the future'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 250, current_date)$$,
  '22023', null, 'payment amount cannot exceed remaining balance'
);
select throws_ok(
  $$insert into public.payments (invoice_id, amount) values (current_setting('test.inv2')::uuid, 10)$$,
  '23001', null, 'direct insert into payments is blocked for draft invoice'
);
select throws_ok(
  $$update public.invoices set paid_amount = 50 where id = current_setting('test.inv3')::uuid$$,
  '23001', null, 'direct edit of invoices.paid_amount is blocked'
);

-- 14-21: partial payment ($84.00 of $210.00 = 40% downpayment) with trimmed note.
select set_config(
  'test.p1',
  public.record_invoice_payment(
    current_setting('test.inv3')::uuid,
    '20000000-0000-0000-0000-000000000002',
    84.00,
    current_date - 2,
    ' Cash ',
    ' DEP-1 ',
    ' Initial deposit '
  )::text,
  true
);
select is(
  (select invoice_status_id from public.invoices where id = current_setting('test.inv3')::uuid),
  '20000000-0000-0000-0000-000000000005'::uuid,
  'partial payment transitions the invoice to Partially Paid status'
);
select is(
  (select paid_amount from public.invoices where id = current_setting('test.inv3')::uuid),
  84.00::numeric,
  'trigger materializes invoices.paid_amount after partial payment'
);
select is(
  (select paid_on from public.invoices where id = current_setting('test.inv3')::uuid),
  null::date,
  'partial payment keeps invoices.paid_on null'
);
select is(
  (select (amount, payment_method, payment_reference, note)::text from public.get_invoice_payments(current_setting('test.inv3')::uuid)),
  '(84.00,Cash,DEP-1,"Initial deposit")',
  'get_invoice_payments returns the recorded partial payment with note'
);
select is(
  (select paid_amount from public.get_invoices('TC-') where id = current_setting('test.inv3')::uuid),
  84.00::numeric,
  'get_invoices returns accumulated paid_amount'
);
select is(
  (select paid_amount from public.get_invoices_for_cleaning_jobs(array['c3000000-0000-0000-0000-000000000003']::uuid[])),
  84.00::numeric,
  'get_invoices_for_cleaning_jobs returns accumulated paid_amount'
);
select is(
  (select (payment_status, payment_percent, payment_paid_amount)::text
     from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000003'),
  '(partial,40,84.00)',
  'get_cleaning_jobs reports partial payment status and rounded percentage'
);
select throws_ok(
  $$select public.void_invoice(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000005', 'Oops')$$,
  '22023', null, 'cannot void a partially paid invoice while payments are recorded'
);

-- 22-26: sorting and filtering by payment_status.
select is(
  (select array_agg(payment_status order by row_num)
     from (
       select payment_status, row_number() over () as row_num
         from public.get_cleaning_jobs(
           p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[],
           p_sort_by => 'payment_status',
           p_sort_dir => 'asc'
         )
     ) s),
  array['no_invoice', 'draft', 'partial']::text[],
  'get_cleaning_jobs sorts ascending by payment_status'
);
select is(
  (select array_agg(payment_status order by row_num)
     from (
       select payment_status, row_number() over () as row_num
         from public.get_cleaning_jobs(
           p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[],
           p_sort_by => 'payment_status',
           p_sort_dir => 'desc'
         )
     ) s),
  array['partial', 'draft', 'no_invoice']::text[],
  'get_cleaning_jobs sorts descending by payment_status'
);
select is(
  (select array_agg(id::text order by id)
     from public.get_cleaning_jobs(
       p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[],
       p_payment_statuses => array['no_invoice', 'partial']::text[]
     )),
  array['c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000003'],
  'get_cleaning_jobs filters by p_payment_statuses including no_invoice and partial'
);
select is(
  (select count(*)
     from public.get_cleaning_jobs(
       p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[],
       p_payment_statuses => array['paid']::text[]
     )),
  0::bigint,
  'get_cleaning_jobs returns 0 rows when no job matches p_payment_statuses'
);
select throws_ok(
  $$select * from public.get_cleaning_jobs(p_payment_statuses => array['bogus']::text[])$$,
  '22023', null, 'get_cleaning_jobs rejects invalid payment status filter values'
);

-- 24-29: mark_invoice_paid settles the remaining $126.00 with note and transitions to Paid.
select lives_ok(
  $$select public.mark_invoice_paid(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000005', current_date, 'Bank transfer', 'BAL-2', ' Final balance ')$$,
  'mark_invoice_paid records the remaining balance'
);
select is(
  (select count(*) from public.get_invoice_payments(current_setting('test.inv3')::uuid)),
  2::bigint,
  'both partial and final payment rows are listed'
);
select is(
  (select paid_amount from public.invoices where id = current_setting('test.inv3')::uuid),
  210.00::numeric,
  'invoices.paid_amount equals invoice total once fully paid'
);
select is(
  (select (i.invoice_status_id, p.payment_method, p.payment_reference, p.note)::text
     from public.invoices i
     join public.payments p on p.invoice_id = i.id
    where i.id = current_setting('test.inv3')::uuid
    order by p.paid_on desc, p.created_at desc
    limit 1),
  '(20000000-0000-0000-0000-000000000003,"Bank transfer",BAL-2,"Final balance")',
  'invoice transitions to Paid and payment row stores method, reference, and note'
);
select is(
  (select (payment_status, payment_percent, payment_paid_amount)::text
     from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000003'),
  '(paid,100,210.00)',
  'get_cleaning_jobs reports paid (100%) when fully paid'
);
select throws_ok(
  $$insert into public.payments (invoice_id, amount) values (current_setting('test.inv3')::uuid, 1)$$,
  '23001', null, 'direct insert into payments is blocked once invoice is Paid'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000003', 10, current_date)$$,
  '22023', null, 'record_invoice_payment refuses when invoice is already Paid'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 10, current_date)$$,
  '40001', null, 'record_invoice_payment refuses stale Sent status when invoice is already Paid'
);
select throws_ok(
  $$select public.mark_invoice_paid(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000003', current_date)$$,
  '22023', null, 'mark_invoice_paid refuses when invoice is already Paid'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv1')::uuid, '20000000-0000-0000-0000-000000000004', 10, current_date)$$,
  '22023', null, 'record_invoice_payment refuses Void invoice'
);
select throws_ok(
  $$delete from public.payments where invoice_id = current_setting('test.inv3')::uuid$$,
  '23001', null, 'direct delete from payments is blocked while invoice is Paid'
);

-- 30-32: delete_invoice_payment on a Paid invoice moves it back to Sent and updates paid_amount.
select lives_ok(
  $$select public.delete_invoice_payment(
      (select id from public.get_invoice_payments(current_setting('test.inv3')::uuid) order by paid_on desc, created_at desc limit 1)
    )$$,
  'delete_invoice_payment removes the settling payment'
);
select is(
  (select (invoice_status_id, paid_on, paid_amount)::text from public.invoices where id = current_setting('test.inv3')::uuid),
  '(20000000-0000-0000-0000-000000000005,,84.00)',
  'deleting the settling payment on a Paid invoice with another partial payment returns it to Partially Paid'
);
select is(
  (select sum(amount) from public.get_invoice_payments(current_setting('test.inv3')::uuid)),
  84.00::numeric,
  'the earlier partial payment remains intact'
);

-- Removing the last partial payment returns Partially Paid -> Sent.
select lives_ok(
  $$select public.delete_invoice_payment(current_setting('test.p1')::uuid)$$,
  'delete_invoice_payment removes the remaining partial payment'
);
select is(
  (select (invoice_status_id, paid_amount)::text from public.invoices where id = current_setting('test.inv3')::uuid),
  '(20000000-0000-0000-0000-000000000002,0.00)',
  'removing all partial payments moves Partially Paid back to Sent'
);
select lives_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 84.00, current_date - 2, 'Cash', 'DEP-1')$$,
  're-record partial payment to move back to Partially Paid'
);

-- 33-34: completing remaining balance from Partially Paid via record_invoice_payment transitions to Paid.
select lives_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000005', 126.00, current_date, 'Card', 'CARD-9')$$,
  'record_invoice_payment completes the invoice when paying the exact remaining balance'
);
select is(
  (select invoice_status_id from public.invoices where id = current_setting('test.inv3')::uuid),
  '20000000-0000-0000-0000-000000000003'::uuid,
  'exact balance via record_invoice_payment marks the invoice Paid'
);
select lives_ok(
  $$select public.unmark_invoice_paid(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000003')$$,
  'reset inv3 to Sent to verify direct-insert auto-Paid trigger'
);
select lives_ok(
  $$insert into public.payments (invoice_id, amount, paid_on) values
      (current_setting('test.inv3')::uuid, 100.00, current_date - 1),
      (current_setting('test.inv3')::uuid, 110.00, current_date)$$,
  'direct inserts completing the total succeed'
);
select is(
  (select (invoice_status_id, paid_on = current_date, paid_amount)::text
     from public.invoices where id = current_setting('test.inv3')::uuid),
  '(20000000-0000-0000-0000-000000000003,t,210.00)',
  'trigger automatically marks invoice Paid when direct payments reach total'
);

-- 35-36: unmark_invoice_paid clears all payments, resets status to Sent, and resets paid_amount to 0.
select lives_ok(
  $$select public.unmark_invoice_paid(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000003')$$,
  'unmark_invoice_paid resets a Paid invoice with multiple payments'
);
select is(
  (select (paid_amount, (select count(*) from public.get_invoice_payments(current_setting('test.inv3')::uuid)))::text
     from public.invoices where id = current_setting('test.inv3')::uuid),
  '(0.00,0)',
  'unmark_invoice_paid removes all payment rows and resets paid_amount to 0'
);

-- 37-39: stale and tiny-payment percentage clamping (1% minimum when 0 < paid < total).
select throws_ok(
  $$select public.delete_invoice_payment('00000000-0000-0000-0000-000000000000')$$,
  '40001', null, 'delete_invoice_payment raises 40001 when payment does not exist'
);
select lives_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 0.10, current_date)$$,
  'small partial payment succeeds'
);
select is(
  (select payment_percent from public.get_cleaning_jobs(p_client_ids => array['c1000000-0000-0000-0000-000000000001']::uuid[])
    where id = 'c3000000-0000-0000-0000-000000000003'),
  1,
  'payment_percent is clamped to at least 1% when paid_amount > 0'
);

-- 40-43: Alice (User role) can read payments via get_invoice_payments, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select is(
  (select count(*) from public.get_invoice_payments(current_setting('test.inv3')::uuid)),
  1::bigint,
  'a User can read payments via get_invoice_payments'
);
select throws_ok(
  $$select public.record_invoice_payment(current_setting('test.inv3')::uuid, '20000000-0000-0000-0000-000000000002', 10, current_date)$$,
  '42501', null, 'a User cannot record an invoice payment'
);
select throws_ok(
  $$select public.delete_invoice_payment((select id from public.payments where invoice_id = current_setting('test.inv3')::uuid limit 1))$$,
  '42501', null, 'a User cannot delete an invoice payment'
);
select throws_ok(
  $$insert into public.payments (invoice_id, amount) values (current_setting('test.inv3')::uuid, 10)$$,
  '42501', null, 'a User cannot insert directly into payments'
);

reset role;
select * from finish();
rollback;
