-- pgTAP: create_cleaning_job saves a new contact's Messenger link and WhatsApp number, trims them,
-- saves blank as null and limits them (T3C-F35).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('cccccccc-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'dana@test.local', '', '{}', '{}', now(), now(), '', '', '', '');
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000d';

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Client One');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaning_types (id, name) values ('c7000000-0000-0000-0000-000000000001', 'Test Type A');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000d', true);

create temp table made (id uuid) on commit drop;
grant all on made to authenticated;

-- A new contact with a Messenger link and WhatsApp number (padded with spaces).
insert into made
select public.create_cleaning_job(jsonb_build_object(
  'schedule', '2026-04-01T10:00:00Z', 'company_id', 'c0000000-0000-0000-0000-000000000001',
  'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
  'hours', 2, 'total_rate', 10, 'notes', null, 'pets', null, 'cleaner_ids', '[]'::jsonb,
  'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
  'contact', jsonb_build_object('first_name', 'Lee', 'last_name', 'Chen', 'contact_no', '780-555-0200',
    'messenger_link', ' https://m.me/lee ', 'whatsapp', ' +61 400 000 001 '),
  'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001')));
select is(
  (select messenger_link from public.contacts c
    join public.cleaning_jobs j on j.contact_id = c.id where j.id = (select id from made limit 1)),
  'https://m.me/lee', 'the Messenger link is saved, trimmed'
);
select is(
  (select whatsapp from public.contacts c
    join public.cleaning_jobs j on j.contact_id = c.id where j.id = (select id from made limit 1)),
  '+61 400 000 001', 'the WhatsApp number is saved, trimmed'
);

-- A new contact with both left blank is saved with null, not an empty string.
select lives_ok(
  $$select public.create_cleaning_job(jsonb_build_object(
      'schedule', '2026-04-02T10:00:00Z', 'company_id', 'c0000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 2, 'total_rate', 10, 'cleaner_ids', '[]'::jsonb,
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('first_name', 'Jo', 'last_name', 'Ash', 'contact_no', '780-555-0201',
        'messenger_link', '  ', 'whatsapp', ''),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001')))$$,
  'blank channels are accepted'
);
select is(
  (select count(*) from public.contacts where first_name = 'Jo' and messenger_link is null and whatsapp is null),
  1::bigint, 'blank channels are saved as null'
);

-- A new contact with no contact number is accepted and saved with a null number (T3C-F35).
select lives_ok(
  $$select public.create_cleaning_job(jsonb_build_object(
      'schedule', '2026-04-05T10:00:00Z', 'company_id', 'c0000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 2, 'total_rate', 10, 'cleaner_ids', '[]'::jsonb,
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('first_name', 'Ivy', 'last_name', 'Park', 'contact_no', '  ',
        'whatsapp', '+61 400 000 003'),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001')))$$,
  'a new contact with no number is accepted'
);
select is(
  (select contact_no from public.contacts where first_name = 'Ivy'), null,
  'a blank contact number is saved as null'
);

select throws_ok(
  $$select public.create_cleaning_job(jsonb_build_object(
      'schedule', '2026-04-03T10:00:00Z', 'company_id', 'c0000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 2, 'total_rate', 10, 'cleaner_ids', '[]'::jsonb,
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('first_name', 'Kay', 'last_name', 'Ng', 'contact_no', '780-555-0202',
        'messenger_link', repeat('x', 501)),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001')))$$,
  '22023', 'The Messenger link is too long', 'a Messenger link above 500 characters is refused'
);
select throws_ok(
  $$select public.create_cleaning_job(jsonb_build_object(
      'schedule', '2026-04-04T10:00:00Z', 'company_id', 'c0000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 2, 'total_rate', 10, 'cleaner_ids', '[]'::jsonb,
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('first_name', 'Kim', 'last_name', 'Lo', 'contact_no', '780-555-0203',
        'whatsapp', repeat('9', 51)),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001')))$$,
  '22023', 'The WhatsApp number is too long', 'a WhatsApp number above 50 characters is refused'
);

select * from finish();
rollback;
