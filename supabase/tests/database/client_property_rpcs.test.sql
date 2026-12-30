-- pgTAP: get_client_properties, create_client_property, update_client_property and
-- delete_client_property. Access, ordering, the one-line address, validation, and delete with and
-- without cleaning jobs.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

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

-- Fixtures, inserted as the table owner (bypasses RLS). Client E has p1 ("2 B St") and p2 ("1 A St");
-- client F has p3. A cleaning job uses p1.
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-00000000000e', 'c0000000-0000-0000-0000-000000000001', 'Client E'),
  ('d1000000-0000-0000-0000-00000000000f', 'c0000000-0000-0000-0000-000000000001', 'Client F');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state,
    postal_code, country_code)
select v.id::uuid, v.client_id::uuid, (select id from public.property_types order by name limit 1),
       v.address, 'Testville', 'AB', 'T0T 0T0', 'CA'
  from (values
    ('b2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-00000000000e', '2 B St'),
    ('b2000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-00000000000e', '1 A St'),
    ('b2000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-00000000000f', '9 Z St')
  ) as v(id, client_id, address);
insert into public.cleaning_jobs (id, schedule, client_id, property_id, hours, cleaners_needed, total_rate)
values ('f1000000-0000-0000-0000-000000000001', now(), 'd1000000-0000-0000-0000-00000000000e',
        'b2000000-0000-0000-0000-000000000001', 2, 1, 50);

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select * from public.get_client_properties(array['d1000000-0000-0000-0000-00000000000e']::uuid[])$$,
  '42501', null, 'anon cannot execute get_client_properties'
);
reset role;

-- Act as Alice (User): reads only.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select count(*) from public.get_client_properties(array['d1000000-0000-0000-0000-00000000000e']::uuid[])),
  2::bigint,
  'a User reads the properties of a client'
);
select throws_ok(
  $$select public.create_client_property('d1000000-0000-0000-0000-00000000000e',
      (select id from public.property_types order by name limit 1), '3 C St', 'Testville', 'AB', 'T0T 0T0', 'CA')$$,
  '42501', null, 'a User cannot add a property'
);
select throws_ok(
  $$select public.update_client_property('b2000000-0000-0000-0000-000000000002',
      (select id from public.property_types order by name limit 1), '1 A St', 'Newtown', 'AB', 'T0T 0T0', 'CA')$$,
  '42501', null, 'a User cannot change a property'
);
select throws_ok(
  $$select public.delete_client_property('b2000000-0000-0000-0000-000000000003')$$,
  '42501', null, 'a User cannot delete a property'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select is(
  (select address_line_1 from public.get_client_properties(array['d1000000-0000-0000-0000-00000000000e']::uuid[]) limit 1),
  '1 A St',
  'the first property of a client is the first by address'
);
select is(
  (select summary_address from public.get_client_properties(array['d1000000-0000-0000-0000-00000000000e']::uuid[]) limit 1),
  '1 A St, Testville, AB, T0T 0T0, CA',
  'summary_address is the one-line address the Cleaning Jobs list shows'
);
select is(
  (select count(*) from public.get_client_properties(
     array['d1000000-0000-0000-0000-00000000000e', 'd1000000-0000-0000-0000-00000000000f']::uuid[])),
  3::bigint,
  'several clients are read in one call'
);
select is(
  (select count(*) from public.get_client_properties('{}'::uuid[])),
  0::bigint,
  'an empty list of clients returns no properties'
);

select lives_ok(
  $$select public.create_client_property('d1000000-0000-0000-0000-00000000000e',
      (select id from public.property_types order by name limit 1), '3 C St', 'Testville', 'AB', 'T0T 0T0', 'ca', 900)$$,
  'an Admin adds a property'
);
select is(
  (select country_code from public.properties where address_line_1 = '3 C St'),
  'CA',
  'the new property is stored with an upper case country code'
);
select throws_ok(
  $$select public.create_client_property('d1000000-0000-0000-0000-00000000000e',
      (select id from public.property_types order by name limit 1), '  ', 'Testville', 'AB', 'T0T 0T0', 'CA')$$,
  '22004', 'Address line 1 is required', 'a blank address line 1 is refused'
);
select throws_ok(
  $$select public.create_client_property('d1000000-0000-0000-0000-00000000000e',
      (select id from public.property_types order by name limit 1), '4 D St', 'Testville', 'AB', 'T0T 0T0', 'CAN')$$,
  '22023', 'Use the 2 letter country code, for example CA', 'a 3 letter country code is refused'
);
select throws_ok(
  $$select public.create_client_property('d1000000-0000-0000-0000-0000000000ff',
      (select id from public.property_types order by name limit 1), '5 E St', 'Testville', 'AB', 'T0T 0T0', 'CA')$$,
  '23503', 'That client no longer exists', 'a property for an unknown client is refused'
);

select lives_ok(
  $$select public.update_client_property('b2000000-0000-0000-0000-000000000002',
      (select id from public.property_types order by name limit 1), '1 A St', 'Newtown', 'AB', 'T0T 0T0', 'CA')$$,
  'an Admin changes a property'
);
select is(
  (select city from public.properties where id = 'b2000000-0000-0000-0000-000000000002'),
  'Newtown',
  'the change is stored'
);
select throws_ok(
  $$select public.update_client_property('b2000000-0000-0000-0000-0000000000ff',
      (select id from public.property_types order by name limit 1), '1 A St', 'Newtown', 'AB', 'T0T 0T0', 'CA')$$,
  '23503', 'That property no longer exists', 'changing an unknown property says so'
);
select throws_ok(
  $$select public.update_client_property('b2000000-0000-0000-0000-000000000002',
      (select id from public.property_types order by name limit 1), '1 A St', ' ', 'AB', 'T0T 0T0', 'CA')$$,
  '22004', 'City is required', 'a blank city is refused'
);

select throws_ok(
  $$select public.delete_client_property('b2000000-0000-0000-0000-000000000001')$$,
  '23503', 'This property has cleaning jobs, so it cannot be deleted',
  'a property with cleaning jobs is not deleted'
);
select throws_ok(
  $$select public.delete_client_property('b2000000-0000-0000-0000-0000000000ff')$$,
  '23503', 'That property no longer exists', 'deleting an unknown property says so'
);
select lives_ok(
  $$select public.delete_client_property('b2000000-0000-0000-0000-000000000003')$$,
  'an Admin deletes a property no job uses'
);
reset role;
select is(
  (select count(*) from public.properties where id = 'b2000000-0000-0000-0000-000000000003'),
  0::bigint,
  'the deleted property is gone'
);

select * from finish();
rollback;
