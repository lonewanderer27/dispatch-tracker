-- pgTAP: create_and_assign_cleaners. Access, one link per distinct company, and all-or-nothing.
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

-- A sign-up has no role (0040). Give Alice the User role and Carol the Admin role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixture companies, inserted as the table owner (bypasses RLS).
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000002', 'Test Co 2');

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.create_and_assign_cleaners('Anon', 'Caller', null, '{}'::uuid[])$$,
  '42501',
  null,
  'anon cannot execute create_and_assign_cleaners'
);
reset role;

-- Act as Carol (Admin). A duplicate company id must give one link, not two.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.create_and_assign_cleaners('Rhea', 'Stone', 'Q',
      array['c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002']::uuid[],
      40)$$,
  'an Admin can create a cleaner and assign two distinct companies'
);
reset role;

select is(
  (select count(*) from public.company_cleaners cc
     join public.cleaners c on c.id = cc.cleaner_id
    where c.first_name = 'Rhea'),
  2::bigint,
  'the new cleaner has one link per distinct company'
);

-- Act as Alice (User): RLS on cleaners refuses the insert.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.create_and_assign_cleaners('Ann', 'Lee', null, '{}'::uuid[])$$,
  '42501',
  null,
  'a User cannot create a cleaner through the function'
);
reset role;

select is(
  (select count(*) from public.cleaners where first_name = 'Ann'),
  0::bigint,
  'the refused User call saved no cleaner'
);

-- Act as Carol again. A company that does not exist must fail the whole call, so no cleaner is saved.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select throws_ok(
  $$select public.create_and_assign_cleaners('Rollback', 'Test', null,
      array['c0000000-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999999']::uuid[],
      40)$$,
  '23503',
  null,
  'an unknown company id is rejected'
);
reset role;

select is(
  (select count(*) from public.cleaners where first_name = 'Rollback'),
  0::bigint,
  'a failed call saves no cleaner, not even the valid links'
);

-- Calling without p_hours is rejected and rolls back the cleaner insert.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select throws_ok(
  $$select public.create_and_assign_cleaners('NoHours', 'Test', null, '{}'::uuid[])$$,
  '22004',
  null,
  'omitting p_hours is rejected'
);
reset role;

select is(
  (select count(*) from public.cleaners where first_name = 'NoHours'),
  0::bigint,
  'omitting p_hours saves no cleaner'
);

-- Explicit started-working-at timestamp is saved on company_cleaners, and invalid timestamps roll back.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.create_and_assign_cleaners('Dated', 'Cleaner', null,
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      40, null, null,
      '{"c0000000-0000-0000-0000-000000000001": "2025-04-15T19:00:00Z"}'::jsonb)$$,
  'create_and_assign_cleaners accepts p_company_started_at'
);
select throws_ok(
  $$select public.create_and_assign_cleaners('BadDate', 'Cleaner', null,
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      40, null, null,
      '{"c0000000-0000-0000-0000-000000000001": "not-a-date"}'::jsonb)$$,
  '22023',
  null,
  'invalid p_company_started_at timestamp is rejected'
);
reset role;

select is(
  (select cc.created_at from public.company_cleaners cc
     join public.cleaners c on c.id = cc.cleaner_id
    where c.first_name = 'Dated'),
  '2025-04-15T19:00:00Z'::timestamptz,
  'company_cleaners.created_at stores the supplied started-at timestamp'
);

select * from finish();
rollback;
