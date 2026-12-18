-- pgTAP: invoice_templates. RLS, access, constraints.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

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
  ('c0000000-0000-0000-0000-000000000003', 'Test Co 3');
insert into public.invoice_templates (company_id, template)
values ('c0000000-0000-0000-0000-000000000001', '<p>Template</p>');
insert into storage.objects (bucket_id, name)
values ('invoice-assets', 'c0000000-0000-0000-0000-000000000001/logo.png');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoice_templates'::regclass),
  'invoice_templates has RLS enabled'
);

set local role anon;
select throws_ok(
  $$select count(*) from public.invoice_templates$$,
  '42501',
  null,
  'anon is denied select on invoice_templates'
);
reset role;

-- Act as Carol (Admin role): can write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000002', '<p>Template</p>')$$,
  'an Admin can insert into invoice_templates'
);
reset role;

-- Act as Alice (User role): can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from public.invoice_templates) >= 1,
  'a User can read invoice_templates'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000003', '<p>Template</p>')$$,
  '42501',
  null,
  'a User cannot insert into invoice_templates'
);

select lives_ok(
  $$update public.invoice_templates set id = id$$,
  'a User update is silently filtered by RLS'
);

select lives_ok(
  $$delete from public.invoice_templates$$,
  'a User delete is silently filtered by RLS'
);
reset role;

select ok(
  (select count(*) from public.invoice_templates) >= 1,
  'rows survive the User update and delete attempts'
);

-- Constraints (as owner).
select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000001', '<p>Template</p>')$$,
  '23505',
  null,
  'a company cannot have two templates with the same version'
);

select is(
  (select draft from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001'),
  true,
  'a new template is a draft by default'
);

select is(
  (select version from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001'),
  1,
  'a new template is version 1 by default'
);

select is(
  (select locked from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001'),
  false,
  'a new template is not locked by default'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template, version) values ('c0000000-0000-0000-0000-000000000001', '<p>Template</p>', 0)$$,
  '23514',
  null,
  'version must be 1 or more'
);

select lives_ok(
  $$insert into public.invoice_templates (company_id, template, version, draft) values ('c0000000-0000-0000-0000-000000000001', '<p>Template v2</p>', 2, false)$$,
  'a company can have a second version of its template'
);

-- Lock rules (as owner: the trigger and the check apply to every role).
select throws_ok(
  $$insert into public.invoice_templates (company_id, template, version, locked) values ('c0000000-0000-0000-0000-000000000001', '<p>Template v3</p>', 3, true)$$,
  '23514',
  null,
  'a new template cannot be locked while it is a draft'
);

select throws_ok(
  $$update public.invoice_templates set locked = true where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 1$$,
  '23514',
  null,
  'a draft template cannot be locked'
);

select lives_ok(
  $$update public.invoice_templates set locked = true where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 2$$,
  'a template that is not a draft can be locked'
);

select throws_ok(
  $$update public.invoice_templates set template = '<p>Changed</p>' where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 2$$,
  '23001',
  null,
  'a locked template cannot be changed'
);

select throws_ok(
  $$update public.invoice_templates set locked = false where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 2$$,
  '23001',
  null,
  'a locked template cannot be unlocked'
);

select throws_ok(
  $$delete from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 2$$,
  '23001',
  null,
  'a locked template cannot be deleted'
);

select is(
  (select max(version) from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001' and not draft),
  2,
  'the current template is the highest non-draft version, locked or not'
);

-- company_billed_to_id constraints and uniqueness (T3C-B85).
select is(
  (select company_billed_to_id from public.invoice_templates where company_id = 'c0000000-0000-0000-0000-000000000001' and version = 1),
  null::uuid,
  'company_billed_to_id is null by default'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, company_billed_to_id, template) values ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '<p>Self</p>')$$,
  '23514',
  null,
  'company_billed_to_id cannot equal company_id'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, company_billed_to_id, template) values ('c0000000-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999999', '<p>Missing</p>')$$,
  '23503',
  null,
  'company_billed_to_id must exist in companies'
);

select lives_ok(
  $$insert into public.invoice_templates (company_id, company_billed_to_id, template, draft) values ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', '<p>Billed Co 2</p>', false)$$,
  'a company can have a billed-to template alongside its general template of the same variant and version'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, company_billed_to_id, template) values ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', '<p>Dup Billed Co 2</p>')$$,
  '23505',
  null,
  'a company cannot have two templates with the same company_billed_to_id, variant and version'
);

select throws_ok(
  $$insert into public.invoices (issued_by_company_id, bill_to_company_id, invoice_template_id, invoice_number)
    select 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', t.id, 'TC-MISMATCH-01'
      from public.invoice_templates t
     where t.company_id = 'c0000000-0000-0000-0000-000000000001'
       and t.company_billed_to_id = 'c0000000-0000-0000-0000-000000000002'$$,
  '23514',
  null,
  'a billed-company template cannot be used for a different billed company'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values (null, 't')$$,
  '23502',
  null,
  'company_id is required'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('99999999-9999-9999-9999-999999999999', '<p>Template</p>')$$,
  '23503',
  null,
  'company_id must exist in companies'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000001', null)$$,
  '23502',
  null,
  'template is required'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000001', '   ')$$,
  '23514',
  null,
  'template cannot be blank'
);

select throws_ok(
  $$insert into public.invoice_templates (company_id, template) values ('c0000000-0000-0000-0000-000000000001', '')$$,
  '23514',
  null,
  'template cannot be empty'
);

-- The Storage bucket that holds the files.
select is(
  (select public from storage.buckets where id = 'invoice-assets'),
  true,
  'the invoice-assets bucket exists and is public'
);

set local role anon;
select is(
  (select count(*) from storage.objects where bucket_id = 'invoice-assets'),
  0::bigint,
  'anon cannot list asset files through the API'
);
reset role;

-- Alice (User role): can read the files, cannot add one.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from storage.objects where bucket_id = 'invoice-assets') >= 1,
  'a User can read asset files'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('invoice-assets', 'c0000000-0000-0000-0000-000000000002/logo.png')$$,
  '42501',
  null,
  'a User cannot add an asset file'
);
reset role;

-- Carol (Admin role): can add one.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('invoice-assets', 'c0000000-0000-0000-0000-000000000003/logo.png')$$,
  'an Admin can add an asset file'
);
reset role;

select * from finish();
rollback;
