-- pgTAP: preferred_cleaners. RLS, access, constraints, cascades.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
-- Alice is a User, Carol is an Admin.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). These tests were written for a User, so give the test users that role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;

update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixture rows, inserted as the table owner (bypasses RLS).
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values
  ('c3000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client One'),
  ('c3000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Test Client Two');
insert into public.cleaners (id, first_name, last_name) values
  ('c2000000-0000-0000-0000-000000000001', 'Test', 'Cleaner'),
  ('c2000000-0000-0000-0000-000000000002', 'Second', 'Cleaner');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.preferred_cleaners'::regclass),
  'preferred_cleaners has RLS enabled'
);

select columns_are(
  'public', 'preferred_cleaners',
  array['id', 'client_id', 'cleaner_id', 'created_at'],
  'preferred_cleaners has exactly the story columns'
);

set local role anon;
select throws_ok(
  $$select count(*) from public.preferred_cleaners$$,
  '42501',
  null,
  'anon is denied select on preferred_cleaners'
);
reset role;

-- Act as Carol (Admin role): can write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into public.preferred_cleaners (client_id, cleaner_id) values ('c3000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001')$$,
  'an Admin can insert into preferred_cleaners'
);
reset role;

-- Act as Alice (User role): can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from public.preferred_cleaners) >= 1,
  'a User can read preferred_cleaners'
);

select throws_ok(
  $$insert into public.preferred_cleaners (client_id, cleaner_id) values ('c3000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000002')$$,
  '42501',
  null,
  'a User cannot insert into preferred_cleaners'
);

select lives_ok(
  $$update public.preferred_cleaners set id = id$$,
  'a User update is silently filtered by RLS'
);

select lives_ok(
  $$delete from public.preferred_cleaners$$,
  'a User delete is silently filtered by RLS'
);
reset role;

select ok(
  (select count(*) from public.preferred_cleaners) >= 1,
  'rows survive the User update and delete attempts'
);

-- Constraints (as owner).
select throws_ok(
  $$insert into public.preferred_cleaners (client_id, cleaner_id) values ('c3000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001')$$,
  '23505',
  null,
  'the (client_id, cleaner_id) pair must be unique'
);

select lives_ok(
  $$insert into public.preferred_cleaners (client_id, cleaner_id) values ('c3000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000002')$$,
  'a client can have several preferred cleaners'
);

select lives_ok(
  $$insert into public.preferred_cleaners (client_id, cleaner_id) values ('c3000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000001')$$,
  'a cleaner can be preferred by several clients'
);

select throws_ok(
  $$insert into public.preferred_cleaners (client_id, cleaner_id) values (null, 'c2000000-0000-0000-0000-000000000001')$$,
  '23502',
  null,
  'client_id is required'
);

select throws_ok(
  $$insert into public.preferred_cleaners (client_id, cleaner_id) values ('c3000000-0000-0000-0000-000000000001', null)$$,
  '23502',
  null,
  'cleaner_id is required'
);

select throws_ok(
  $$insert into public.preferred_cleaners (client_id, cleaner_id) values ('99999999-9999-9999-9999-999999999999', 'c2000000-0000-0000-0000-000000000001')$$,
  '23503',
  null,
  'client_id must exist in clients'
);

select throws_ok(
  $$insert into public.preferred_cleaners (client_id, cleaner_id) values ('c3000000-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999999')$$,
  '23503',
  null,
  'cleaner_id must exist in cleaners'
);

-- Cascades (as owner).
select lives_ok(
  $$delete from public.cleaners where id = 'c2000000-0000-0000-0000-000000000002'$$,
  'a cleaner can be deleted'
);

select is(
  (select count(*) from public.preferred_cleaners where cleaner_id = 'c2000000-0000-0000-0000-000000000002'),
  0::bigint,
  'deleting a cleaner deletes its preferred_cleaners rows'
);

select lives_ok(
  $$delete from public.clients where id = 'c3000000-0000-0000-0000-000000000002'$$,
  'a client can be deleted'
);

select is(
  (select count(*) from public.preferred_cleaners where client_id = 'c3000000-0000-0000-0000-000000000002'),
  0::bigint,
  'deleting a client deletes its preferred_cleaners rows'
);

select * from finish();
rollback;
