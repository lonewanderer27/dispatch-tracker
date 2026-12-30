-- pgTAP: cleaning_job_updates status tracking, RLS, triggers, constraints (T3C-B120).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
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
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000003'
  where id = 'dddddddd-0000-0000-0000-00000000000d';

-- Fixture rows, inserted as the table owner (bypasses RLS).
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');
insert into public.contacts (id, client_id, first_name, last_name, contact_no)
values ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'Pat', 'Lee', '555-0100');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code)
values ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Testville', 'AB', 'T5A0A1', 'CA');
insert into public.cleaning_types (id, name) values ('c7000000-0000-0000-0000-000000000001', 'Status History Test Type');

-- 1-3: schema, RLS enabled, anon denied.
select ok(
  not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'cleaning_job_updates' and column_name = 'description'
  ),
  'description column was removed from cleaning_job_updates'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.cleaning_job_updates'::regclass),
  'cleaning_job_updates has RLS enabled'
);
set local role anon;
select throws_ok(
  $$select count(*) from public.cleaning_job_updates$$,
  '42501',
  null,
  'anon is denied select on cleaning_job_updates'
);
reset role;

-- 4-9: Act as Carol (Admin): INSERT on cleaning_jobs records null -> Booked with Carol as changed_by;
-- set_cleaning_job_status records Booked -> Confirmed; direct client writes are denied.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select lives_ok(
  $$insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, hours, cleaners_needed, total_rate)
    values (
      'c3000000-0000-0000-0000-000000000001',
      '2026-12-28 09:00:00+00',
      'c1000000-0000-0000-0000-000000000001',
      'c6000000-0000-0000-0000-000000000001',
      'c2000000-0000-0000-0000-000000000001',
      2, 1, 50.00
    )$$,
  'Admin can insert a cleaning job'
);
select is(
  (select (old_status_id is null, new_status_id, changed_by)::text
     from public.cleaning_job_updates
    where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001'),
  '(t,10000000-0000-0000-0000-000000000001,cccccccc-0000-0000-0000-00000000000c)',
  'initial cleaning_job_updates row captures null -> Booked and Carol as changed_by'
);
select lives_ok(
  $$select public.set_cleaning_job_status(
      'c3000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000002'
    )$$,
  'Admin transitions job from Booked to Confirmed'
);
select throws_ok(
  $$insert into public.cleaning_job_updates (cleaning_job_id, new_status_id)
    values ('c3000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003')$$,
  '42501',
  null,
  'Admin cannot insert directly into cleaning_job_updates'
);
select throws_ok(
  $$update public.cleaning_job_updates set old_status_id = null$$,
  '42501',
  null,
  'Admin cannot update cleaning_job_updates directly'
);
select throws_ok(
  $$delete from public.cleaning_job_updates$$,
  '42501',
  null,
  'Admin cannot delete from cleaning_job_updates directly'
);
reset role;

-- 10-13: Act as Sam (Super Admin): update_cleaning_job without status change adds no row; status change records Sam.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-00000000000d', true);

select lives_ok(
  $$select public.update_cleaning_job(
      'c3000000-0000-0000-0000-000000000001',
      jsonb_build_object(
        'schedule', '2026-12-28T09:00:00Z',
        'cleaning_status_id', '10000000-0000-0000-0000-000000000002',
        'cleaning_type_ids', array['c7000000-0000-0000-0000-000000000001'],
        'hours', 2,
        'total_rate', 60,
        'contact_id', 'c2000000-0000-0000-0000-000000000001',
        'property_id', 'c6000000-0000-0000-0000-000000000001',
        'notes', 'Unchanged status'
      )
    )$$,
  'update_cleaning_job with same status succeeds'
);
select is(
  (select count(*) from public.cleaning_job_updates where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001'),
  2::bigint,
  'unchanged status does not add a duplicate cleaning_job_updates row'
);
select lives_ok(
  $$select public.update_cleaning_job(
      'c3000000-0000-0000-0000-000000000001',
      jsonb_build_object(
        'schedule', '2026-12-28T09:00:00Z',
        'cleaning_status_id', '10000000-0000-0000-0000-000000000004',
        'cleaning_type_ids', array['c7000000-0000-0000-0000-000000000001'],
        'hours', 2,
        'total_rate', 60,
        'contact_id', 'c2000000-0000-0000-0000-000000000001',
        'property_id', 'c6000000-0000-0000-0000-000000000001'
      )
    )$$,
  'Super Admin updates status to Done'
);
select is(
  (select (old_status_id, new_status_id, changed_by)::text
     from public.cleaning_job_updates
    where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001'
      and old_status_id = '10000000-0000-0000-0000-000000000002'
      and new_status_id = '10000000-0000-0000-0000-000000000004'),
  '(10000000-0000-0000-0000-000000000002,10000000-0000-0000-0000-000000000004,dddddddd-0000-0000-0000-00000000000d)',
  'latest cleaning_job_updates row records Confirmed -> Done and Sam as changed_by'
);
reset role;

-- 14-15: Act as Alice (User): can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select count(*) from public.cleaning_job_updates where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001'),
  3::bigint,
  'a User can read cleaning_job_updates'
);
select throws_ok(
  $$insert into public.cleaning_job_updates (cleaning_job_id, new_status_id)
    values ('c3000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003')$$,
  '42501',
  null,
  'a User cannot insert into cleaning_job_updates'
);
reset role;

-- 16-17: Constraints and cascade delete (as owner).
select throws_ok(
  $$insert into public.cleaning_job_updates (cleaning_job_id, old_status_id, new_status_id)
    values ('c3000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001')$$,
  '23514',
  null,
  'old_status_id and new_status_id must differ'
);

delete from public.cleaning_jobs where id = 'c3000000-0000-0000-0000-000000000001';
select is(
  (select count(*) from public.cleaning_job_updates where cleaning_job_id = 'c3000000-0000-0000-0000-000000000001'),
  0::bigint,
  'deleting a job deletes its cleaning_job_updates'
);

select * from finish();
rollback;
