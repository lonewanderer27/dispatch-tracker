-- pgTAP: save_client and delete_client. Access, create and update with preferred cleaners, the
-- duplicate-name check, all-or-nothing on a rejected link, and delete with and without jobs.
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
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give Alice the User role and Carol the Admin role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixtures, inserted as the table owner (bypasses RLS).
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000002', 'Test Co 2');
insert into public.cleaners (id, first_name, last_name) values
  ('e1000000-0000-0000-0000-00000000000a', 'Amy', 'In'),
  ('e1000000-0000-0000-0000-00000000000b', 'Ben', 'In'),
  ('e1000000-0000-0000-0000-00000000000c', 'Cal', 'Out');
insert into public.company_cleaners (cleaner_id, company_id) values
  ('e1000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001'),
  ('e1000000-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000001'),
  ('e1000000-0000-0000-0000-00000000000c', 'c0000000-0000-0000-0000-000000000002');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-00000000000e', 'c0000000-0000-0000-0000-000000000001', 'Existing');
insert into public.contacts (client_id, first_name, last_name, contact_no) values
  ('d1000000-0000-0000-0000-00000000000e', 'Kim', 'Lane', '780-555-0199');

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.save_client('c0000000-0000-0000-0000-000000000001', 'Anon', '{}'::uuid[], null)$$,
  '42501', null, 'anon cannot execute save_client'
);
reset role;

-- Act as Alice (User): no clients permission.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.save_client('c0000000-0000-0000-0000-000000000001', 'Nope', '{}'::uuid[], null)$$,
  '42501', null, 'a User cannot create a client'
);
select throws_ok(
  $$select public.delete_client('d1000000-0000-0000-0000-00000000000e')$$,
  '42501', null, 'a User cannot delete a client'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select lives_ok(
  $$select public.save_client('c0000000-0000-0000-0000-000000000001', 'New Client',
      array['e1000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000b']::uuid[], null)$$,
  'an Admin creates a client with two preferred cleaners of its company'
);
select is(
  (select count(*) from public.preferred_cleaners pc
     join public.clients cl on cl.id = pc.client_id
    where cl.name = 'New Client'),
  2::bigint,
  'the new client has its two preferred cleaners'
);

select throws_ok(
  $$select public.save_client('c0000000-0000-0000-0000-000000000001', '  new client ', '{}'::uuid[], null)$$,
  '23505', null, 'a second client with the same name in the company is refused'
);
select is(
  (select count(*) from public.clients where lower(btrim(name)) = 'new client'),
  1::bigint,
  'the refused duplicate was not saved'
);

-- A cleaner of the other company cannot be added; the rename in the same call is rolled back too.
select throws_ok(
  $$select public.save_client('c0000000-0000-0000-0000-000000000001',
      'Renamed', array['e1000000-0000-0000-0000-00000000000c']::uuid[], 'd1000000-0000-0000-0000-00000000000e')$$,
  '23503', null, 'a cleaner of another company cannot be added as a preferred cleaner'
);
select is(
  (select name from public.clients where id = 'd1000000-0000-0000-0000-00000000000e'),
  'Existing',
  'the rejected save left the name unchanged'
);

-- Update: keep A, drop nothing else; the set becomes exactly the chosen one.
select lives_ok(
  $$select public.save_client('c0000000-0000-0000-0000-000000000001',
      'Existing Renamed', array['e1000000-0000-0000-0000-00000000000a']::uuid[], 'd1000000-0000-0000-0000-00000000000e')$$,
  'an Admin renames a client and sets its preferred cleaners'
);
select is(
  (select count(*) from public.preferred_cleaners where client_id = 'd1000000-0000-0000-0000-00000000000e'),
  1::bigint,
  'the update leaves exactly the chosen preferred cleaner'
);

-- A link saved before (for a cleaner no longer in the company) is kept when the form is saved.
reset role;
insert into public.preferred_cleaners (client_id, cleaner_id) values
  ('d1000000-0000-0000-0000-00000000000e', 'e1000000-0000-0000-0000-00000000000c');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.save_client('c0000000-0000-0000-0000-000000000001',
      'Existing Renamed', array['e1000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-00000000000c']::uuid[], 'd1000000-0000-0000-0000-00000000000e')$$,
  'a saved cleaner outside the company is kept when the form is saved again'
);

-- Delete: a client with cleaning jobs is refused.
reset role;
with p as (
  insert into public.properties (client_id, property_type_id, address_line_1, city, province_state,
      postal_code, country_code)
    values ('d1000000-0000-0000-0000-00000000000e',
      (select id from public.property_types order by name limit 1),
      '1 Test St', 'Testville', 'AB', 'T0T 0T0', 'CA')
    returning id
)
insert into public.cleaning_jobs (id, schedule, client_id, property_id, hours, cleaners_needed, total_rate)
select 'f1000000-0000-0000-0000-000000000001', now(), 'd1000000-0000-0000-0000-00000000000e', p.id, 2, 1, 50
  from p;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select throws_ok(
  $$select public.delete_client('d1000000-0000-0000-0000-00000000000e')$$,
  '23503', 'This client has cleaning jobs, so it cannot be deleted',
  'a client with cleaning jobs is not deleted'
);
select throws_ok(
  $$select public.delete_client('d1000000-0000-0000-0000-0000000000ff')$$,
  '23503', 'That client no longer exists', 'deleting an unknown client says so'
);
reset role;

-- With the job gone, the client is deleted with its contacts and preferred cleaners.
delete from public.cleaning_jobs where id = 'f1000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.delete_client('d1000000-0000-0000-0000-00000000000e')$$,
  'an Admin deletes a client with no jobs'
);
reset role;
select is(
  (select count(*) from public.contacts where client_id = 'd1000000-0000-0000-0000-00000000000e'),
  0::bigint,
  'the deleted client took its contacts'
);
select is(
  (select count(*) from public.preferred_cleaners where client_id = 'd1000000-0000-0000-0000-00000000000e'),
  0::bigint,
  'the deleted client took its preferred cleaners'
);

select * from finish();
rollback;
