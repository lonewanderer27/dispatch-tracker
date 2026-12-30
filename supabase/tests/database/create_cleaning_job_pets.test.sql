-- pgTAP: create_cleaning_job saves the pets, trims them, saves blank as null and limits them.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Client One');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'Kim', 'One', '780-555-0101');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaning_types (id, name) values ('c7000000-0000-0000-0000-000000000001', 'Test Type A');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

create temp table made (id uuid) on commit drop;
grant all on made to authenticated;

insert into made
select public.create_cleaning_job(jsonb_build_object(
  'schedule', '2026-03-01T10:00:00Z', 'company_id', 'c0000000-0000-0000-0000-000000000001',
  'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
  'hours', 2, 'total_rate', 10, 'notes', null, 'pets', ' Two dogs ', 'cleaner_ids', '[]'::jsonb,
  'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
  'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
  'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001')));
select is(
  (select pets from public.cleaning_jobs where id = (select id from made limit 1)),
  'Two dogs', 'the pets are saved, trimmed'
);

select lives_ok(
  $$select public.create_cleaning_job(jsonb_build_object(
      'schedule', '2026-03-02T10:00:00Z', 'company_id', 'c0000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 2, 'total_rate', 10, 'pets', '  ', 'cleaner_ids', '[]'::jsonb,
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001')))$$,
  'blank pets are accepted'
);
select is(
  (select count(*) from public.cleaning_jobs where schedule = '2026-03-02T10:00:00Z' and pets is null),
  1::bigint, 'blank pets are saved as null'
);
select throws_ok(
  $$select public.create_cleaning_job(jsonb_build_object(
      'schedule', '2026-03-03T10:00:00Z', 'company_id', 'c0000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'hours', 2, 'total_rate', 10, 'pets', repeat('x', 501), 'cleaner_ids', '[]'::jsonb,
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001')))$$,
  '22023', 'Pets can be at most 500 characters', 'pets above 500 characters are refused'
);

select * from finish();
rollback;
