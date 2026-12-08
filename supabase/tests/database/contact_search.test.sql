-- pgTAP: contact_search(clients) is the text of a client's contacts.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give Alice the User role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002'
  where id = 'aaaaaaaa-0000-0000-0000-00000000000a';

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Has Contacts'),
  ('c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'No Contacts');
insert into public.contacts (client_id, first_name, last_name, contact_no) values
  ('c1000000-0000-0000-0000-000000000001', 'Amy', 'Adams', '0400 000 001'),
  ('c1000000-0000-0000-0000-000000000001', 'Zoe', 'Young', '0400 000 002');

set local role anon;
select throws_ok(
  $$select public.contact_search(c) from public.clients c$$,
  '42501',
  null,
  'anon cannot run contact_search'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select ok(
  (select public.contact_search(c) from public.clients c where c.id = 'c1000000-0000-0000-0000-000000000001') like '%Amy Adams 0400 000 001%',
  'contact_search holds the first name, last name and number of a contact'
);
select ok(
  (select public.contact_search(c) from public.clients c where c.id = 'c1000000-0000-0000-0000-000000000001') like '%Zoe Young 0400 000 002%',
  'contact_search holds every contact of the client'
);
select is(
  (select public.contact_search(c) from public.clients c where c.id = 'c1000000-0000-0000-0000-000000000002'),
  '',
  'a client with no contacts gives an empty string'
);
select is(
  (select count(*) from public.clients c where public.contact_search(c) ilike '%adams%'),
  1::bigint,
  'filtering clients on contact_search finds the client by a contact last name'
);
reset role;

select * from finish();
rollback;
