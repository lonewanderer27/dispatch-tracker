-- pgTAP: assign_subcontractor_company and assign_works_for_companies.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-6100-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'as-alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-6100-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'as-carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-6100-0000-0000-00000000000c';

insert into public.companies (id, name) values
  ('c6100000-0000-0000-0000-000000000001', 'AS Parent'),
  ('c6100000-0000-0000-0000-000000000002', 'AS Other Parent'),
  ('c6100000-0000-0000-0000-000000000003', 'AS Child One'),
  ('c6100000-0000-0000-0000-000000000004', 'AS Child Two'),
  ('c6100000-0000-0000-0000-000000000005', 'AS Child Three');

-- 1-2: anon blocked from both RPCs.
set local role anon;
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '42501', null, 'anon cannot execute assign_subcontractor_company'
);
select throws_ok(
  $$select public.assign_works_for_companies('c6100000-0000-0000-0000-000000000003', array['c6100000-0000-0000-0000-000000000001']::uuid[])$$,
  '42501', null, 'anon cannot execute assign_works_for_companies'
);
reset role;

-- 3-4: Alice (User) refused on both RPCs.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-6100-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-6100-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '42501', null, 'a User cannot assign subcontractors'
);
select throws_ok(
  $$select public.assign_works_for_companies('c6100000-0000-0000-0000-000000000003', array['c6100000-0000-0000-0000-000000000001']::uuid[])$$,
  '42501', null, 'a User cannot assign parent companies'
);
reset role;

-- Carol (Admin) from here on.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-6100-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-6100-0000-0000-00000000000c', true);

-- 5-6: link two children.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003', 'c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'an Admin links two subcontractors'
);
select is(
  (select count(*) from public.company_subcontractors where company_id = 'c6100000-0000-0000-0000-000000000001'),
  2::bigint,
  'both are linked to the parent'
);

-- 7-8: the same call again is a no-op.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003', 'c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'calling it again with the same list is not an error'
);
select is(
  (select count(*) from public.company_subcontractors where company_id = 'c6100000-0000-0000-0000-000000000001'),
  2::bigint,
  'and nothing changed'
);

-- 9-11: a company left out of the list is unlinked.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'an Admin replaces the list'
);
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'c6100000-0000-0000-0000-000000000003'),
  0::bigint,
  'the company left out is unlinked'
);
select is(
  (select company_id from public.company_subcontractors where subcontractor_id = 'c6100000-0000-0000-0000-000000000004'),
  'c6100000-0000-0000-0000-000000000001'::uuid,
  'the company kept is still linked'
);

-- 12-13: duplicates ignored; empty list unlinks all.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000004', 'c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'a duplicate id in the list is fine'
);
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', '{}'::uuid[])$$,
  'an empty list unlinks every subcontractor'
);

-- 14-18: validation errors on assign_subcontractor_company.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', null::uuid[])$$,
  '22004', null, 'a NULL list is refused'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array[null]::uuid[])$$,
  '22004', null, 'a NULL inside the list is refused'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-0000000000ff', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '23503', null, 'an unknown parent is refused'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-0000000000ff']::uuid[])$$,
  '23503', null, 'an unknown subcontractor is refused'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000001']::uuid[])$$,
  '23514', null, 'a company cannot be its own subcontractor'
);

-- 19-21: a subcontractor CAN work for multiple parents (both assign_subcontractor_company and assign_works_for_companies).
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000002', array['c6100000-0000-0000-0000-000000000005']::uuid[])$$,
  'a second parent takes AS Child Three'
);
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000005']::uuid[])$$,
  'the first parent can also share AS Child Three as a subcontractor'
);
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'c6100000-0000-0000-0000-000000000005'),
  2::bigint,
  'AS Child Three now works for both parents'
);

-- 22-24: no chaining in either direction.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000002']::uuid[])$$,
  '23514', null, 'a company with subcontractors of its own is refused as a subcontractor'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000005', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '23514', null, 'a subcontractor cannot have subcontractors'
);
select throws_ok(
  $$select public.assign_works_for_companies('c6100000-0000-0000-0000-000000000002', array['c6100000-0000-0000-0000-000000000001']::uuid[])$$,
  '23514', null, 'a company with subcontractors cannot be assigned parents'
);

-- 25-27: assign_works_for_companies replaces parent list and unlinks removed parents.
select lives_ok(
  $$select public.assign_works_for_companies('c6100000-0000-0000-0000-000000000003', array['c6100000-0000-0000-0000-000000000001', 'c6100000-0000-0000-0000-000000000002']::uuid[])$$,
  'assign_works_for_companies links multiple parents at once'
);
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'c6100000-0000-0000-0000-000000000003'),
  2::bigint,
  'both parent links are recorded'
);
select lives_ok(
  $$select public.assign_works_for_companies('c6100000-0000-0000-0000-000000000003', '{}'::uuid[])$$,
  'assign_works_for_companies clears all parents with empty array'
);

-- 28-29: one bad id in the list refuses the whole call without changing anything.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003', 'c6100000-0000-0000-0000-0000000000ff']::uuid[])$$,
  '23503', null, 'a list with an unknown company is refused'
);
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'c6100000-0000-0000-0000-000000000003'),
  0::bigint,
  'and the valid company in it was not linked either'
);
reset role;

select * from finish();
rollback;
