-- pgTAP: recurring_types (including color_motif) and recurring_cleaning_jobs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

select results_eq(
  $$select code, color_motif from public.recurring_types order by sort_order$$,
  $$values ('recurring', 'gold'), ('weekly', 'cyan'), ('bi_weekly', 'geekblue'), ('monthly', 'purple')$$,
  'the four recurring_types and their color_motifs are seeded in order'
);

select throws_ok(
  $$insert into public.recurring_types (code, name, color_motif, sort_order)
    values ('bad', 'Bad', 'pink', 99)$$,
  '23514', null, 'recurring_types rejects color_motif outside color_motifs()'
);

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
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Client One');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'Kim', 'One', '780-555-0101');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, hours, cleaners_needed, total_rate) values
  ('f0000000-0000-0000-0000-000000000001', '2026-01-10 09:00+00', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001', 2, 1, 50),
  ('f0000000-0000-0000-0000-000000000002', '2026-01-17 09:00+00', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001', 2, 1, 50);

select ok((select relrowsecurity from pg_class where oid = 'public.recurring_types'::regclass), 'recurring_types has RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.recurring_cleaning_jobs'::regclass), 'recurring_cleaning_jobs has RLS');

set local role anon;
select throws_ok($$select count(*) from public.recurring_types$$, '42501', null, 'anon cannot read recurring_types');
select throws_ok($$select count(*) from public.recurring_cleaning_jobs$$, '42501', null, 'anon cannot read recurring_cleaning_jobs');
reset role;

-- Alice (User): read only.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok((select count(*) from public.recurring_types) = 4, 'User can read recurring_types');
select throws_ok(
  $$insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id)
    values ('f0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'User cannot insert recurring_cleaning_jobs'
);
reset role;

-- Carol (Admin): full write, constraints enforced.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period, next_cleaning_job_id)
    values ('f0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', '[2026-01-01,2026-03-31]', 'f0000000-0000-0000-0000-000000000002')$$,
  'Admin can insert recurring_cleaning_jobs'
);
select ok(
  (select series_id is not null from public.recurring_cleaning_jobs where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'),
  'series_id is generated automatically when omitted'
);
select throws_ok(
  $$insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id)
    values ('f0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003')$$,
  '23505', null, 'at most one recurring_cleaning_jobs row per cleaning_job_id'
);
select throws_ok(
  $$insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, next_cleaning_job_id)
    values ('f0000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002')$$,
  '23514', null, 'next_cleaning_job_id cannot equal cleaning_job_id'
);
select throws_ok(
  $$insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period)
    values ('f0000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', 'empty')$$,
  '23514', null, 'empty effective_period is rejected'
);
select lives_ok(
  $$insert into public.recurring_types (code, name, sort_order) values ('custom', 'Custom', 99)$$,
  'default color_motif is applied when omitted'
);
reset role;

delete from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000002';
select is(
  (select next_cleaning_job_id from public.recurring_cleaning_jobs where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'),
  null::uuid,
  'deleting next job clears next_cleaning_job_id'
);
delete from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001';
select is(
  (select count(*) from public.recurring_cleaning_jobs where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'),
  0::bigint,
  'deleting source job cascades to recurring_cleaning_jobs'
);

select * from finish();
rollback;
