-- pgTAP: create_cleaning_job. Existing and new clients, optional cleaners, validation, access and
-- all-or-nothing.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(49);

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

-- A sign-up has no role (0040). Give Alice the User role and Carol the Admin role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000003' where id = 'dddddddd-0000-0000-0000-00000000000d';

-- Fixture rows, inserted as the table owner (bypasses RLS).
insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'Test Co'),
  ('c0000000-0000-0000-0000-000000000002', 'Test Co 2');
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Existing Client'),
  ('c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'Other Client');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('c4000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'Pat', 'Lee', '555-0101'),
  ('c4000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000002', 'Sam', 'Roe', '555-0102');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA'),
  ('c6000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000002', 'c5000000-0000-0000-0000-000000000001', '2 Other Rd', 'Calgary', 'AB', 'T2P 1A1', 'CA');
insert into public.cleaning_types (id, name) values
  ('c7000000-0000-0000-0000-000000000001', 'Test Type A'),
  ('c7000000-0000-0000-0000-000000000002', 'Test Type B');
insert into public.cleaners (id, first_name, last_name) values
  ('c2000000-0000-0000-0000-000000000001', 'Zed', 'Adams'),
  ('c2000000-0000-0000-0000-000000000002', 'Amy', 'Brown'),
  ('c2000000-0000-0000-0000-000000000003', 'Cy', 'Cole');
-- Zed and Amy work for Test Co; Cy works only for Test Co 2.
insert into public.company_cleaners (cleaner_id, company_id) values
  ('c2000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('c2000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001'),
  ('c2000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000002');

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.create_cleaning_job('{}'::jsonb)$$,
  '42501',
  null,
  'anon cannot execute create_cleaning_job'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- Existing client, two cleaning types, two cleaners.
select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-01T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001", "c7000000-0000-0000-0000-000000000002"],
    "hours": 3, "total_rate": 150, "notes": "case existing",
    "cleaner_ids": ["c2000000-0000-0000-0000-000000000001", "c2000000-0000-0000-0000-000000000002"],
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  'an Admin can create a job for an existing client'
);

-- No cleaners at all: the job is still created.
select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-02T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case no cleaners",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  'a job can be created with no cleaners'
);

-- New client, with a lower case country code and a blank second address line.
select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-03T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 4, "total_rate": 200, "notes": "case new client",
    "cleaner_ids": ["c2000000-0000-0000-0000-000000000001"],
    "client": {"name": "Brand New Client"},
    "contact": {"first_name": "Nia", "last_name": "Fox", "contact_no": "555-0199"},
    "property": {"property_type_id": "c5000000-0000-0000-0000-000000000001", "sqft": 1200,
      "address_line_1": "9 New St", "address_line_2": null, "city": "Edmonton",
      "province_state": "AB", "postal_code": "T5J 0N3", "country_code": "ca",
      "parking_instructions": null}
  }'::jsonb)$$,
  'an Admin can create a job for a new client'
);

-- Invalid input and mismatches.
select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-04T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case wrong contact",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000002"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '23503',
  null,
  'a contact of another client is rejected'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-04T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000002",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case wrong company",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '23503',
  null,
  'a client that belongs to another company is rejected'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-04T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 0, "total_rate": 80, "notes": "case zero hours",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '22023',
  null,
  'zero estimated hours are rejected'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-04T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": [],
    "hours": 2, "total_rate": 80, "notes": "case no types",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '22023',
  null,
  'a job with no cleaning type is rejected'
);

-- A property type that does not exist fails the whole call, after the new client and its contact
-- were already inserted.
select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-05T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case rollback",
    "cleaner_ids": ["c2000000-0000-0000-0000-000000000001"],
    "client": {"name": "Rollback Client"},
    "contact": {"first_name": "Rob", "last_name": "Back", "contact_no": "555-0100"},
    "property": {"property_type_id": "99999999-9999-9999-9999-999999999999", "sqft": 900,
      "address_line_1": "5 Back St", "address_line_2": null, "city": "Edmonton",
      "province_state": "AB", "postal_code": "T5J 0N3", "country_code": "CA",
      "parking_instructions": null}
  }'::jsonb)$$,
  '23503',
  null,
  'an unknown property type is rejected'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-05T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case other company cleaner",
    "cleaner_ids": ["c2000000-0000-0000-0000-000000000003"],
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '23503',
  null,
  'a cleaner who works for another company is rejected'
);

-- An existing client can get a new contact and a new property in the same call (0046).
select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-06T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case new contact",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"first_name": "Nia", "last_name": "Fox", "contact_no": "555-0199"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  'an Admin can add a new contact under an existing client'
);

select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-07T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case new property",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"property_type_id": "c5000000-0000-0000-0000-000000000001", "sqft": 800,
      "address_line_1": "44 Side St", "address_line_2": null, "city": "Edmonton",
      "province_state": "AB", "postal_code": "T5J 0N3", "country_code": "CA",
      "parking_instructions": null}
  }'::jsonb)$$,
  'an Admin can add a new property under an existing client'
);

select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-07T17:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case new property no sqft",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"property_type_id": "c5000000-0000-0000-0000-000000000001", "sqft": null,
      "address_line_1": "45 Side St", "address_line_2": null, "city": "Edmonton",
      "province_state": "AB", "postal_code": "T5J 0N3", "country_code": "CA",
      "parking_instructions": null}
  }'::jsonb)$$,
  'a new property without square feet is accepted'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-08T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case blank contact",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"first_name": " ", "last_name": "Fox", "contact_no": "555-0199"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '22023',
  null,
  'a new contact needs a name and a number'
);

-- Duplicates: a client name, or a contact with the same name and number, that already exists is
-- refused. A contact with the same name and a different number is allowed.
select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case dup client",
    "client": {"name": "  brand NEW client "},
    "contact": {"first_name": "Dan", "last_name": "Dup", "contact_no": "555-0300"},
    "property": {"property_type_id": "c5000000-0000-0000-0000-000000000001", "sqft": 900,
      "address_line_1": "7 Dup St", "address_line_2": null, "city": "Edmonton",
      "province_state": "AB", "postal_code": "T5J 0N3", "country_code": "CA", "parking_instructions": null}
  }'::jsonb)$$,
  '23505',
  null,
  'a client name that already exists in the company is refused, ignoring case and spaces'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case dup contact",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"first_name": "pat", "last_name": "LEE", "contact_no": "555-0101"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '23505',
  null,
  'a contact with the same name and number as one of the client is refused'
);

select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T17:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case same name other number",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"first_name": "Pat", "last_name": "Lee", "contact_no": "555-0999"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  'a contact with the same name and a different number is allowed'
);

-- Other refusals with plain messages.
select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case contact id on new client",
    "client": {"name": "Contact Id Client"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '23503',
  null,
  'a contact of another client cannot be used with a new client'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["99999999-9999-9999-9999-999999999998"],
    "hours": 2, "total_rate": 80, "notes": "case unknown type",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '23503',
  null,
  'an unknown cleaning type is refused'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T16:00:00.000Z",
    "company_id": "not-a-uuid",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case bad id",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '22P02',
  null,
  'a value that is not an id is refused'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 25, "total_rate": 80, "notes": "case too many hours",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '22023',
  null,
  'more than 24 estimated hours is refused'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2.5, "total_rate": 80, "notes": "case fractional hours",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '22023',
  null,
  'fractional estimated hours are refused'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 100000000, "notes": "case rate too big",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '22023',
  null,
  'a total rate above 99999999.99 is refused'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case new property no address",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"property_type_id": "c5000000-0000-0000-0000-000000000001", "sqft": 900,
      "address_line_1": " ", "address_line_2": null, "city": "Edmonton",
      "province_state": "AB", "postal_code": "T5J 0N3", "country_code": "CA", "parking_instructions": null}
  }'::jsonb)$$,
  '22023',
  null,
  'a new property under an existing client needs an address'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case negative sqft",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"property_type_id": "c5000000-0000-0000-0000-000000000001", "sqft": -5,
      "address_line_1": "8 Neg St", "address_line_2": null, "city": "Edmonton",
      "province_state": "AB", "postal_code": "T5J 0N3", "country_code": "CA", "parking_instructions": null}
  }'::jsonb)$$,
  '22023',
  null,
  'negative square feet are refused'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case other clients property",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000002"}
  }'::jsonb)$$,
  '23503',
  null,
  'a property of another client is refused'
);

-- The same cleaner twice is saved once.
select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-09T18:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case duplicate cleaners",
    "cleaner_ids": ["c2000000-0000-0000-0000-000000000001", "c2000000-0000-0000-0000-000000000001"],
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  'a cleaner listed twice is assigned once'
);
reset role;

-- The new contact and property are stored under the existing client, and the jobs use them.
select is(
  (select count(*) from public.contacts
    where client_id = 'c1000000-0000-0000-0000-000000000001'
      and first_name = 'Nia' and last_name = 'Fox' and contact_no = '555-0199'),
  1::bigint,
  'the new contact is stored under the existing client'
);

select is(
  (select count(*) from public.cleaning_jobs j
     join public.contacts c on c.id = j.contact_id
    where j.description = 'case new contact' and c.client_id = 'c1000000-0000-0000-0000-000000000001'),
  1::bigint,
  'the job uses the new contact'
);

select is(
  (select count(*) from public.properties
    where client_id = 'c1000000-0000-0000-0000-000000000001' and address_line_1 = '44 Side St'),
  1::bigint,
  'the new property is stored under the existing client'
);

select is(
  (select count(*) from public.properties
    where client_id = 'c1000000-0000-0000-0000-000000000001' and address_line_1 = '45 Side St'
      and sqft is null),
  1::bigint,
  'a new property without square feet is stored with null sqft'
);

select is(
  (select count(*) from public.cleaning_jobs j
     join public.properties p on p.id = j.property_id
    where j.description = 'case new property' and p.client_id = 'c1000000-0000-0000-0000-000000000001'),
  1::bigint,
  'the job uses the new property'
);

-- What the three good calls stored.
select is(
  (select count(*) from public.cleaning_jobs
    where description = 'case existing'
      and client_id = 'c1000000-0000-0000-0000-000000000001'
      and contact_id = 'c4000000-0000-0000-0000-000000000001'
      and property_id = 'c6000000-0000-0000-0000-000000000001'
      and hours = 3 and total_rate = 150 and cleaners_needed = 2
      and schedule = '2026-12-01 16:00:00+00'),
  1::bigint,
  'the existing client job stores the client, contact, property, hours, total_rate and cleaner count'
);

select is(
  (select count(*) from public.cleaning_job_assignments a
     join public.cleaning_jobs j on j.id = a.cleaning_job_id
    where j.description = 'case existing'),
  2::bigint,
  'the two cleaners are assigned'
);

select is(
  (select count(*) from public.cleaning_job_cleaning_types t
     join public.cleaning_jobs j on j.id = t.cleaning_job_id
    where j.description = 'case existing'),
  2::bigint,
  'both cleaning types are saved'
);

select is(
  (select cleaners_needed from public.cleaning_jobs where description = 'case no cleaners'),
  1,
  'a job with no cleaners still needs 1 cleaner'
);

select is(
  (select count(*) from public.cleaning_job_assignments a
     join public.cleaning_jobs j on j.id = a.cleaning_job_id
    where j.description = 'case no cleaners'),
  0::bigint,
  'a job with no cleaners has no assignments'
);

select is(
  (select count(*) from public.clients
    where name = 'Brand New Client' and company_id = 'c0000000-0000-0000-0000-000000000001'),
  1::bigint,
  'the new client is created under the chosen company'
);

select is(
  (select count(*) from public.contacts c
     join public.clients cl on cl.id = c.client_id
    where cl.name = 'Brand New Client' and c.first_name = 'Nia' and c.contact_no = '555-0199'),
  1::bigint,
  'the new client has its contact'
);

select is(
  (select count(*) from public.properties p
     join public.clients cl on cl.id = p.client_id
    where cl.name = 'Brand New Client' and p.address_line_1 = '9 New St'
      and p.country_code = 'CA' and p.address_line_2 is null and p.sqft = 1200),
  1::bigint,
  'the new client has its property, with the country code in capitals'
);

select is(
  (select count(*) from public.cleaning_jobs j
     join public.clients cl on cl.id = j.client_id
     join public.contacts c on c.id = j.contact_id and c.client_id = cl.id
     join public.properties p on p.id = j.property_id and p.client_id = cl.id
    where j.description = 'case new client' and cl.name = 'Brand New Client'),
  1::bigint,
  'the new client job is linked to the new client, contact and property'
);

-- The failed call left nothing behind.
select is(
  (select count(*) from public.clients where name = 'Rollback Client')
    + (select count(*) from public.cleaning_jobs where description = 'case rollback'),
  0::bigint,
  'a failed call saves no client and no job'
);

-- Act as Alice (User): RLS refuses the insert.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-06T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case user",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '42501',
  null,
  'a User cannot create a job through the function'
);

-- A User is refused before any client is created, even for a new client.
select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-06T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case user new client",
    "client": {"name": "User New Client"},
    "contact": {"first_name": "Uma", "last_name": "New", "contact_no": "555-0400"},
    "property": {"property_type_id": "c5000000-0000-0000-0000-000000000001", "sqft": 900,
      "address_line_1": "3 User St", "address_line_2": null, "city": "Edmonton",
      "province_state": "AB", "postal_code": "T5J 0N3", "country_code": "CA", "parking_instructions": null}
  }'::jsonb)$$,
  '42501',
  null,
  'a User is refused for a new client too'
);
reset role;

select is(
  (select count(*) from public.cleaning_jobs where description = 'case user'),
  0::bigint,
  'the refused User call saved no job'
);

select is(
  (select count(*) from public.clients where name = 'User New Client'),
  0::bigint,
  'the refused User call saved no client'
);

-- A Super Admin can create a job.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-00000000000d', true);
select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-10T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "hours": 2, "total_rate": 80, "notes": "case super admin",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  'a Super Admin can create a job'
);
reset role;

select is(
  (select count(*) from public.cleaning_jobs where description = 'case super admin'),
  1::bigint,
  'the Super Admin job is saved'
);

select is(
  (select count(*) from public.cleaning_job_assignments a
     join public.cleaning_jobs j on j.id = a.cleaning_job_id
    where j.description = 'case duplicate cleaners'),
  1::bigint,
  'the cleaner listed twice is saved once'
);

select * from finish();
rollback;
