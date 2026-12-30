-- pgTAP: Cancelled cleaning status rules, immutability, and reschedule_cancelled_cleaning_job (T3C-B122).
-- Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Cancel Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Cancel Client');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'Kim', 'One', '780-555-0101');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Cancel Prop Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaning_types (id, name) values
  ('c7000000-0000-0000-0000-000000000001', 'Cancel Type A');
insert into public.cleaners (id, first_name, last_name) values
  ('e1000000-0000-0000-0000-00000000000a', 'Amy', 'Cleaner');
insert into public.company_cleaners (cleaner_id, company_id) values
  ('e1000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001');

-- 1. Creating a job directly as Cancelled is refused.
select throws_ok(
  $$insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, cleaning_status_id, hours, cleaners_needed, total_rate)
    values ('f0000000-0000-0000-0000-000000000099', now() + interval '5 days', 'd1000000-0000-0000-0000-000000000001',
            'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
            '10000000-0000-0000-0000-000000000005', 2, 1, 100)$$,
  '22023', null, 'a new job cannot start in Cancelled status'
);

-- Seed 4 jobs:
-- f...01: Booked (with cleaner, type, recurring)
-- f...02: Confirmed
-- f...03: In Progress
-- f...04: Done
insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, cleaning_status_id, hours, cleaners_needed, total_rate, pets, description) values
  ('f0000000-0000-0000-0000-000000000001', now() + interval '7 days', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001', 3, 1, 150, 'One dog', 'Side gate'),
  ('f0000000-0000-0000-0000-000000000002', now() + interval '8 days', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000002', 2, 1, 100, null, null),
  ('f0000000-0000-0000-0000-000000000003', now() + interval '9 days', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000003', 2, 1, 100, null, null),
  ('f0000000-0000-0000-0000-000000000004', now() - interval '2 days', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000004', 2, 1, 100, null, null);

insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id) values
  ('f0000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000002', 'c7000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000003', 'c7000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000004', 'c7000000-0000-0000-0000-000000000001');
insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id) values
  ('f0000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-00000000000a');
insert into public.recurring_cleaning_jobs (cleaning_job_id, series_id, recurring_type_id, effective_period) values
  ('f0000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000002', daterange('2026-01-01', '2026-12-31', '[]'));

-- 2-3. anon & User cannot execute reschedule_cancelled_cleaning_job.
set local role anon;
select throws_ok(
  $$select public.reschedule_cancelled_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '10 days')$$,
  '42501', null, 'anon cannot execute reschedule_cancelled_cleaning_job'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.reschedule_cancelled_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '10 days')$$,
  '42501', null, 'User cannot execute reschedule_cancelled_cleaning_job'
);
reset role;

-- Carol (Admin) tests transitions, locks, and reschedule.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- 4. Done cannot move to Cancelled.
select throws_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000004',
      '10000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000005')$$,
  '22023', null, 'Done job cannot move to Cancelled'
);

-- 5. Cannot reschedule a non-cancelled job.
select throws_ok(
  $$select public.reschedule_cancelled_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '10 days')$$,
  '22023', null, 'non-cancelled job cannot be rescheduled'
);

-- 6-8. Booked, Confirmed, and In Progress can all move to Cancelled.
select lives_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000005')$$,
  'Booked job can move to Cancelled'
);
select lives_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000002',
      '10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000005',
      '  Client travelling  ')$$,
  'Confirmed job can move to Cancelled with trimmed cancellation_reason'
);
select lives_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000003',
      '10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000005')$$,
  'In Progress job can move to Cancelled'
);

-- 9-16. Cancelled job is locked across RPCs and direct writes.
select throws_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001')$$,
  '22023', null, 'Cancelled job cannot change status'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', now() + interval '10 days',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000005',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 3, 'total_rate', 150, 'notes', 'changed', 'pets', null,
      'cleaner_ids', jsonb_build_array(),
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '22023', null, 'Cancelled job cannot be saved via update_cleaning_job'
);
select throws_ok(
  $$select public.set_cleaning_job_cleaners('f0000000-0000-0000-0000-000000000001',
      array['e1000000-0000-0000-0000-00000000000a']::uuid[], '{}'::uuid[])$$,
  '22023', null, 'Cancelled job cleaners cannot be modified'
);
select throws_ok(
  $$select public.set_cleaning_job_cleaning_types('f0000000-0000-0000-0000-000000000001',
      array['c7000000-0000-0000-0000-000000000001']::uuid[],
      array['c7000000-0000-0000-0000-000000000001']::uuid[])$$,
  '22023', null, 'Cancelled job cleaning types cannot be modified'
);
select throws_ok(
  $$select public.set_cleaning_job_recurring_settings('f0000000-0000-0000-0000-000000000001', null)$$,
  '22023', null, 'Cancelled job recurring settings cannot be modified'
);
select throws_ok(
  $$select public.schedule_next_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '14 days')$$,
  '22023', null, 'Cancelled job cannot use schedule_next_cleaning_job'
);
select throws_ok(
  $$insert into public.cleaning_feedbacks (cleaning_job_id, rating, feedback)
    values ('f0000000-0000-0000-0000-000000000001', 5, 'Should fail')$$,
  '23001', null, 'Cancelled job cannot receive feedback'
);
select throws_ok(
  $$delete from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001'$$,
  '23001', null, 'Cancelled job cannot be deleted'
);

-- 17. Direct UPDATE on cancelled job (even trying to set rescheduled_to_job_id manually) is refused.
select throws_ok(
  $$update public.cleaning_jobs set description = 'hacked' where id = 'f0000000-0000-0000-0000-000000000001'$$,
  '23001', null, 'direct update on Cancelled job is refused'
);

-- 18. Past schedule is refused by reschedule_cancelled_cleaning_job.
select throws_ok(
  $$select public.reschedule_cancelled_cleaning_job('f0000000-0000-0000-0000-000000000001', now() - interval '1 hour')$$,
  '22023', null, 'reschedule rejects past date'
);

-- 19-23. Rescheduling an earlier future date (e.g. +3 days < original +7 days) succeeds once, copies fields/types/recurring, clears cleaners, links rescheduled_to_job_id.
select set_config(
  'test.rescheduled_id',
  public.reschedule_cancelled_cleaning_job(
    'f0000000-0000-0000-0000-000000000001',
    now() + interval '3 days',
    'UTC'
  )::text,
  true
);

select is(
  (select cleaning_status_id from public.cleaning_jobs where id = current_setting('test.rescheduled_id')::uuid),
  '10000000-0000-0000-0000-000000000001'::uuid,
  'rescheduled job starts in Booked status'
);
select results_eq(
  $$select client_id, property_id, contact_id, hours, cleaners_needed, total_rate, pets, description
      from public.cleaning_jobs where id = current_setting('test.rescheduled_id')::uuid$$,
  $$values ('d1000000-0000-0000-0000-000000000001'::uuid, 'c6000000-0000-0000-0000-000000000001'::uuid,
            'd2000000-0000-0000-0000-000000000001'::uuid, 3, 1, 150.00::numeric, 'One dog'::text, 'Side gate'::text)$$,
  'rescheduled job copies job details with cleaners_needed = 1'
);
select is(
  (select count(*) from public.cleaning_job_assignments where cleaning_job_id = current_setting('test.rescheduled_id')::uuid),
  0::bigint,
  'rescheduled job leaves cleaners unassigned'
);
select results_eq(
  $$select series_id, recurring_type_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.rescheduled_id')::uuid$$,
  $$values ('90000000-0000-0000-0000-000000000001'::uuid, '40000000-0000-0000-0000-000000000002'::uuid)$$,
  'rescheduled job preserves recurring series and cadence'
);
select is(
  (select rescheduled_to_job_id from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001'),
  current_setting('test.rescheduled_id')::uuid,
  'source cancelled job records rescheduled_to_job_id'
);

-- 24. A second reschedule on the same cancelled job is refused.
select throws_ok(
  $$select public.reschedule_cancelled_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '12 days')$$,
  '23505', null, 'cancelled job can only be rescheduled once'
);

-- 25-27. cancellation_reason rules: rejected on non-cancelled INSERT, trimmed when cancelling, null on rescheduled job.
select throws_ok(
  $$insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, cleaning_status_id, hours, cleaners_needed, total_rate, cancellation_reason)
    values ('f0000000-0000-0000-0000-000000000098', now() + interval '6 days', 'd1000000-0000-0000-0000-000000000001',
            'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
            '10000000-0000-0000-0000-000000000001', 2, 1, 100, 'Should fail')$$,
  '23001', null, 'cancellation_reason cannot be set on a non-cancelled job'
);
select is(
  (select cancellation_reason from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000002'),
  'Client travelling',
  'set_cleaning_job_status stores trimmed cancellation_reason when cancelling'
);
select is(
  (select cancellation_reason from public.cleaning_jobs where id = current_setting('test.rescheduled_id')::uuid),
  null::text,
  'rescheduled replacement job clears cancellation_reason'
);

reset role;

select * from finish();
rollback;
