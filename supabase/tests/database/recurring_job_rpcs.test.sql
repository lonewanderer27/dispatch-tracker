-- pgTAP: recurring_cleaning_jobs via create_cleaning_job, update_cleaning_job,
-- set_cleaning_job_recurring_settings, schedule_next_cleaning_job, and get_cleaning_jobs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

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

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.cleaning_types (id, name) values ('e1000000-0000-0000-0000-000000000001', 'Standard Clean');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Client One');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'Kim', 'One', '780-555-0101');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaners (id, first_name, last_name) values ('a1000000-0000-0000-0000-000000000001', 'Pat', 'Cleaner');
insert into public.company_cleaners (company_id, cleaner_id) values ('c0000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001');

set local role anon;
select throws_ok(
  $$select public.schedule_next_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '7 days')$$,
  '42501', null, 'anon cannot execute schedule_next_cleaning_job'
);
select throws_ok(
  $$select public.set_cleaning_job_recurring_settings('f0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'anon cannot execute set_cleaning_job_recurring_settings'
);
reset role;

-- Alice (User): refused.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.schedule_next_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '7 days')$$,
  '42501', null, 'User cannot execute schedule_next_cleaning_job'
);
select throws_ok(
  $$select public.set_cleaning_job_recurring_settings('f0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'User cannot execute set_cleaning_job_recurring_settings'
);
reset role;

-- Carol (Admin): creates recurring job, validates bad dates / past schedules, schedules next, queries, updates, clears.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select throws_ok(
  $$select public.create_cleaning_job(jsonb_build_object(
      'schedule', now() + interval '10 days',
      'company_id', 'c0000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001'),
      'hours', 3, 'total_rate', 120,
      'effective_from', '2026-01-01'
    ))$$,
  '22023', null, 'effective period without recurring_type_id is rejected'
);

select throws_ok(
  $$select public.create_cleaning_job(jsonb_build_object(
      'schedule', now() + interval '10 days',
      'company_id', 'c0000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001'),
      'hours', 3, 'total_rate', 120,
      'recurring_type_id', '40000000-0000-0000-0000-000000000002',
      'effective_from', '2026-02-31'
    ))$$,
  '22023', 'Effective start date must be a valid calendar date (YYYY-MM-DD)',
  'create_cleaning_job rejects impossible calendar date with friendly 22023 message'
);

select throws_ok(
  $$select public.create_cleaning_job(jsonb_build_object(
      'schedule', now() + interval '10 days',
      'company_id', 'c0000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001'),
      'hours', 3, 'total_rate', 120,
      'recurring_type_id', '40000000-0000-0000-0000-000000000002',
      'effective_to', 'not-a-date'
    ))$$,
  '22023', 'Effective end date must be a valid calendar date (YYYY-MM-DD)',
  'create_cleaning_job rejects non-ISO effective end date'
);

select throws_ok(
  $$select public.create_cleaning_job(jsonb_build_object(
      'schedule', now() + interval '10 days',
      'company_id', 'c0000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001'),
      'hours', 3, 'total_rate', 120,
      'recurring_type_id', '40000000-0000-0000-0000-000000000002',
      'effective_from', '2026-04-01', 'effective_to', '2026-03-31'
    ))$$,
  '22023', 'Effective end date cannot be before the start date',
  'create_cleaning_job rejects effective_from > effective_to'
);

select set_config(
  'test.src_job_id',
  public.create_cleaning_job(jsonb_build_object(
    'schedule', now() + interval '10 days',
    'company_id', 'c0000000-0000-0000-0000-000000000001',
    'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
    'cleaner_ids', array['a1000000-0000-0000-0000-000000000001'],
    'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
    'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
    'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001'),
    'hours', 3, 'total_rate', 120, 'notes', 'Use side door', 'pets', 'Dog',
    'recurring_type_id', '40000000-0000-0000-0000-000000000002',
    'effective_from', '2026-01-01', 'effective_to', '2026-03-31'
  ))::text,
  true
);

select is(
  (select effective_period from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.src_job_id')::uuid),
  '[2026-01-01,2026-04-01)'::daterange,
  'create_cleaning_job saves recurring_cleaning_jobs with inclusive range'
);

select throws_ok(
  $$select public.schedule_next_cleaning_job(current_setting('test.src_job_id')::uuid, now() - interval '1 day')$$,
  '22023', 'The next cleaning date and time cannot be in the past',
  'schedule_next_cleaning_job rejects a past schedule'
);

select throws_ok(
  $$select public.schedule_next_cleaning_job(current_setting('test.src_job_id')::uuid, now() + interval '5 days')$$,
  '22023', 'The next cleaning date and time must be after the current cleaning job',
  'schedule_next_cleaning_job rejects a schedule not after the source cleaning job'
);

select set_config(
  'test.next_job_id',
  public.schedule_next_cleaning_job(current_setting('test.src_job_id')::uuid, now() + interval '17 days')::text,
  true
);

select is(
  (select next_cleaning_job_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.src_job_id')::uuid),
  current_setting('test.next_job_id')::uuid,
  'schedule_next_cleaning_job links source.next_cleaning_job_id'
);

select is(
  (select count(*) from public.cleaning_job_assignments where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  0::bigint,
  'scheduled next job leaves cleaners unassigned'
);

select is(
  (select count(*) from public.cleaning_job_cleaning_types where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  1::bigint,
  'scheduled next job copies cleaning types'
);

select is(
  (select recurring_type_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  '40000000-0000-0000-0000-000000000002'::uuid,
  'scheduled next job carries recurring_type_id forward'
);

select is(
  (select series_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  (select series_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.src_job_id')::uuid),
  'scheduled next job copies series_id from the source job'
);

select throws_ok(
  $$select public.schedule_next_cleaning_job(current_setting('test.src_job_id')::uuid, now() + interval '24 days')$$,
  '23505', null, 'cannot schedule twice from the same source job'
);

select results_eq(
  $$select recurring_type_name, recurring_type_color
      from public.get_cleaning_jobs(
        p_recurring_type_ids => array['40000000-0000-0000-0000-000000000002']::uuid[],
        p_page_size => 100
      )
     where id = current_setting('test.src_job_id')::uuid$$,
  $$values ('Weekly'::text, 'cyan'::text)$$,
  'get_cleaning_jobs filters by p_recurring_type_ids and returns recurring_type_name and color'
);

select is(
  (select count(*) from public.get_cleaning_jobs(
    p_recurring_type_ids => array['40000000-0000-0000-0000-000000000004']::uuid[],
    p_page_size => 100
  ) where id = current_setting('test.src_job_id')::uuid),
  0::bigint,
  'get_cleaning_jobs excludes jobs with a different recurring_type_id'
);

select throws_ok(
  $$select public.update_cleaning_job(current_setting('test.src_job_id')::uuid, jsonb_build_object(
      'schedule', now() + interval '10 days',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
      'hours', 3, 'total_rate', 120,
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000001',
      'recurring_type_id', '40000000-0000-0000-0000-000000000003',
      'effective_from', '2026-02-31'
    ))$$,
  '22023', 'Effective start date must be a valid calendar date (YYYY-MM-DD)',
  'update_cleaning_job rejects invalid effective start date'
);

select throws_ok(
  $$select public.update_cleaning_job(current_setting('test.src_job_id')::uuid, jsonb_build_object(
      'schedule', now() + interval '10 days',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
      'hours', 3, 'total_rate', 120,
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000001',
      'recurring_type_id', '40000000-0000-0000-0000-000000000003',
      'effective_from', '2026-05-01', 'effective_to', '2026-04-01'
    ))$$,
  '22023', 'Effective end date cannot be before the start date',
  'update_cleaning_job rejects effective_from > effective_to'
);

select lives_ok(
  $$select public.update_cleaning_job(current_setting('test.src_job_id')::uuid, jsonb_build_object(
      'schedule', now() + interval '10 days',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
      'hours', 3, 'total_rate', 120,
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000001',
      'recurring_type_id', '40000000-0000-0000-0000-000000000003'
    ))$$,
  'update_cleaning_job updates recurring type'
);

select is(
  (select next_cleaning_job_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.src_job_id')::uuid),
  current_setting('test.next_job_id')::uuid,
  'update_cleaning_job preserves next_cleaning_job_id when updating recurring settings'
);

select is(
  (select series_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.src_job_id')::uuid),
  (select series_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  'update_cleaning_job preserves series_id when updating recurring settings'
);

select throws_ok(
  $$select public.set_cleaning_job_recurring_settings(
      current_setting('test.src_job_id')::uuid,
      '40000000-0000-0000-0000-000000000003',
      '2026-02-31',
      null
    )$$,
  '22023', 'Effective start date must be a valid calendar date (YYYY-MM-DD)',
  'set_cleaning_job_recurring_settings rejects invalid start date'
);

select throws_ok(
  $$select public.set_cleaning_job_recurring_settings(
      current_setting('test.src_job_id')::uuid,
      '40000000-0000-0000-0000-000000000003',
      '2026-05-01',
      '2026-04-01'
    )$$,
  '22023', 'Effective end date cannot be before the start date',
  'set_cleaning_job_recurring_settings rejects effective_from > effective_to'
);

select throws_ok(
  $$select public.set_cleaning_job_recurring_settings(
      current_setting('test.src_job_id')::uuid,
      null,
      '2026-01-01',
      null
    )$$,
  '22023', 'Choose a recurring type when setting an effective period',
  'set_cleaning_job_recurring_settings rejects dates without recurring type'
);

select lives_ok(
  $$select public.set_cleaning_job_recurring_settings(
      current_setting('test.src_job_id')::uuid,
      '40000000-0000-0000-0000-000000000003',
      '2026-01-01',
      '2026-12-31'
    )$$,
  'set_cleaning_job_recurring_settings saves valid recurring bounds'
);

select is(
  (select next_cleaning_job_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.src_job_id')::uuid),
  current_setting('test.next_job_id')::uuid,
  'set_cleaning_job_recurring_settings preserves next_cleaning_job_id'
);

select lives_ok(
  $$select public.update_cleaning_job(current_setting('test.next_job_id')::uuid, jsonb_build_object(
      'schedule', now() + interval '17 days',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
      'hours', 3, 'total_rate', 120,
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000001'
    ))$$,
  'update_cleaning_job clears recurring_cleaning_jobs when recurring_type_id is omitted'
);

select is(
  (select count(*) from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.next_job_id')::uuid),
  0::bigint,
  'recurring_cleaning_jobs row is deleted when cleared'
);

select is(
  (select recurring_type_id from public.get_cleaning_jobs(p_page_size => 100)
    where id = current_setting('test.next_job_id')::uuid),
  null::uuid,
  'get_cleaning_jobs returns null recurring_type_id for one-time jobs'
);

select results_eq(
  $$select recurring_type_name
      from public.get_cleaning_jobs(p_sort_by => 'recurring_type', p_sort_dir => 'asc', p_page_size => 100)
     where id in (current_setting('test.src_job_id')::uuid, current_setting('test.next_job_id')::uuid)$$,
  $$values ('Bi-Weekly'::text), (null::text)$$,
  'get_cleaning_jobs sorts recurring_type ascending with one-time jobs last'
);

select results_eq(
  $$select recurring_type_name
      from public.get_cleaning_jobs(p_sort_by => 'recurring_type', p_sort_dir => 'desc', p_page_size => 100)
     where id in (current_setting('test.src_job_id')::uuid, current_setting('test.next_job_id')::uuid)$$,
  $$values ('Bi-Weekly'::text), (null::text)$$,
  'get_cleaning_jobs sorts recurring_type descending with one-time jobs last'
);

select set_config(
  'test.bound_job_id',
  public.create_cleaning_job(jsonb_build_object(
    'schedule', '2028-03-20T15:00:00Z',
    'company_id', 'c0000000-0000-0000-0000-000000000001',
    'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
    'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
    'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
    'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001'),
    'hours', 3, 'total_rate', 120,
    'recurring_type_id', '40000000-0000-0000-0000-000000000003',
    'effective_from', '2028-01-01', 'effective_to', '2028-03-31'
  ))::text,
  true
);

select throws_ok(
  $$select public.schedule_next_cleaning_job(current_setting('test.bound_job_id')::uuid, '2028-03-31T15:00:00Z', 'Bad/Zone')$$,
  '22023', 'invalid time zone: Bad/Zone',
  'schedule_next_cleaning_job rejects invalid time zone'
);

-- 2028-04-01 03:00Z is 2028-03-31 9:00 PM in America/Edmonton (within [2028-01-01,2028-03-31]).
select set_config(
  'test.bound_next_id',
  public.schedule_next_cleaning_job(current_setting('test.bound_job_id')::uuid, '2028-04-01T03:00:00Z', 'America/Edmonton')::text,
  true
);

select is(
  (select effective_period from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.bound_next_id')::uuid),
  '[2028-01-01,2028-04-01)'::daterange,
  'schedule_next_cleaning_job keeps effective_period unchanged when local date stays within bounds'
);

-- Override warning and schedule on 2028-04-14: both source and new rows extend to include 2028-04-14.
select set_config(
  'test.bound_next2_id',
  public.schedule_next_cleaning_job(current_setting('test.bound_next_id')::uuid, '2028-04-14T15:00:00Z', 'America/Edmonton')::text,
  true
);

select is(
  (select effective_period from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.bound_next_id')::uuid),
  '[2028-01-01,2028-04-15)'::daterange,
  'schedule_next_cleaning_job extends source effective_period when scheduled past end date'
);

select is(
  (select effective_period from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.bound_next2_id')::uuid),
  '[2028-01-01,2028-04-15)'::daterange,
  'schedule_next_cleaning_job propagates extended effective_period to new job'
);

-- Unbounded lower range (,2028-05-01] extended to 2028-05-10 stays unbounded below.
select set_config(
  'test.until_job_id',
  public.create_cleaning_job(jsonb_build_object(
    'schedule', '2028-04-26T15:00:00Z',
    'company_id', 'c0000000-0000-0000-0000-000000000001',
    'cleaning_type_ids', array['e1000000-0000-0000-0000-000000000001'],
    'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
    'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
    'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001'),
    'hours', 3, 'total_rate', 120,
    'recurring_type_id', '40000000-0000-0000-0000-000000000002',
    'effective_to', '2028-05-01'
  ))::text,
  true
);

select set_config(
  'test.until_next_id',
  public.schedule_next_cleaning_job(current_setting('test.until_job_id')::uuid, '2028-05-10T15:00:00Z', 'UTC')::text,
  true
);

select is(
  (select effective_period from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.until_next_id')::uuid),
  '(,2028-05-11)'::daterange,
  'schedule_next_cleaning_job preserves unbounded start while extending end date'
);

reset role;
select * from finish();
rollback;
