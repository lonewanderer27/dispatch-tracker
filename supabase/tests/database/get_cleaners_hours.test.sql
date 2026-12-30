-- pgTAP: get_cleaners_hours RPC. Access, validation, time zones, capacity & edge cases.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
-- Alice has User role; Eve has no role.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('eeeeeeee-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'eve@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002'
  where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
update public.profiles set role_id = null
  where id = 'eeeeeeee-0000-0000-0000-00000000000e';

-- Fixtures placed in an isolated future week (2099-01-05 Mon .. 2099-01-11 Sun) so seeded rows
-- never overlap the test jobs.
insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000097', 'Hours RPC Co');
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000097', 'c0000000-0000-0000-0000-000000000097', 'Hours RPC Client');
insert into public.property_types (id, name) values
  ('c5000000-0000-0000-0000-000000000097', 'Hours RPC Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000097', 'c1000000-0000-0000-0000-000000000097', 'c5000000-0000-0000-0000-000000000097', '97 Test Rd', 'Edmonton', 'AB', 'T5J 0N3', 'CA');

insert into public.cleaners (id, first_name, last_name) values
  ('c2000000-0000-0000-0000-000000000091', 'Rpc', 'Normal'),
  ('c2000000-0000-0000-0000-000000000092', 'Rpc', 'Overbooked'),
  ('c2000000-0000-0000-0000-000000000093', 'Rpc', 'ZeroAllotted'),
  ('c2000000-0000-0000-0000-000000000094', 'Rpc', 'NoHoursRow'),
  ('c2000000-0000-0000-0000-000000000095', 'Rpc', 'NoJobs'),
  ('c2000000-0000-0000-0000-000000000096', 'Rpc', 'MidWeekSplit'),
  ('c2000000-0000-0000-0000-000000000097', 'Rpc', 'MidWeekStart');

insert into public.cleaners_hours (cleaner_id, hours, effective_period) values
  ('c2000000-0000-0000-0000-000000000091', 40, daterange('2099-01-01', null, '[)')),
  ('c2000000-0000-0000-0000-000000000092', 24, daterange('2099-01-01', null, '[)')),
  ('c2000000-0000-0000-0000-000000000093', 0,  daterange('2099-01-01', null, '[)')),
  -- Cleaner 94 intentionally has no row covering 2099-01-05..2099-01-11 (ended 2098-12-31).
  ('c2000000-0000-0000-0000-000000000094', 40, daterange('2098-01-01', '2099-01-01', '[)')),
  ('c2000000-0000-0000-0000-000000000095', 30, daterange('2099-01-01', null, '[)')),
  -- Cleaner 96 splits mid-week: 40h on 2099-01-05, 20h starting 2099-01-08.
  ('c2000000-0000-0000-0000-000000000096', 40, daterange('2099-01-01', '2099-01-08', '[)')),
  ('c2000000-0000-0000-0000-000000000096', 20, daterange('2099-01-08', null, '[)')),
  -- Cleaner 97 starts mid-week on 2099-01-08.
  ('c2000000-0000-0000-0000-000000000097', 20, daterange('2099-01-08', null, '[)'));

-- Jobs in UTC and boundary instant (2099-01-05 03:00+00 = 2099-01-04 20:00 America/Edmonton).
-- Uses seeded cleaning statuses: ...001 Booked, ...002 Confirmed, ...003 In Progress, ...004 Done.
insert into public.cleaning_jobs (id, schedule, client_id, property_id, cleaning_status_id, hours, cleaners_needed, total_rate) values
  ('c3000000-0000-0000-0000-000000000091', '2099-01-06 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 6, 1, 100),
  ('c3000000-0000-0000-0000-000000000092', '2099-01-09 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000002', 4, 1, 100),
  ('c3000000-0000-0000-0000-000000000093', '2099-01-12 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 8, 1, 100),
  ('c3000000-0000-0000-0000-000000000094', '2099-01-07 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000003', 15, 1, 100),
  ('c3000000-0000-0000-0000-000000000095', '2099-01-08 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000004', 15, 1, 100),
  ('c3000000-0000-0000-0000-000000000096', '2099-01-10 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 5, 1, 100),
  ('c3000000-0000-0000-0000-000000000097', '2099-01-05 03:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 4, 1, 100);

insert into public.cleaning_job_assignments (cleaner_id, cleaning_job_id) values
  -- Cleaner 91: 6 + 4 = 10 in week; job 93 (8h) is next week and excluded.
  ('c2000000-0000-0000-0000-000000000091', 'c3000000-0000-0000-0000-000000000091'),
  ('c2000000-0000-0000-0000-000000000091', 'c3000000-0000-0000-0000-000000000092'),
  ('c2000000-0000-0000-0000-000000000091', 'c3000000-0000-0000-0000-000000000093'),
  -- Cleaner 92: 15 + 15 = 30 > 24 allotted.
  ('c2000000-0000-0000-0000-000000000092', 'c3000000-0000-0000-0000-000000000094'),
  ('c2000000-0000-0000-0000-000000000092', 'c3000000-0000-0000-0000-000000000095'),
  -- Cleaner 93: 5h with 0 allotted.
  ('c2000000-0000-0000-0000-000000000093', 'c3000000-0000-0000-0000-000000000096'),
  -- Cleaner 94: 4h on 2099-01-05 03:00+00, no active hours row.
  ('c2000000-0000-0000-0000-000000000094', 'c3000000-0000-0000-0000-000000000097'),
  -- Cleaner 96: 6 + 4 = 10h, uses 40h row active on 2099-01-05.
  ('c2000000-0000-0000-0000-000000000096', 'c3000000-0000-0000-0000-000000000091'),
  ('c2000000-0000-0000-0000-000000000096', 'c3000000-0000-0000-0000-000000000092'),
  -- Cleaner 97: 5h, uses 20h row starting 2099-01-08.
  ('c2000000-0000-0000-0000-000000000097', 'c3000000-0000-0000-0000-000000000096');

-- 1: anon cannot execute get_cleaners_hours.
set local role anon;
select throws_ok(
  $$select * from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')$$,
  '42501',
  null,
  'anon is denied execute on get_cleaners_hours'
);
reset role;

-- 2: authenticated user without a role gets 0 rows via RLS.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-00000000000e","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'eeeeeeee-0000-0000-0000-00000000000e', true);
select is(
  (select count(*) from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')),
  0::bigint,
  'a user without a role receives no cleaner hours rows'
);

-- 3-6: parameter validation (as Alice, User role).
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select throws_ok(
  $$select * from public.get_cleaners_hours(null, '2099-01-11', 'UTC')$$,
  '22004',
  null,
  'null p_date_from raises 22004'
);
select throws_ok(
  $$select * from public.get_cleaners_hours('2099-01-05', null, 'UTC')$$,
  '22004',
  null,
  'null p_date_to raises 22004'
);
select throws_ok(
  $$select * from public.get_cleaners_hours('2099-01-12', '2099-01-11', 'UTC')$$,
  '22023',
  null,
  'inverted date range raises 22023'
);
select throws_ok(
  $$select * from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'Mars/Olympus')$$,
  '22023',
  null,
  'invalid p_time_zone raises 22023'
);

-- 7-9: UTC calculations across normal, overbooked, zero allotted, missing row, no jobs, and mid-week cases.
select results_eq(
  $$select cleaner_id, hours_by_status, utilization
      from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')
     where cleaner_id in (
       'c2000000-0000-0000-0000-000000000091',
       'c2000000-0000-0000-0000-000000000092',
       'c2000000-0000-0000-0000-000000000093',
       'c2000000-0000-0000-0000-000000000094',
       'c2000000-0000-0000-0000-000000000095'
     )
     order by cleaner_id$$,
  $$values
    ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 3, "Confirmed": 2, "In Progress": 0, "Done": 0}'::jsonb, 12.50::numeric),
    ('c2000000-0000-0000-0000-000000000092'::uuid, '{"Booked": 0, "Confirmed": 0, "In Progress": 15, "Done": 15}'::jsonb, 100::numeric),
    ('c2000000-0000-0000-0000-000000000093'::uuid, '{"Booked": 2.5, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 100::numeric),
    ('c2000000-0000-0000-0000-000000000094'::uuid, '{"Booked": 4, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, null::numeric),
    ('c2000000-0000-0000-0000-000000000095'::uuid, '{"Booked": 0, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 0.00::numeric)$$,
  'computes per-status hours and utilization for normal, overbooked, zero, missing, and idle cleaners'
);

select results_eq(
  $$select cleaner_id, hours_by_status, utilization
      from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')
     where cleaner_id in (
       'c2000000-0000-0000-0000-000000000096',
       'c2000000-0000-0000-0000-000000000097'
     )
     order by cleaner_id$$,
  $$values
    ('c2000000-0000-0000-0000-000000000096'::uuid, '{"Booked": 3, "Confirmed": 2, "In Progress": 0, "Done": 0}'::jsonb, 12.50::numeric),
    ('c2000000-0000-0000-0000-000000000097'::uuid, '{"Booked": 2.5, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 12.50::numeric)$$,
  'uses the period active on p_date_from when split mid-week and falls back when starting mid-week'
);

-- 10-11: time zone boundary check (2099-01-05 03:00+00 is 2099-01-04 20:00 in America/Edmonton).
select is(
  (select (hours_by_status->>'Booked')::integer
     from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'America/Edmonton')
    where cleaner_id = 'c2000000-0000-0000-0000-000000000094'),
  0,
  'excludes a UTC Monday-early job that falls on Sunday evening in America/Edmonton'
);

select is(
  (select (hours_by_status->>'Booked')::integer
     from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')
    where cleaner_id = 'c2000000-0000-0000-0000-000000000094'),
  4,
  'includes the same job when queried in UTC'
);

-- 12-13: cleaning status filter (p_cleaning_status_ids).
select results_eq(
  $$select cleaner_id, hours_by_status, utilization
      from public.get_cleaners_hours(
        '2099-01-05',
        '2099-01-11',
        'UTC',
        array['10000000-0000-0000-0000-000000000001'::uuid]
      )
     where cleaner_id = 'c2000000-0000-0000-0000-000000000091'$$,
  $$values
    ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 3, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 7.50::numeric)$$,
  'p_cleaning_status_ids filters hours_by_status and utilization to the matching statuses'
);

select results_eq(
  $$select cleaner_id, hours_by_status, utilization
      from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC', '{}'::uuid[])
     where cleaner_id = 'c2000000-0000-0000-0000-000000000091'$$,
  $$values
    ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 3, "Confirmed": 2, "In Progress": 0, "Done": 0}'::jsonb, 12.50::numeric)$$,
  'empty p_cleaning_status_ids includes all statuses'
);

reset role;

-- 13: Cancelled jobs do not count toward cleaner utilization or appear in hours_by_status.
insert into public.cleaning_jobs (id, schedule, client_id, property_id, cleaning_status_id, hours, cleaners_needed, total_rate) values
  ('c3000000-0000-0000-0000-000000000098', '2099-01-08 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 10, 1, 100);
insert into public.cleaning_job_assignments (cleaner_id, cleaning_job_id) values
  ('c2000000-0000-0000-0000-000000000091', 'c3000000-0000-0000-0000-000000000098');
update public.cleaning_jobs
   set cleaning_status_id = '10000000-0000-0000-0000-000000000005'
 where id = 'c3000000-0000-0000-0000-000000000098';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select results_eq(
  $$select cleaner_id, hours_by_status, utilization
      from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')
     where cleaner_id = 'c2000000-0000-0000-0000-000000000091'$$,
  $$values
    ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 3, "Confirmed": 2, "In Progress": 0, "Done": 0}'::jsonb, 12.50::numeric)$$,
  'cancelled jobs are excluded from cleaner hours and utilization'
);
reset role;

-- 14: Uneven 3-cleaner split divides by assigned_count (not cleaners_needed) and avoids rounding drift.
insert into public.cleaners (id, first_name, last_name) values
  ('c2000000-0000-0000-0000-000000000098', 'Rpc', 'SplitA'),
  ('c2000000-0000-0000-0000-000000000099', 'Rpc', 'SplitB'),
  ('c2000000-0000-0000-0000-00000000009a', 'Rpc', 'SplitC');
insert into public.cleaners_hours (cleaner_id, hours, effective_period) values
  ('c2000000-0000-0000-0000-000000000098', 40, daterange('2099-01-01', null, '[)'));
insert into public.cleaning_jobs (id, schedule, client_id, property_id, cleaning_status_id, hours, cleaners_needed, total_rate) values
  ('c3000000-0000-0000-0000-000000000099', '2099-01-08 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 5, 4, 175);
insert into public.cleaning_job_assignments (cleaner_id, cleaning_job_id) values
  ('c2000000-0000-0000-0000-000000000098', 'c3000000-0000-0000-0000-000000000099'),
  ('c2000000-0000-0000-0000-000000000099', 'c3000000-0000-0000-0000-000000000099'),
  ('c2000000-0000-0000-0000-00000000009a', 'c3000000-0000-0000-0000-000000000099');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select results_eq(
  $$select cleaner_id, hours_by_status, utilization
      from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')
     where cleaner_id = 'c2000000-0000-0000-0000-000000000098'$$,
  $$values
    ('c2000000-0000-0000-0000-000000000098'::uuid, '{"Booked": 1.67, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 4.17::numeric)$$,
  'divides 5h job across 3 assigned cleaners even when cleaners_needed is 4'
);
reset role;

select * from finish();
rollback;
