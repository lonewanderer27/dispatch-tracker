-- pgTAP: invoices_updates RLS, triggers across Draft -> Sent -> Partially Paid -> Paid -> Sent (T3C-B120, T3C-F121).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
update public.company_billing_details set gst_percent = 5 where company_id = 'c0000000-0000-0000-0000-000000000001';
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');
insert into public.invoice_templates (id, company_id, template, draft)
values ('c8000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Inv</p>', false);

-- 1-2: RLS enabled, anon blocked.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoices_updates'::regclass),
  'invoices_updates has RLS enabled'
);
set local role anon;
select throws_ok(
  $$select count(*) from public.invoices_updates$$,
  '42501', null, 'anon is denied select on invoices_updates'
);
reset role;

-- 3-10: Carol drives Draft -> Sent -> Partially Paid -> Sent -> Partially Paid -> Paid -> Sent.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select set_config(
  'test.inv',
  public.save_invoice(
    null, null,
    'c0000000-0000-0000-0000-000000000001',
    'c1000000-0000-0000-0000-000000000001',
    null,
    'c8000000-0000-0000-0000-000000000001',
    '2026-12-26', null, null,
    '[{"description": "Clean", "quantity": 1, "unit_price": 100}]'::jsonb
  )::text,
  true
);
select is(
  (select (old_status_id is null, new_status_id, changed_by)::text
     from public.invoices_updates where invoice_id = current_setting('test.inv')::uuid),
  '(t,20000000-0000-0000-0000-000000000001,cccccccc-0000-0000-0000-00000000000c)',
  'creating a draft invoice logs null -> Draft with Carol as changed_by'
);

select public.issue_invoice(current_setting('test.inv')::uuid);
select set_config(
  'test.p1',
  public.record_invoice_payment(
    current_setting('test.inv')::uuid,
    '20000000-0000-0000-0000-000000000002',
    50.00,
    current_date
  )::text,
  true
);
select is(
  (select (old_status_id, new_status_id, changed_by)::text
     from public.invoices_updates
    where invoice_id = current_setting('test.inv')::uuid
      and old_status_id = '20000000-0000-0000-0000-000000000002'
      and new_status_id = '20000000-0000-0000-0000-000000000005'),
  '(20000000-0000-0000-0000-000000000002,20000000-0000-0000-0000-000000000005,cccccccc-0000-0000-0000-00000000000c)',
  'partial payment logs Sent -> Partially Paid'
);

select public.delete_invoice_payment(current_setting('test.p1')::uuid);
select is(
  (select (old_status_id, new_status_id)::text
     from public.invoices_updates
    where invoice_id = current_setting('test.inv')::uuid
      and old_status_id = '20000000-0000-0000-0000-000000000005'
      and new_status_id = '20000000-0000-0000-0000-000000000002'),
  '(20000000-0000-0000-0000-000000000005,20000000-0000-0000-0000-000000000002)',
  'removing all partial payments logs Partially Paid -> Sent'
);

select public.record_invoice_payment(
  current_setting('test.inv')::uuid,
  '20000000-0000-0000-0000-000000000002',
  50.00,
  current_date
);
select public.mark_invoice_paid(
  current_setting('test.inv')::uuid,
  '20000000-0000-0000-0000-000000000005',
  current_date
);
select is(
  (select (old_status_id, new_status_id)::text
     from public.invoices_updates
    where invoice_id = current_setting('test.inv')::uuid
      and old_status_id = '20000000-0000-0000-0000-000000000005'
      and new_status_id = '20000000-0000-0000-0000-000000000003'),
  '(20000000-0000-0000-0000-000000000005,20000000-0000-0000-0000-000000000003)',
  'full settlement logs Partially Paid -> Paid'
);

-- Unmark paid records a single Paid -> Sent transition even when multiple payments are deleted.
select public.unmark_invoice_paid(
  current_setting('test.inv')::uuid,
  '20000000-0000-0000-0000-000000000003'
);
select is(
  (select count(*) from public.invoices_updates where invoice_id = current_setting('test.inv')::uuid),
  7::bigint,
  'unmark_invoice_paid logs a single Paid -> Sent transition without extra Partially Paid noise'
);
select is(
  (select (old_status_id, new_status_id)::text
     from public.invoices_updates
    where invoice_id = current_setting('test.inv')::uuid
      and old_status_id = '20000000-0000-0000-0000-000000000003'
      and new_status_id = '20000000-0000-0000-0000-000000000002'),
  '(20000000-0000-0000-0000-000000000003,20000000-0000-0000-0000-000000000002)',
  'latest row after unmark_invoice_paid is Paid -> Sent'
);

select throws_ok(
  $$insert into public.invoices_updates (invoice_id, new_status_id)
    values (current_setting('test.inv')::uuid, '20000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'Admin cannot insert directly into invoices_updates'
);
select throws_ok(
  $$delete from public.invoices_updates$$,
  '42501', null, 'Admin cannot delete from invoices_updates directly'
);
reset role;

-- 11-12: Alice (User) can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select count(*) from public.invoices_updates where invoice_id = current_setting('test.inv')::uuid),
  7::bigint,
  'User can read invoices_updates'
);
select throws_ok(
  $$insert into public.invoices_updates (invoice_id, new_status_id)
    values (current_setting('test.inv')::uuid, '20000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'User cannot insert into invoices_updates'
);
reset role;

-- 13: check constraint forbids no-op old = new status.
select throws_ok(
  $$insert into public.invoices_updates (invoice_id, old_status_id, new_status_id)
    values (current_setting('test.inv')::uuid, '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'old_status_id and new_status_id must differ'
);

select * from finish();
rollback;
