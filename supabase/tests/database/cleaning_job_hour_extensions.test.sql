-- pgTAP: cleaning_jobs.hours lock rules, cleaning_jobs_hour_durations, extend_cleaning_job_hours,
-- get_cleaning_jobs hours columns/sort, and capacity/dashboard utilization with extended hours.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('dddddddd-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sam@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000003' where id = 'dddddddd-0000-0000-0000-00000000000d';

-- Isolated future week 2098-05-04 (Mon) .. 2098-05-10 (Sun).
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000088', 'Hours Ext Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000088', 'c0000000-0000-0000-0000-000000000088', 'Hours Ext Client');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000088', 'd1000000-0000-0000-0000-000000000088', 'Kim', 'Ext', '780-555-0188');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000088', 'Ext Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000088', 'd1000000-0000-0000-0000-000000000088', 'c5000000-0000-0000-0000-000000000088', '88 Ext Rd', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaning_types (id, name) values ('c7000000-0000-0000-0000-000000000088', 'Ext Clean Type');
insert into public.cleaners (id, first_name, last_name) values ('e1000000-0000-0000-0000-000000000088', 'Mia', 'Ext');
insert into public.cleaners_hours (cleaner_id, hours, effective_period) values
  ('e1000000-0000-0000-0000-000000000088', 20, daterange('2098-05-01', null, '[)'));

insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, cleaning_status_id, hours, cleaners_needed, total_rate) values
  ('f0000000-0000-0000-0000-000000000081', '2098-05-06 15:00:00+00', 'd1000000-0000-0000-0000-000000000088', 'c6000000-0000-0000-0000-000000000088', 'd2000000-0000-0000-0000-000000000088', '10000000-0000-0000-0000-000000000001', 4, 1, 140),
  ('f0000000-0000-0000-0000-000000000082', '2098-05-07 15:00:00+00', 'd1000000-0000-0000-0000-000000000088', 'c6000000-0000-0000-0000-000000000088', 'd2000000-0000-0000-0000-000000000088', '10000000-0000-0000-0000-000000000002', 4, 1, 140),
  ('f0000000-0000-0000-0000-000000000083', '2098-05-08 15:00:00+00', 'd1000000-0000-0000-0000-000000000088', 'c6000000-0000-0000-0000-000000000088', 'd2000000-0000-0000-0000-000000000088', '10000000-0000-0000-0000-000000000003', 4, 1, 140),
  ('f0000000-0000-0000-0000-000000000084', '2098-05-09 15:00:00+00', 'd1000000-0000-0000-0000-000000000088', 'c6000000-0000-0000-0000-000000000088', 'd2000000-0000-0000-0000-000000000088', '10000000-0000-0000-0000-000000000004', 4, 1, 140);

insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id) values
  ('f0000000-0000-0000-0000-000000000083', 'e1000000-0000-0000-0000-000000000088');
insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id) values
  ('f0000000-0000-0000-0000-000000000081', 'c7000000-0000-0000-0000-000000000088'),
  ('f0000000-0000-0000-0000-000000000082', 'c7000000-0000-0000-0000-000000000088'),
  ('f0000000-0000-0000-0000-000000000083', 'c7000000-0000-0000-0000-000000000088'),
  ('f0000000-0000-0000-0000-000000000084', 'c7000000-0000-0000-0000-000000000088');

-- 1-2: RLS enabled; anon denied.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.cleaning_jobs_hour_durations'::regclass),
  'cleaning_jobs_hour_durations has RLS enabled'
);
set local role anon;
select throws_ok(
  $$select count(*) from public.cleaning_jobs_hour_durations$$,
  '42501', null, 'anon is denied select on cleaning_jobs_hour_durations'
);
reset role;

-- 3-4: Alice (User) cannot call extend_cleaning_job_hours or insert directly.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 1, 'Extra work')$$,
  '42501', null, 'User cannot extend cleaning job hours'
);
select throws_ok(
  $$insert into public.cleaning_jobs_hour_durations (cleaning_job_id, new_hours, reason)
    values ('f0000000-0000-0000-0000-000000000083', 5, 'Bypass')$$,
  '42501', null, 'User cannot insert into cleaning_jobs_hour_durations'
);
reset role;

-- 5-10: Carol (Admin) can edit hours on Booked/Confirmed, cannot edit hours on In Progress/Done.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select lives_ok(
  $$update public.cleaning_jobs set hours = 5 where id = 'f0000000-0000-0000-0000-000000000081'$$,
  'Booked job hours can be modified'
);
select lives_ok(
  $$update public.cleaning_jobs set hours = 6 where id = 'f0000000-0000-0000-0000-000000000082'$$,
  'Confirmed job hours can be modified'
);
select throws_ok(
  $$update public.cleaning_jobs set hours = 6 where id = 'f0000000-0000-0000-0000-000000000083'$$,
  '23001', null, 'direct update of hours on In Progress job is refused by trigger'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000083', jsonb_build_object(
      'schedule', '2098-05-08T15:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000003',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000088'),
      'hours', 6, 'total_rate', 140,
      'contact_id', 'd2000000-0000-0000-0000-000000000088',
      'property_id', 'c6000000-0000-0000-0000-000000000088'))$$,
  '22023', 'Hours can only be modified while the cleaning job is Booked or Confirmed',
  'update_cleaning_job refuses changing hours on In Progress job'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000084', jsonb_build_object(
      'schedule', '2098-05-09T15:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000004',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000088'),
      'hours', 6, 'total_rate', 140,
      'contact_id', 'd2000000-0000-0000-0000-000000000088',
      'property_id', 'c6000000-0000-0000-0000-000000000088'))$$,
  '22023', 'Hours can only be modified while the cleaning job is Booked or Confirmed',
  'update_cleaning_job refuses changing hours on Done job'
);
select lives_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000083', jsonb_build_object(
      'schedule', '2098-05-08T15:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000003',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000088'),
      'cleaner_ids', jsonb_build_array('e1000000-0000-0000-0000-000000000088'),
      'hours', 4, 'total_rate', 140, 'notes', 'Updated note',
      'contact_id', 'd2000000-0000-0000-0000-000000000088',
      'property_id', 'c6000000-0000-0000-0000-000000000088'))$$,
  'update_cleaning_job allows saving other fields on In Progress job when hours stay unchanged'
);

-- 11-16: extend_cleaning_job_hours validations and append-only protections.
select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000081', 1, 'Early')$$,
  '22023', 'Hours can only be extended while the cleaning job is In Progress',
  'Booked job cannot be extended'
);
select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000084', 1, 'Late')$$,
  '22023', 'Hours can only be extended while the cleaning job is In Progress',
  'Done job cannot be extended'
);
select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 0, 'Zero')$$,
  '22023', null, 'zero extension hours refused'
);
select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 1, '   ')$$,
  '22023', 'A reason is required', 'blank reason refused'
);
select throws_ok(
  $$insert into public.cleaning_jobs_hour_durations (cleaning_job_id, new_hours, reason)
    values ('f0000000-0000-0000-0000-000000000083', 4, 'Not greater')$$,
  '23514', null, 'direct insert must increase current assigned hours'
);

-- 16-20: sequential extensions on In Progress job (4 -> 5.5 -> 7), CAS mismatch, and append-only check.
select lives_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 1.5, 'Heavy buildup', 4)$$,
  'first extension 4 -> 5.5 succeeds'
);
select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 1, 'Stale CAS', 4)$$,
  '40001', null, 'stale expected hours raises 40001'
);
select lives_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 1.5, 'Extra room', 5.5)$$,
  'second extension 5.5 -> 7 succeeds'
);
select is(
  (select count(*)::bigint from public.cleaning_jobs_hour_durations
    where cleaning_job_id = 'f0000000-0000-0000-0000-000000000083'
      and changed_by = 'cccccccc-0000-0000-0000-00000000000c'),
  2::bigint,
  'both extension rows record Carol as changed_by'
);
select throws_ok(
  $$delete from public.cleaning_jobs_hour_durations where cleaning_job_id = 'f0000000-0000-0000-0000-000000000083'$$,
  '42501', null, 'Admin cannot delete cleaning_jobs_hour_durations'
);

-- 21-24: get_cleaning_jobs, get_cleaners_hours, and dashboard utilization reflect extended hours; User can read durations.
select results_eq(
  $$select hours, effective_hours, extension_count
      from public.get_cleaning_jobs(p_client_ids => array['d1000000-0000-0000-0000-000000000088']::uuid[], p_sort_by => 'hours', p_sort_dir => 'desc')
     where id = 'f0000000-0000-0000-0000-000000000083'$$,
  $$values (4, 7::numeric, 2::bigint)$$,
  'get_cleaning_jobs returns original hours (4), effective_hours (7), and extension_count (2)'
);
select is(
  (select (hours_by_status->>'In Progress')::numeric
     from public.get_cleaners_hours('2098-05-04', '2098-05-10', 'UTC')
    where cleaner_id = 'e1000000-0000-0000-0000-000000000088'),
  7::numeric,
  'get_cleaners_hours uses latest extended hours (7)'
);
select is(
  (select booked_hours
     from public.get_dashboard_cleaner_utilization('2098-05-04', '2098-05-10', 'UTC')
    where cleaner_id = 'e1000000-0000-0000-0000-000000000088'),
  7::numeric,
  'get_dashboard_cleaner_utilization uses latest extended hours (7)'
);

-- Alice (User) can read extension history.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select count(*)::bigint from public.cleaning_jobs_hour_durations
    where cleaning_job_id = 'f0000000-0000-0000-0000-000000000083'),
  2::bigint,
  'User can read cleaning_jobs_hour_durations'
);

-- 25-26: Assigning a second cleaner splits extended hours (7 / 2 = 3.5) in both RPCs.
reset role;
insert into public.cleaners (id, first_name, last_name) values ('e1000000-0000-0000-0000-000000000089', 'Leo', 'Ext');
insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id) values
  ('f0000000-0000-0000-0000-000000000083', 'e1000000-0000-0000-0000-000000000089');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select is(
  (select (hours_by_status->>'In Progress')::numeric
     from public.get_cleaners_hours('2098-05-04', '2098-05-10', 'UTC')
    where cleaner_id = 'e1000000-0000-0000-0000-000000000088'),
  3.5::numeric,
  'get_cleaners_hours splits extended hours (7) across 2 assigned cleaners (3.5)'
);
select is(
  (select booked_hours
     from public.get_dashboard_cleaner_utilization('2098-05-04', '2098-05-10', 'UTC')
    where cleaner_id = 'e1000000-0000-0000-0000-000000000088'),
  3.5::numeric,
  'get_dashboard_cleaner_utilization splits extended hours (7) across 2 assigned cleaners (3.5)'
);

reset role;
select * from finish();
rollback;
