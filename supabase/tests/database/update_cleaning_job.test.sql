-- pgTAP: update_cleaning_job. Access, a full change, all-or-nothing on a rejected value, a cleaner
-- already on the job staying after they leave the company, and the client's own contact and property.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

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
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Client One'),
  ('d1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Client Two');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'Kim', 'One', '780-555-0101'),
  ('d2000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-000000000001', 'Lee', 'One', '780-555-0102'),
  ('d2000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-000000000002', 'Max', 'Two', '780-555-0103');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA'),
  ('c6000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '3 Other St', 'Edmonton', 'AB', 'T5J 0N4', 'CA'),
  ('c6000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-000000000002', 'c5000000-0000-0000-0000-000000000001', '2 Other Rd', 'Calgary', 'AB', 'T2P 1A1', 'CA');
insert into public.cleaning_types (id, name) values
  ('c7000000-0000-0000-0000-000000000001', 'Test Type A'),
  ('c7000000-0000-0000-0000-000000000002', 'Test Type B');
insert into public.cleaners (id, first_name, last_name) values
  ('e1000000-0000-0000-0000-00000000000a', 'Amy', 'In'),
  ('e1000000-0000-0000-0000-00000000000b', 'Ben', 'In'),
  ('e1000000-0000-0000-0000-00000000000c', 'Cal', 'Out');
-- Cal does not work for the company; Amy and Ben do.
insert into public.company_cleaners (cleaner_id, company_id) values
  ('e1000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001'),
  ('e1000000-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000001');
-- The job: Client One, Amy assigned, type A, status Booked (the column default).
insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, hours, cleaners_needed, total_rate, description) values
  ('f0000000-0000-0000-0000-000000000001', '2026-01-10 09:00+00', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001', 2, 1, 50, 'old notes');
insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id) values
  ('f0000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-00000000000a');
insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id) values
  ('f0000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001');

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', '{}'::jsonb)$$,
  '42501', null, 'anon cannot execute update_cleaning_job'
);
reset role;

-- Alice (User): no update permission.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', '{}'::jsonb)$$,
  '42501', null, 'a User cannot change a cleaning job'
);
reset role;

-- Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select lives_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-02-01T15:30:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000002',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000002'),
      'hours', 4, 'total_rate', 75.5, 'notes', '  new notes ', 'pets', ' Two cats ',
      'cleaner_ids', jsonb_build_array('e1000000-0000-0000-0000-00000000000b'),
      'contact_id', 'd2000000-0000-0000-0000-000000000002',
      'property_id', 'c6000000-0000-0000-0000-000000000002'))$$,
  'an Admin changes every editable field'
);
select results_eq(
  $$select hours, cleaners_needed, total_rate, description, pets, cleaning_status_id,
           contact_id, property_id, schedule
      from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001'$$,
  $$values (4, 1, 75.50::numeric, 'new notes'::text, 'Two cats'::text, '10000000-0000-0000-0000-000000000002'::uuid,
            'd2000000-0000-0000-0000-000000000002'::uuid, 'c6000000-0000-0000-0000-000000000002'::uuid,
            '2026-02-01 15:30+00'::timestamptz)$$,
  'the job columns changed, notes and pets trimmed'
);
select results_eq(
  $$select cleaner_id from public.cleaning_job_assignments
     where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'$$,
  $$values ('e1000000-0000-0000-0000-00000000000b'::uuid)$$,
  'Amy was removed and Ben added'
);
select results_eq(
  $$select cleaning_type_id from public.cleaning_job_cleaning_types
     where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'$$,
  $$values ('c7000000-0000-0000-0000-000000000002'::uuid)$$,
  'the cleaning type was swapped'
);

-- A cleaner who does not work for the company cannot be added; nothing else in the call is saved.
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 9, 'total_rate', 10, 'notes', null,
      'cleaner_ids', jsonb_build_array('e1000000-0000-0000-0000-00000000000c'),
      'contact_id', 'd2000000-0000-0000-0000-000000000001', 'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '23503', 'Some cleaners do not work for this company. Remove them and try again.',
  'a cleaner of no company is refused'
);
select is(
  (select hours from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001'),
  4,
  'the refused save changed nothing'
);

-- The contact and property must be the client's.
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 2, 'total_rate', 10, 'cleaner_ids', '[]'::jsonb,
      'contact_id', 'd2000000-0000-0000-0000-000000000003',
      'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '23503', null, 'a contact of another client is refused'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 2, 'total_rate', 10, 'cleaner_ids', '[]'::jsonb,
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000003'))$$,
  '23503', null, 'a property of another client is refused'
);

-- Input limits. The contact is required.
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 2, 'total_rate', 10, 'cleaner_ids', '[]'::jsonb,
      'contact_id', null, 'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '22023', 'Choose the contact', 'no contact is refused'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 25, 'total_rate', 10, 'cleaner_ids', '[]'::jsonb,
      'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '22023', 'Hours must be a whole number from 1 to 24', 'hours above 24 are refused'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 2, 'total_rate', 10, 'pets', repeat('x', 501), 'cleaner_ids', '[]'::jsonb,
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '22023', 'Pets can be at most 500 characters', 'pets above 500 characters are refused'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', '[]'::jsonb,
      'hours', 2, 'total_rate', 10, 'cleaner_ids', '[]'::jsonb,
      'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '22023', 'Choose at least one cleaning type', 'no cleaning type is refused'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-0000000000ff', '{}'::jsonb)$$,
  '23503', 'That cleaning job no longer exists', 'a missing job is refused'
);

-- Ben leaves the company; he stays on the job when the job is saved again with him still chosen.
reset role;
delete from public.company_cleaners where cleaner_id = 'e1000000-0000-0000-0000-00000000000b';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-02-01T15:30:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000002',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000002'),
      'hours', 4, 'total_rate', 75.5,
      'cleaner_ids', jsonb_build_array('e1000000-0000-0000-0000-00000000000b'),
      'contact_id', 'd2000000-0000-0000-0000-000000000002',
      'property_id', 'c6000000-0000-0000-0000-000000000002'))$$,
  'a cleaner already on the job stays after leaving the company'
);

select * from finish();
rollback;
