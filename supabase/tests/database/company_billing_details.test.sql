-- pgTAP: company_billing_details (T3C-B63). One row per company, access and constraints.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Alice is a User, Carol an Admin. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-6300-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'bd-alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-6300-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'bd-carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give the test users a role: User for all, then Admin for Carol.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-6300-0000-0000-00000000000c';

-- Fixture company, inserted as the table owner (bypasses RLS). The trigger gives it a billing row.
insert into public.companies (id, name) values ('b9300000-0000-0000-0000-00000000000a', 'BD Co');

-- 1-2: the table, one row per company.
select has_table('public', 'company_billing_details', 'company_billing_details exists');
select col_is_pk('public', 'company_billing_details', 'company_id', 'company_id is the primary key');

-- 3-4: a new company gets one empty row.
select is(
  (select count(*) from public.company_billing_details where company_id = 'b9300000-0000-0000-0000-00000000000a'),
  1::bigint,
  'a new company gets a billing row'
);
select is(
  (select count(*) from public.company_billing_details
    where company_id = 'b9300000-0000-0000-0000-00000000000a'
      and invoice_email is null and gst_percent is null and address_line_1 is null),
  1::bigint,
  'the new billing row is empty'
);

-- 5-6: RLS is on; anon is denied.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.company_billing_details'::regclass),
  'company_billing_details has RLS enabled'
);
set local role anon;
select throws_ok(
  'select count(*) from public.company_billing_details',
  '42501',
  null,
  'anon is denied select on company_billing_details'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-6300-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-6300-0000-0000-00000000000c', true);

-- 7-8: an Admin can set the details.
select lives_ok(
  $$update public.company_billing_details
      set invoice_email = 'accounts@test.local', gst_percent = 10, city = 'Edmonton', country_code = 'CA'
    where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  'an Admin can set the billing details'
);
select is(
  (select gst_percent from public.company_billing_details where company_id = 'b9300000-0000-0000-0000-00000000000a'),
  10.00::numeric(5, 2),
  'the GST rate is stored'
);
reset role;

-- Act as Alice (User).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-6300-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-6300-0000-0000-00000000000a', true);

-- 9: a User can read.
select is(
  (select count(*) from public.company_billing_details where company_id = 'b9300000-0000-0000-0000-00000000000a'),
  1::bigint,
  'a User can read the billing details'
);

-- 10-11: a User cannot change or delete (RLS filters the statement, no error).
select lives_ok(
  $$update public.company_billing_details set gst_percent = 99 where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  'a User update is silently filtered by RLS'
);
select lives_ok(
  $$delete from public.company_billing_details where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  'a User delete is silently filtered by RLS'
);
reset role;

-- 12-13: nothing changed (checked as owner).
select is(
  (select gst_percent from public.company_billing_details where company_id = 'b9300000-0000-0000-0000-00000000000a'),
  10.00::numeric(5, 2),
  'a User cannot change the GST rate'
);
select is(
  (select count(*) from public.company_billing_details where company_id = 'b9300000-0000-0000-0000-00000000000a'),
  1::bigint,
  'a User cannot delete the billing row'
);

-- 14-20: constraints (as owner).
select throws_ok(
  $$update public.company_billing_details set gst_percent = -0.01 where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'gst_percent cannot be below 0'
);
select throws_ok(
  $$update public.company_billing_details set gst_percent = 100.01 where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'gst_percent cannot be above 100'
);
select throws_ok(
  $$update public.company_billing_details set name = '   ' where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'billing name cannot be blank'
);
select lives_ok(
  $$update public.company_billing_details set name = 'BD Co Inc.' where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  'billing name can be set'
);
select throws_ok(
  $$update public.company_billing_details set invoice_email = '   ' where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'invoice_email cannot be blank'
);
select throws_ok(
  $$update public.company_billing_details set address_line_1 = '   ' where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'address_line_1 cannot be blank'
);
select throws_ok(
  $$update public.company_billing_details set country_code = 'ca' where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'country_code must be two uppercase letters'
);
select throws_ok(
  $$update public.companies set contact_no = repeat('1', 51) where id = 'b9300000-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'contact_no cannot be longer than 50 characters'
);
select throws_ok(
  $$update public.companies set email = '   ' where id = 'b9300000-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'email cannot be blank'
);

-- 21: the boundary is allowed.
select lives_ok(
  $$update public.company_billing_details set gst_percent = 100 where company_id = 'b9300000-0000-0000-0000-00000000000a'$$,
  'gst_percent 100 is allowed'
);

-- 22-23: deleting the company deletes its billing row.
select lives_ok(
  $$delete from public.companies where id = 'b9300000-0000-0000-0000-00000000000a'$$,
  'a company without subcontractors can be deleted'
);
select is(
  (select count(*) from public.company_billing_details where company_id = 'b9300000-0000-0000-0000-00000000000a'),
  0::bigint,
  'deleting a company deletes its billing row'
);

select * from finish();
rollback;
