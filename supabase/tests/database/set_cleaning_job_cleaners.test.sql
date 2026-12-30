-- pgTAP: set_cleaning_job_cleaners. Access (anon and a User are refused, an Admin may change), the
-- compare-and-set on the cleaners the user saw, a cleaner who does not work for the company, and
-- cleaners_needed following the number of cleaners.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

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
insert into public.cleaners (id, first_name, last_name) values
  ('e1000000-0000-0000-0000-00000000000a', 'Amy', 'In'),
  ('e1000000-0000-0000-0000-00000000000b', 'Ben', 'In'),
  ('e1000000-0000-0000-0000-00000000000c', 'Cal', 'Out');
-- Cal does not work for the company; Amy and Ben do.
insert into public.company_cleaners (cleaner_id, company_id) values
  ('e1000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001'),
  ('e1000000-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000001');
-- The job starts with Amy assigned.
insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, hours, cleaners_needed, total_rate, description) values
  ('f0000000-0000-0000-0000-000000000001', '2026-01-10 09:00+00', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001', 2, 1, 50, 'cleaner test');
insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id) values
  ('f0000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-00000000000a');

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.set_cleaning_job_cleaners('f0000000-0000-0000-0000-000000000001',
      array['e1000000-0000-0000-0000-00000000000a']::uuid[], '{}'::uuid[])$$,
  '42501', null, 'anon cannot execute set_cleaning_job_cleaners'
);
reset role;

-- Alice (User): no update permission.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.set_cleaning_job_cleaners('f0000000-0000-0000-0000-000000000001',
      array['e1000000-0000-0000-0000-00000000000a']::uuid[], '{}'::uuid[])$$,
  '42501', null, 'a User cannot change a job''s cleaners'
);
reset role;

-- Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- The popup saw Ben only, but the job has Amy: refused.
select throws_ok(
  $$select public.set_cleaning_job_cleaners('f0000000-0000-0000-0000-000000000001',
      array['e1000000-0000-0000-0000-00000000000b']::uuid[],
      array['e1000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000b']::uuid[])$$,
  '40001', null, 'a stale cleaner list is refused'
);

-- Add Ben to Amy, as the popup saw it.
select lives_ok(
  $$select public.set_cleaning_job_cleaners('f0000000-0000-0000-0000-000000000001',
      array['e1000000-0000-0000-0000-00000000000a']::uuid[],
      array['e1000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000b']::uuid[])$$,
  'an Admin adds a company cleaner'
);

-- Cal does not work for the company: refused.
select throws_ok(
  $$select public.set_cleaning_job_cleaners('f0000000-0000-0000-0000-000000000001',
      array['e1000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000b']::uuid[],
      array['e1000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000b', 'e1000000-0000-0000-0000-00000000000c']::uuid[])$$,
  '23503', null, 'a cleaner outside the company is refused'
);

-- Remove Amy, leaving Ben.
select lives_ok(
  $$select public.set_cleaning_job_cleaners('f0000000-0000-0000-0000-000000000001',
      array['e1000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000b']::uuid[],
      array['e1000000-0000-0000-0000-00000000000b']::uuid[])$$,
  'an Admin removes a cleaner'
);
reset role;

-- The job has Ben only, and cleaners_needed stays at 1 (never below 1). The refused changes made nothing.
select is(
  (select array_agg(cleaner_id order by cleaner_id) from public.cleaning_job_assignments
    where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'),
  array['e1000000-0000-0000-0000-00000000000b']::uuid[],
  'the job keeps only the cleaners the last change left'
);
select is(
  (select cleaners_needed from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001'),
  1,
  'cleaners_needed follows the number of cleaners, and is at least 1'
);

select * from finish();
rollback;
