-- pgTAP: companies.works_for_company_id (T3C-B59). Constraints, restricted delete and who may write it.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Alice is a normal user. Carol is promoted to admin below. The file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-5900-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'wf-alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-5900-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'wf-carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give the test users a role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-5900-0000-0000-00000000000c';

-- Two companies (inserted as the table owner, bypassing RLS).
insert into public.companies (id, name) values
  ('b9000000-0000-0000-0000-00000000000a', 'WF Parent Co'),
  ('b9000000-0000-0000-0000-00000000000b', 'WF Sub Co');

-- 1-2: the column exists and is nullable.
select has_column('public', 'companies', 'works_for_company_id', 'companies has works_for_company_id');
select col_is_null('public', 'companies', 'works_for_company_id', 'works_for_company_id is nullable');

-- 3: a new company is not a subcontractor.
select is(
  (select works_for_company_id from public.companies where name = 'WF Sub Co'),
  null::uuid,
  'works_for_company_id is NULL by default'
);

-- 4: a company cannot work for itself.
select throws_ok(
  $$update public.companies set works_for_company_id = id where name = 'WF Sub Co'$$,
  '23514',
  null,
  'a company cannot work for itself'
);

-- 5: the parent must exist.
select throws_ok(
  $$update public.companies set works_for_company_id = '00000000-0000-0000-0000-00000000dead' where name = 'WF Sub Co'$$,
  '23503',
  null,
  'works_for_company_id must point at a company'
);

-- 6: a subcontractor can be linked to its parent (as owner).
select lives_ok(
  $$update public.companies set works_for_company_id = 'b9000000-0000-0000-0000-00000000000a' where name = 'WF Sub Co'$$,
  'a company can work for another company'
);

-- 7: a company with subcontractors cannot be deleted.
select throws_ok(
  $$delete from public.companies where name = 'WF Parent Co'$$,
  '23503',
  null,
  'a company with subcontractors cannot be deleted'
);

-- Act as Alice (normal user).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-5900-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-5900-0000-0000-00000000000a', true);

-- 8: a normal user can read the link.
select is(
  (select works_for_company_id from public.companies where name = 'WF Sub Co'),
  'b9000000-0000-0000-0000-00000000000a'::uuid,
  'a normal user can read works_for_company_id'
);

-- 9: a normal user cannot change it (RLS filters the update, no error).
select lives_ok(
  $$update public.companies set works_for_company_id = null where name = 'WF Sub Co'$$,
  'a normal user update is silently filtered by RLS'
);
reset role;

-- 10: the link is untouched (checked as owner).
select is(
  (select works_for_company_id from public.companies where name = 'WF Sub Co'),
  'b9000000-0000-0000-0000-00000000000a'::uuid,
  'the link is unchanged after the normal user attempt'
);

-- Act as Carol (admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-5900-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-5900-0000-0000-00000000000c', true);

-- 11-12: an admin can clear the link, then delete the former parent.
select lives_ok(
  $$update public.companies set works_for_company_id = null where name = 'WF Sub Co'$$,
  'an admin can clear works_for_company_id'
);
select lives_ok(
  $$delete from public.companies where name = 'WF Parent Co'$$,
  'an admin can delete a company once it has no subcontractors'
);
reset role;

select * from finish();
rollback;
