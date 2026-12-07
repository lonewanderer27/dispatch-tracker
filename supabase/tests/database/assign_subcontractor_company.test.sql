-- pgTAP: assign_subcontractor_company (T3C-B61). Access, replace semantics, each rejection, and that
-- a refused call changes nothing.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-6100-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'as-alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-6100-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'as-carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Alice becomes a User, Carol an Admin.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-6100-0000-0000-00000000000c';

insert into public.companies (id, name) values
  ('c6100000-0000-0000-0000-000000000001', 'AS Parent'),
  ('c6100000-0000-0000-0000-000000000002', 'AS Other Parent'),
  ('c6100000-0000-0000-0000-000000000003', 'AS Child One'),
  ('c6100000-0000-0000-0000-000000000004', 'AS Child Two'),
  ('c6100000-0000-0000-0000-000000000005', 'AS Child Three');

-- 1: anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '42501', null, 'anon cannot execute assign_subcontractor_company'
);
reset role;

-- 2: Alice (User) is refused.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-6100-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-6100-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '42501', null, 'a User cannot assign subcontractors'
);
reset role;

-- Carol (Admin) from here on.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-6100-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-6100-0000-0000-00000000000c', true);

-- 3-4: link two children.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003', 'c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'an Admin links two subcontractors'
);
select is(
  (select count(*) from public.companies where works_for_company_id = 'c6100000-0000-0000-0000-000000000001'),
  2::bigint,
  'both are linked to the parent'
);

-- 5-6: the same call again is a no-op.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003', 'c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'calling it again with the same list is not an error'
);
select is(
  (select count(*) from public.companies where works_for_company_id = 'c6100000-0000-0000-0000-000000000001'),
  2::bigint,
  'and nothing changed'
);

-- 7-9: a company left out of the list is unlinked.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'an Admin replaces the list'
);
select is(
  (select works_for_company_id from public.companies where name = 'AS Child One'),
  null::uuid,
  'the company left out is unlinked'
);
select is(
  (select works_for_company_id from public.companies where name = 'AS Child Two'),
  'c6100000-0000-0000-0000-000000000001'::uuid,
  'the company kept is still linked'
);

-- 10-11: duplicates in the list are ignored.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000004', 'c6100000-0000-0000-0000-000000000004']::uuid[])$$,
  'a duplicate id in the list is fine'
);
select is(
  (select count(*) from public.companies where works_for_company_id = 'c6100000-0000-0000-0000-000000000001'),
  1::bigint,
  'and it is linked once'
);

-- 12-13: an empty list unlinks all.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', '{}'::uuid[])$$,
  'an empty list is allowed'
);
select is(
  (select count(*) from public.companies where works_for_company_id = 'c6100000-0000-0000-0000-000000000001'),
  0::bigint,
  'and unlinks every subcontractor'
);

-- 14-15: missing values.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', null::uuid[])$$,
  '22004', null, 'a NULL list is refused'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array[null]::uuid[])$$,
  '22004', null, 'a NULL inside the list is refused'
);

-- 16-17: companies that do not exist.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-0000000000ff', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '23503', null, 'an unknown parent is refused'
);
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-0000000000ff']::uuid[])$$,
  '23503', null, 'an unknown subcontractor is refused'
);

-- 18: a company in its own list.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000001']::uuid[])$$,
  '23514', null, 'a company cannot be its own subcontractor'
);

-- 19: AS Other Parent takes AS Child Three. Used by the next four tests.
select lives_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000002', array['c6100000-0000-0000-0000-000000000005']::uuid[])$$,
  'a second parent takes a subcontractor'
);

-- 20: that subcontractor cannot be taken by AS Parent.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000005']::uuid[])$$,
  '23514', null, 'a company that works for another company is refused'
);

-- 21: AS Other Parent has a subcontractor, so it cannot become one.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000002']::uuid[])$$,
  '23514', null, 'a company with subcontractors of its own is refused'
);

-- 22: AS Child Three works for a company, so it cannot have subcontractors.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000005', array['c6100000-0000-0000-0000-000000000003']::uuid[])$$,
  '23514', null, 'a subcontractor cannot have subcontractors'
);

-- 23: the refused calls above changed nothing: only AS Child Three is linked, to AS Other Parent.
select is(
  (select count(*) from public.companies where works_for_company_id is not null and name like 'AS %'),
  1::bigint,
  'the refused calls left no link behind'
);

-- 24-25: one bad id in the list refuses the whole call.
select throws_ok(
  $$select public.assign_subcontractor_company('c6100000-0000-0000-0000-000000000001', array['c6100000-0000-0000-0000-000000000003', 'c6100000-0000-0000-0000-0000000000ff']::uuid[])$$,
  '23503', null, 'a list with an unknown company is refused'
);
select is(
  (select works_for_company_id from public.companies where name = 'AS Child One'),
  null::uuid,
  'and the valid company in it was not linked either'
);
reset role;

select * from finish();
rollback;
