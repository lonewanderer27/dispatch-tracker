-- pgTAP: save_company and save_company_billing_details (T3C-S65). Create and edit with the contact and
-- billing details, required fields, trimming and blank text stored as null, permissions, and one
-- transaction (a failed call changes nothing).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Alice is a User, Carol an Admin. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-7100-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sc-alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-7100-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sc-carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-7100-0000-0000-00000000000c';

-- A company to subcontract, inserted as the table owner. The trigger gives it a billing row.
insert into public.companies (id, name, email) values ('b9400000-0000-0000-0000-000000000002', 'Save Child Co', 'child@test.local');

-- 1-2: the functions exist.
select has_function('public', 'save_company', 'save_company exists');
select has_function('public', 'save_company_billing_details', 'save_company_billing_details exists');

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-7100-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-7100-0000-0000-00000000000c', true);

-- 3-6: create a company with its contact and billing details in one call.
select lives_ok(
  $$select public.save_company(
      p_name => 'Save Co', p_color_motif => 'red',
      p_email => 'hello@save.test.local', p_contact_no => '+1 780 555 0101',
      p_invoice_email => 'accounts@save.test.local', p_gst_percent => 10,
      p_address_line_1 => '1 Main Street', p_address_line_2 => 'Suite 1',
      p_city => 'Edmonton', p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA',
      p_billing_name => '  Save Co Inc.  ')$$,
  'an Admin can create a company with its contact and billing details'
);
select is(
  (select b.name from public.company_billing_details b
     join public.companies c on c.id = b.company_id where c.name = 'Save Co'),
  'Save Co Inc.',
  'the billing name is saved trimmed'
);
select is(
  (select count(*) from public.companies where name = 'Save Co'),
  1::bigint,
  'the company is created once'
);
select is(
  (select b.invoice_email from public.company_billing_details b
     join public.companies c on c.id = b.company_id where c.name = 'Save Co'),
  'accounts@save.test.local',
  'the billing details are saved with the company'
);
select is(
  (select email from public.companies where name = 'Save Co'),
  'hello@save.test.local',
  'the contact email is saved on the company'
);

-- 7-10: an edit with padded text, a blank contact number and address line 2 left out.
select lives_ok(
  $$select public.save_company(
      p_company_id => (select id from public.companies where name = 'Save Co'),
      p_name => 'Save Co Renamed', p_color_motif => 'blue',
      p_email => 'hello@save.test.local', p_contact_no => '   ',
      p_invoice_email => 'accounts@save.test.local', p_gst_percent => 10,
      p_address_line_1 => '1 Main Street', p_city => '  Edmonton  ',
      p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA')$$,
  'an Admin can edit the company and its details'
);
select is(
  (select b.city from public.company_billing_details b
     join public.companies c on c.id = b.company_id where c.name = 'Save Co Renamed'),
  'Edmonton',
  'padded text is stored trimmed'
);
select is(
  (select b.address_line_2 from public.company_billing_details b
     join public.companies c on c.id = b.company_id where c.name = 'Save Co Renamed'),
  null::text,
  'an address line left out is cleared'
);
select is(
  (select b.name from public.company_billing_details b
     join public.companies c on c.id = b.company_id where c.name = 'Save Co Renamed'),
  null::text,
  'a billing name left out is cleared'
);
select is(
  (select contact_no from public.companies where name = 'Save Co Renamed'),
  null::text,
  'a blank contact number is stored as null'
);

-- 11-12: the required fields are enforced.
select throws_ok(
  $$select public.save_company(
      p_company_id => (select id from public.companies where name = 'Save Co Renamed'),
      p_name => 'Save Co Renamed', p_color_motif => 'blue', p_email => 'hello@save.test.local',
      p_invoice_email => 'accounts@save.test.local', p_gst_percent => 10,
      p_address_line_1 => '1 Main Street', p_city => '   ',
      p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA')$$,
  '22004',
  null,
  'the city is required'
);
select throws_ok(
  $$select public.save_company(
      p_company_id => (select id from public.companies where name = 'Save Co Renamed'),
      p_name => 'Save Co Renamed', p_color_motif => 'blue', p_email => '   ',
      p_invoice_email => 'accounts@save.test.local', p_gst_percent => 10,
      p_address_line_1 => '1 Main Street', p_city => 'Edmonton',
      p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA')$$,
  '22004',
  null,
  'the company email is required'
);

-- 13-14: link a subcontractor in the same call.
select lives_ok(
  $$select public.save_company(
      p_company_id => (select id from public.companies where name = 'Save Co Renamed'),
      p_name => 'Save Co Renamed', p_color_motif => 'blue', p_email => 'hello@save.test.local',
      p_invoice_email => 'accounts@save.test.local', p_gst_percent => 10,
      p_address_line_1 => '1 Main Street', p_city => 'Edmonton',
      p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA',
      p_subcontractor_ids => array['b9400000-0000-0000-0000-000000000002']::uuid[])$$,
  'an Admin can save the company and link a subcontractor in one call'
);
select is(
  (select company_id from public.company_subcontractors where subcontractor_id = 'b9400000-0000-0000-0000-000000000002'),
  (select id from public.companies where name = 'Save Co Renamed'),
  'the subcontractor now works for the company'
);

-- 15-17: a failing subcontractor list rolls back the whole call: the name, the contact and the billing.
select throws_ok(
  $$select public.save_company(
      p_company_id => (select id from public.companies where name = 'Save Co Renamed'),
      p_name => 'Should Not Stick', p_color_motif => 'red', p_email => 'changed@save.test.local',
      p_invoice_email => 'changed@save.test.local', p_gst_percent => 10,
      p_address_line_1 => '9 Other Road', p_city => 'Calgary',
      p_province_state => 'AB', p_postal_code => 'T2P 0B2', p_country_code => 'CA',
      p_subcontractor_ids => array[(select id from public.companies where name = 'Save Co Renamed')]::uuid[])$$,
  '23514',
  null,
  'a company cannot be its own subcontractor'
);
select is(
  (select count(*) from public.companies where name = 'Save Co Renamed'),
  1::bigint,
  'a failed call leaves the name as it was'
);
select is(
  (select b.invoice_email from public.company_billing_details b
     join public.companies c on c.id = b.company_id where c.name = 'Save Co Renamed'),
  'accounts@save.test.local',
  'a failed call leaves the billing details as they were'
);

-- 18: switching a parent company to work for another fails if subcontractors are still non-empty.
select throws_ok(
  $$select public.save_company(
      p_company_id => (select id from public.companies where name = 'Save Co Renamed'),
      p_name => 'Save Co Renamed', p_color_motif => 'blue', p_email => 'hello@save.test.local',
      p_works_for_company_ids => array['b9400000-0000-0000-0000-000000000002']::uuid[],
      p_invoice_email => 'accounts@save.test.local', p_gst_percent => 10,
      p_address_line_1 => '1 Main Street', p_city => 'Edmonton',
      p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA')$$,
  '23514',
  null,
  'a company with subcontractors cannot be assigned parents without clearing subcontractors'
);

-- 19: creating a subcontractor that works for two parents works in one call.
select lives_ok(
  $$select public.save_company(
      p_name => 'Multi Sub Co', p_color_motif => 'green',
      p_works_for_company_ids => array[
        (select id from public.companies where name = 'Save Co Renamed'),
        'b0000000-0000-0000-0000-000000000003'::uuid
      ]::uuid[],
      p_email => 'multi@save.test.local', p_invoice_email => 'accounts@multi.test.local',
      p_gst_percent => 10, p_address_line_1 => '2 Main Street', p_city => 'Edmonton',
      p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA')$$,
  'save_company accepts multiple works-for parent ids'
);

-- 20: a name is required.
select throws_ok(
  $$select public.save_company(p_name => '   ', p_email => 'hello@save.test.local')$$,
  '22004',
  null,
  'a company needs a name'
);

-- Act as Alice (User).
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-7100-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-7100-0000-0000-00000000000a', true);

-- 21-23: a User cannot save.
select throws_ok(
  $$select public.save_company(p_name => 'Alice Co', p_email => 'alice@test.local', p_invoice_email => 'a@test.local',
      p_gst_percent => 10, p_address_line_1 => '1 Road', p_city => 'Edmonton', p_province_state => 'AB',
      p_postal_code => 'T5J 0A1', p_country_code => 'CA')$$,
  '42501',
  null,
  'a User cannot create a company'
);
select throws_ok(
  $$select public.save_company(p_company_id => (select id from public.companies where name = 'Save Co Renamed'),
      p_name => 'Alice Edit', p_email => 'alice@test.local', p_invoice_email => 'a@test.local',
      p_gst_percent => 10, p_address_line_1 => '1 Road', p_city => 'Edmonton', p_province_state => 'AB',
      p_postal_code => 'T5J 0A1', p_country_code => 'CA')$$,
  '42501',
  null,
  'a User cannot edit a company'
);
select throws_ok(
  $$select public.save_company_billing_details(p_company_id => (select id from public.companies where name = 'Save Co Renamed'),
      p_invoice_email => 'alice@test.local', p_gst_percent => 10, p_address_line_1 => '1 Road',
      p_city => 'Edmonton', p_province_state => 'AB', p_postal_code => 'T5J 0A1', p_country_code => 'CA')$$,
  '42501',
  null,
  'a User cannot save billing details'
);

reset role;

select * from finish();
rollback;
