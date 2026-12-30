-- pgTAP: set_cleaning_job_status. Access (anon and a User are refused, an Admin may change), the
-- compare-and-set on the status the user saw, an unknown status, and status_id in the list.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Alice becomes a User, Carol an Admin.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixtures, inserted as the table owner (bypasses RLS).
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Client One');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'Kim', 'One', '780-555-0101');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
-- The job starts Booked (the column default, id ...01 in cleaning_statuses).
insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, hours, cleaners_needed, total_rate, description) values
  ('f0000000-0000-0000-0000-000000000001', '2026-01-10 09:00+00', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001', 2, 1, 50, 'status test');

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'anon cannot execute set_cleaning_job_status'
);
reset role;

-- Alice (User): no update permission.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'a User cannot change a job status'
);
reset role;

-- Carol (Admin): Booked to Confirmed, while the job still shows Booked.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002')$$,
  'an Admin changes a job status'
);

-- The status the user saw is Booked, but the job is now Confirmed: refused, and nothing changes.
select throws_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003')$$,
  '40001', null, 'a stale status is refused'
);

-- An unknown status is refused.
select throws_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000002', '99999999-0000-0000-0000-000000000009')$$,
  '23503', null, 'an unknown status is refused'
);

-- The list returns the job's status id.
select is(
  (select status_id from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'f0000000-0000-0000-0000-000000000001'),
  '10000000-0000-0000-0000-000000000002'::uuid,
  'the list returns status_id'
);
reset role;

-- The job holds Confirmed after the one good change and no refused one.
select is(
  (select cleaning_status_id from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001'),
  '10000000-0000-0000-0000-000000000002'::uuid,
  'the refused changes leave the status unchanged'
);

select * from finish();
rollback;
