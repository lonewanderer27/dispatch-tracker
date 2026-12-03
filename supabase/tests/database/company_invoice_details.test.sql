-- pgTAP: companies.invoice_email and companies.gst_percent. Access and constraints.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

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

-- Fixture row, inserted as the table owner (bypasses RLS).
insert into public.companies (name) values ('Plain Co');

select has_column('public', 'companies', 'invoice_email', 'companies has invoice_email');
select has_column('public', 'companies', 'gst_percent', 'companies has gst_percent');

select lives_ok(
  $$insert into public.companies (name) values ('No Details Co')$$,
  'a company needs no invoice details'
);

-- Act as Carol (Admin role): can set them.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$update public.companies set invoice_email = 'accounts@test.local', gst_percent = 10 where name = 'Plain Co'$$,
  'an Admin can set the invoice email and GST rate'
);
select is(
  (select gst_percent from public.companies where name = 'Plain Co'),
  10.00::numeric(5, 2),
  'the GST rate is stored'
);
reset role;

-- Act as Alice (User role): cannot change them.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select lives_ok(
  $$update public.companies set gst_percent = 99 where name = 'Plain Co'$$,
  'a User update is silently filtered by RLS'
);
reset role;

select is(
  (select gst_percent from public.companies where name = 'Plain Co'),
  10.00::numeric(5, 2),
  'a User cannot change the GST rate'
);

-- Constraints (as owner).
select lives_ok(
  $$update public.companies set gst_percent = 0 where name = 'Plain Co'$$,
  'gst_percent 0 is allowed'
);

select lives_ok(
  $$update public.companies set gst_percent = 100 where name = 'Plain Co'$$,
  'gst_percent 100 is allowed'
);

select throws_ok(
  $$update public.companies set gst_percent = -0.01 where name = 'Plain Co'$$,
  '23514',
  null,
  'gst_percent cannot be below 0'
);

select throws_ok(
  $$update public.companies set gst_percent = 100.01 where name = 'Plain Co'$$,
  '23514',
  null,
  'gst_percent cannot be above 100'
);

select throws_ok(
  $$update public.companies set invoice_email = '   ' where name = 'Plain Co'$$,
  '23514',
  null,
  'invoice_email cannot be blank'
);

select * from finish();
rollback;
