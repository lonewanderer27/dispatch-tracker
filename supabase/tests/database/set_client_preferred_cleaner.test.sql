-- pgTAP: set_client_preferred_cleaner. Access (anon and a User are refused, an Admin may change),
-- marking and unmarking, doing either twice, and a cleaner who does not work for the client's company.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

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

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Client One');
insert into public.cleaners (id, first_name, last_name) values
  ('e1000000-0000-0000-0000-00000000000a', 'Amy', 'In'),
  ('e1000000-0000-0000-0000-00000000000c', 'Cal', 'Out');
-- Cal does not work for the company; Amy does.
insert into public.company_cleaners (cleaner_id, company_id) values
  ('e1000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001');

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.set_client_preferred_cleaner('d1000000-0000-0000-0000-000000000001',
      'e1000000-0000-0000-0000-00000000000a', true)$$,
  '42501', null, 'anon cannot execute set_client_preferred_cleaner'
);
reset role;

-- Alice (User): reads preferred cleaners only.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.set_client_preferred_cleaner('d1000000-0000-0000-0000-000000000001',
      'e1000000-0000-0000-0000-00000000000a', true)$$,
  '42501', null, 'a User cannot mark a preferred cleaner'
);
reset role;

-- Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select lives_ok(
  $$select public.set_client_preferred_cleaner('d1000000-0000-0000-0000-000000000001',
      'e1000000-0000-0000-0000-00000000000a', true)$$,
  'an Admin marks a company cleaner as preferred'
);
select lives_ok(
  $$select public.set_client_preferred_cleaner('d1000000-0000-0000-0000-000000000001',
      'e1000000-0000-0000-0000-00000000000a', true)$$,
  'marking twice is not an error'
);
select throws_ok(
  $$select public.set_client_preferred_cleaner('d1000000-0000-0000-0000-000000000001',
      'e1000000-0000-0000-0000-00000000000c', true)$$,
  '23503', null, 'a cleaner outside the company is refused'
);
select throws_ok(
  $$select public.set_client_preferred_cleaner('d1000000-0000-0000-0000-0000000000ff',
      'e1000000-0000-0000-0000-00000000000a', true)$$,
  '23503', null, 'a client that does not exist is refused'
);
reset role;

select is(
  (select count(*)::int from public.preferred_cleaners
    where client_id = 'd1000000-0000-0000-0000-000000000001'),
  1, 'one preferred link exists: the refused calls made nothing'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.set_client_preferred_cleaner('d1000000-0000-0000-0000-000000000001',
      'e1000000-0000-0000-0000-00000000000a', false)$$,
  'an Admin unmarks the cleaner'
);
reset role;

select is(
  (select count(*)::int from public.preferred_cleaners
    where client_id = 'd1000000-0000-0000-0000-000000000001'),
  0, 'the link is gone'
);

select * from finish();
rollback;
