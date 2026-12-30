-- pgTAP: set_cleaning_job_cleaning_types. Access (anon and a User are refused, an Admin may change),
-- the compare-and-set on the types the user saw, at least one type, an unknown type, and the type id
-- in the list's cleaning types.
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
insert into public.cleaning_types (id, name) values
  ('c7000000-0000-0000-0000-000000000001', 'Test Type A'),
  ('c7000000-0000-0000-0000-000000000002', 'Test Type B');
-- The job starts with Type A.
insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, hours, cleaners_needed, total_rate, description) values
  ('f0000000-0000-0000-0000-000000000001', '2026-01-10 09:00+00', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001', 2, 1, 50, 'type test');
insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id) values
  ('f0000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001');

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.set_cleaning_job_cleaning_types('f0000000-0000-0000-0000-000000000001',
      array['c7000000-0000-0000-0000-000000000001']::uuid[], array['c7000000-0000-0000-0000-000000000002']::uuid[])$$,
  '42501', null, 'anon cannot execute set_cleaning_job_cleaning_types'
);
reset role;

-- Alice (User): no update permission.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.set_cleaning_job_cleaning_types('f0000000-0000-0000-0000-000000000001',
      array['c7000000-0000-0000-0000-000000000001']::uuid[], array['c7000000-0000-0000-0000-000000000002']::uuid[])$$,
  '42501', null, 'a User cannot change a job''s cleaning types'
);
reset role;

-- Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- The popup saw Type B only, but the job has Type A: refused.
select throws_ok(
  $$select public.set_cleaning_job_cleaning_types('f0000000-0000-0000-0000-000000000001',
      array['c7000000-0000-0000-0000-000000000002']::uuid[], array['c7000000-0000-0000-0000-000000000002']::uuid[])$$,
  '40001', null, 'stale cleaning types are refused'
);

-- A job keeps at least one type.
select throws_ok(
  $$select public.set_cleaning_job_cleaning_types('f0000000-0000-0000-0000-000000000001',
      array['c7000000-0000-0000-0000-000000000001']::uuid[], '{}'::uuid[])$$,
  '22023', null, 'a job cannot lose its last cleaning type'
);

-- An unknown type is refused.
select throws_ok(
  $$select public.set_cleaning_job_cleaning_types('f0000000-0000-0000-0000-000000000001',
      array['c7000000-0000-0000-0000-000000000001']::uuid[], array['99999999-0000-0000-0000-000000000009']::uuid[])$$,
  '23503', null, 'an unknown cleaning type is refused'
);

-- Change Type A to Type B, as the popup saw it.
select lives_ok(
  $$select public.set_cleaning_job_cleaning_types('f0000000-0000-0000-0000-000000000001',
      array['c7000000-0000-0000-0000-000000000001']::uuid[], array['c7000000-0000-0000-0000-000000000002']::uuid[])$$,
  'an Admin changes a job''s cleaning type'
);

-- The list carries each type's id.
select ok(
  exists (
    select 1 from public.get_cleaning_jobs(p_page_size => 100) r, jsonb_array_elements(r.cleaning_types) e
     where r.id = 'f0000000-0000-0000-0000-000000000001'
       and e ->> 'id' = 'c7000000-0000-0000-0000-000000000002'
  ),
  'the list returns each cleaning type id'
);
reset role;

-- The job holds Type B only.
select is(
  (select array_agg(cleaning_type_id order by cleaning_type_id) from public.cleaning_job_cleaning_types
    where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'),
  array['c7000000-0000-0000-0000-000000000002']::uuid[],
  'the job holds only the type the change left'
);

select * from finish();
rollback;
