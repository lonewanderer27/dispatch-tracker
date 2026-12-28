-- pgTAP: cleaners_hours. RLS, permissions, constraints, set_cleaner_hours, and form RPCs.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give Alice User and Carol Admin.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixture company and cleaners, inserted as table owner.
insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'Hours Test Co');
insert into public.cleaners (id, first_name, last_name) values
  ('c2000000-0000-0000-0000-000000000001', 'Hours', 'CleanerOne'),
  ('c2000000-0000-0000-0000-000000000002', 'Hours', 'CleanerTwo');

-- 1: RLS is enabled.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.cleaners_hours'::regclass),
  'cleaners_hours has RLS enabled'
);

-- 2-4: anon is denied table and RPC access.
set local role anon;
select throws_ok(
  $$select count(*) from public.cleaners_hours$$,
  '42501',
  null,
  'anon is denied select on cleaners_hours'
);
select throws_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000001', 40, '2026-01-01', null)$$,
  '42501',
  null,
  'anon cannot call set_cleaner_hours'
);
select throws_ok(
  $$select public.link_cleaner_companies('c2000000-0000-0000-0000-000000000001', array['c0000000-0000-0000-0000-000000000001']::uuid[])$$,
  '42501',
  null,
  'anon cannot call link_cleaner_companies'
);
reset role;

-- 5-6: Admin can write directly and via set_cleaner_hours.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', 40, '[2026-01-01,2026-06-01)')$$,
  'an Admin can insert into cleaners_hours'
);
select lives_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000002', 30, '2026-01-01', null)$$,
  'an Admin can call set_cleaner_hours'
);
reset role;

-- 7-13: User can read, cannot write directly or via RPCs.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from public.cleaners_hours where cleaner_id = 'c2000000-0000-0000-0000-000000000001') = 1,
  'a User can read cleaners_hours'
);
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', 20, '[2026-06-01,)')$$,
  '42501',
  null,
  'a User cannot insert into cleaners_hours'
);
select lives_ok(
  $$update public.cleaners_hours set hours = 99$$,
  'a User update is silently filtered by RLS'
);
select lives_ok(
  $$delete from public.cleaners_hours$$,
  'a User delete is silently filtered by RLS'
);
select throws_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000001', 25, '2026-06-01', null)$$,
  '42501',
  null,
  'a User cannot call set_cleaner_hours'
);
select throws_ok(
  $$select public.link_cleaner_companies('c2000000-0000-0000-0000-000000000001', array['c0000000-0000-0000-0000-000000000001']::uuid[], 25, '2026-06-01', null)$$,
  '42501',
  null,
  'a User cannot call link_cleaner_companies'
);
reset role;

select is(
  (select hours from public.cleaners_hours where cleaner_id = 'c2000000-0000-0000-0000-000000000001'),
  40,
  'CleanerOne hours survive the User update and delete attempts'
);

-- 14-19: Table constraints (as owner).
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values (null, 40, '[2026-06-01,)')$$,
  '23502',
  null,
  'cleaner_id is required'
);
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('99999999-9999-9999-9999-999999999999', 40, '[2026-06-01,)')$$,
  '23503',
  null,
  'cleaner_id must exist in cleaners'
);
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', -1, '[2026-06-01,)')$$,
  '23514',
  null,
  'hours cannot be negative'
);
select lives_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', 0, '[2026-06-01,2026-07-01)')$$,
  'zero hours is allowed and adjacent ranges do not overlap'
);
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', 20, 'empty')$$,
  '23514',
  null,
  'empty effective_period is rejected'
);
select throws_ok(
  $$insert into public.cleaners_hours (cleaner_id, hours, effective_period)
    values ('c2000000-0000-0000-0000-000000000001', 20, '[2026-05-15,2026-06-15)')$$,
  '23P01',
  null,
  'overlapping effective_period for the same cleaner is rejected'
);

-- 20-26: set_cleaner_hours splits/trims overlapping ranges and validates inputs (as Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- CleanerTwo currently has [2026-01-01,) at 30 hrs. Set a temporary bounded override [2026-03-01, 2026-03-15] at 15 hrs.
select lives_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000002', 15, '2026-03-01', '2026-03-15')$$,
  'set_cleaner_hours splits an open-ended period around a bounded override'
);
select set_eq(
  $$select hours || ':' || effective_period::text
      from public.cleaners_hours
     where cleaner_id = 'c2000000-0000-0000-0000-000000000002'$$,
  $$values
    ('30:[2026-01-01,2026-03-01)'),
    ('15:[2026-03-01,2026-03-16)'),
    ('30:[2026-03-16,)')$$,
  'bounded override splits existing row into before, override, and after periods'
);

-- Now set an ongoing change starting 2026-03-10 at 25 hrs; covers part of override and all of after.
select lives_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000002', 25, '2026-03-10', null)$$,
  'set_cleaner_hours trims and replaces multiple overlapping periods'
);
select set_eq(
  $$select hours || ':' || effective_period::text
      from public.cleaners_hours
     where cleaner_id = 'c2000000-0000-0000-0000-000000000002'$$,
  $$values
    ('30:[2026-01-01,2026-03-01)'),
    ('15:[2026-03-01,2026-03-10)'),
    ('25:[2026-03-10,)')$$,
  'ongoing change trims the overlapping override and removes later covered periods'
);

select throws_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000002', -5, '2026-04-01', null)$$,
  '22023',
  null,
  'set_cleaner_hours rejects negative hours'
);
select throws_ok(
  $$select public.set_cleaner_hours('c2000000-0000-0000-0000-000000000002', 20, '2026-04-10', '2026-04-01')$$,
  '22023',
  null,
  'set_cleaner_hours rejects end date before start date'
);
select throws_ok(
  $$select public.set_cleaner_hours('99999999-9999-9999-9999-999999999999', 20, '2026-04-01', null)$$,
  '23503',
  null,
  'set_cleaner_hours rejects an unknown cleaner'
);

-- 27-35: create_and_assign_cleaners, update_cleaner_and_companies, and link_cleaner_companies with hours.
select lives_ok(
  $$select public.create_and_assign_cleaners(
      'Rhea', 'HoursCreate', null,
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      36, '2026-02-01', null)$$,
  'create_and_assign_cleaners creates cleaner, company link, and initial hours'
);
select is(
  (select ch.hours || ':' || ch.effective_period::text
     from public.cleaners_hours ch
     join public.cleaners c on c.id = ch.cleaner_id
    where c.last_name = 'HoursCreate'),
  '36:[2026-02-01,)',
  'created cleaner has the initial capacity hours row'
);
select throws_ok(
  $$select public.create_and_assign_cleaners(
      'Rollback', 'HoursFail', null,
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      -1, '2026-02-01', null)$$,
  '22023',
  null,
  'invalid hours rolls back create_and_assign_cleaners'
);
select is(
  (select count(*) from public.cleaners where last_name = 'HoursFail'),
  0::bigint,
  'failed create_and_assign_cleaners saves no cleaner'
);
select lives_ok(
  $$select public.update_cleaner_and_companies(
      (select id from public.cleaners where last_name = 'HoursCreate'),
      'Rhea', 'HoursCreate', null,
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      28, '2026-05-01', null)$$,
  'update_cleaner_and_companies updates capacity hours in the same call'
);
select set_eq(
  $$select ch.hours || ':' || ch.effective_period::text
      from public.cleaners_hours ch
      join public.cleaners c on c.id = ch.cleaner_id
     where c.last_name = 'HoursCreate'$$,
  $$values ('36:[2026-02-01,2026-05-01)'), ('28:[2026-05-01,)')$$,
  'update_cleaner_and_companies trims the prior period when new hours are given'
);
select lives_ok(
  $$select public.link_cleaner_companies(
      'c2000000-0000-0000-0000-000000000001',
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      38, '2026-08-01', null)$$,
  'link_cleaner_companies links company and sets capacity hours atomically'
);
select is(
  (select count(*) from public.company_cleaners
    where cleaner_id = 'c2000000-0000-0000-0000-000000000001'
      and company_id = 'c0000000-0000-0000-0000-000000000001'),
  1::bigint,
  'link_cleaner_companies created the company link'
);
select throws_ok(
  $$select public.link_cleaner_companies(
      'c2000000-0000-0000-0000-000000000001',
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      null, '2026-08-01', null)$$,
  '22004',
  null,
  'link_cleaner_companies rejects an effective date when hours are omitted'
);
select lives_ok(
  $$select public.link_cleaner_companies(
      'c2000000-0000-0000-0000-000000000002',
      array['c0000000-0000-0000-0000-000000000001']::uuid[],
      null, null, null,
      '{"c0000000-0000-0000-0000-000000000001": "2025-07-01T12:00:00Z"}'::jsonb)$$,
  'link_cleaner_companies accepts p_company_started_at'
);
select is(
  (select created_at from public.company_cleaners
    where cleaner_id = 'c2000000-0000-0000-0000-000000000002'
      and company_id = 'c0000000-0000-0000-0000-000000000001'),
  '2025-07-01T12:00:00Z'::timestamptz,
  'link_cleaner_companies stores the supplied started-at timestamp'
);
reset role;

-- 36: Deleting a cleaner cascades to cleaners_hours.
delete from public.cleaners where id = 'c2000000-0000-0000-0000-000000000002';
select is(
  (select count(*) from public.cleaners_hours where cleaner_id = 'c2000000-0000-0000-0000-000000000002'),
  0::bigint,
  'deleting a cleaner cascades to cleaners_hours'
);

select * from finish();
rollback;
