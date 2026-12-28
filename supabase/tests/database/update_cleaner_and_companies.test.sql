-- pgTAP: update_cleaner_and_companies. Access, the company links are replaced, and all-or-nothing.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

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

-- Fixtures, inserted as the table owner (bypasses RLS). One cleaner linked to Test Co.
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000002', 'Test Co 2');
insert into public.cleaners (id, first_name, last_name) values
  ('c3000000-0000-0000-0000-000000000001', 'Edit', 'Me'),
  ('c3000000-0000-0000-0000-000000000002', 'Legacy', 'NoHours');
insert into public.company_cleaners (cleaner_id, company_id, created_at) values
  ('c3000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '2025-01-10T12:00:00Z');
insert into public.cleaners_hours (cleaner_id, hours, effective_period) values
  ('c3000000-0000-0000-0000-000000000001', 40, daterange('2026-01-01', null, '[)'));

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000001', 'Anon', 'Caller', null, '{}'::uuid[])$$,
  '42501',
  null,
  'anon cannot execute update_cleaner_and_companies'
);
reset role;

-- Act as Carol (Admin): rename and replace the links with Test Co 2 only.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000001', 'Edited', 'Cleaner', 'M', array['c0000000-0000-0000-0000-000000000002']::uuid[])$$,
  'an Admin can rename a cleaner and change their companies'
);
reset role;

select is(
  (select first_name || ' ' || last_name from public.cleaners where id = 'c3000000-0000-0000-0000-000000000001'),
  'Edited Cleaner',
  'the cleaner name is updated'
);
select is(
  (select array_agg(company_id order by company_id) from public.company_cleaners where cleaner_id = 'c3000000-0000-0000-0000-000000000001'),
  array['c0000000-0000-0000-0000-000000000002']::uuid[],
  'the Test Co link is removed and the Test Co 2 link is added'
);

-- Act as Alice (User): RLS on cleaners hides the row from the update, so the function must raise.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000001', 'Hacked', 'Name', null, '{}'::uuid[])$$,
  '42501',
  null,
  'a User cannot change a cleaner through the function'
);
reset role;

select is(
  (select first_name from public.cleaners where id = 'c3000000-0000-0000-0000-000000000001'),
  'Edited',
  'the refused User call left the name unchanged'
);

-- Act as Carol again. An unknown company id must fail the call and leave the name and links as they were.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select throws_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000001', 'Broken', 'Name', null, array['99999999-9999-9999-9999-999999999999']::uuid[])$$,
  '23503',
  null,
  'an unknown company id is rejected'
);
reset role;

select is(
  (select first_name from public.cleaners where id = 'c3000000-0000-0000-0000-000000000001'),
  'Edited',
  'a failed call leaves the name unchanged'
);
select is(
  (select array_agg(company_id order by company_id) from public.company_cleaners where cleaner_id = 'c3000000-0000-0000-0000-000000000001'),
  array['c0000000-0000-0000-0000-000000000002']::uuid[],
  'a failed call leaves the company links unchanged'
);

-- Updating a cleaner with no cleaners_hours row requires p_hours.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select throws_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000002', 'Legacy', 'Updated', null, '{}'::uuid[])$$,
  '22004',
  null,
  'updating a cleaner without capacity hours requires p_hours'
);
select lives_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000002', 'Legacy', 'Updated', null, '{}'::uuid[], 32)$$,
  'updating a cleaner without capacity hours succeeds once p_hours is provided'
);

-- Updating without p_company_started_at keeps an existing link's created_at; supplying it updates it.
select lives_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000001', 'Edited', 'Cleaner', 'M',
      array['c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002']::uuid[],
      null, null, null,
      '{"c0000000-0000-0000-0000-000000000001": "2024-06-01T12:00:00Z"}'::jsonb)$$,
  'update_cleaner_and_companies adds a link with started-at date and preserves/updates existing ones'
);
reset role;

select is(
  (select created_at from public.company_cleaners
    where cleaner_id = 'c3000000-0000-0000-0000-000000000001'
      and company_id = 'c0000000-0000-0000-0000-000000000001'),
  '2024-06-01T12:00:00Z'::timestamptz,
  'explicit started-at timestamp updates the company_cleaners row'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.update_cleaner_and_companies('c3000000-0000-0000-0000-000000000001', 'Edited', 'Cleaner', 'M',
      array['c0000000-0000-0000-0000-000000000001']::uuid[])$$,
  'updating without p_company_started_at succeeds'
);
reset role;

select is(
  (select created_at from public.company_cleaners
    where cleaner_id = 'c3000000-0000-0000-0000-000000000001'
      and company_id = 'c0000000-0000-0000-0000-000000000001'),
  '2024-06-01T12:00:00Z'::timestamptz,
  'omitting p_company_started_at preserves the existing created_at'
);

select * from finish();
rollback;
