-- pgTAP: profiles.preferred_theme. Default, validation, who can change it.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('bbbbbbbb-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'bob@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). These tests were written for a User, so give the test users that role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;

select is(
  (select preferred_theme from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'auto',
  'a new profile defaults to auto'
);

-- Alice changes her own value.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select lives_ok(
  $$update public.profiles set preferred_theme = 'dark' where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  'a user can change their own preferred_theme'
);

select is(
  (select preferred_theme from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'dark',
  'the change is saved'
);

select throws_ok(
  $$update public.profiles set preferred_theme = 'sepia' where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'an unknown theme is rejected'
);

-- A silent no-op: RLS hides Bob's row from Alice.
select lives_ok(
  $$update public.profiles set preferred_theme = 'light' where id = 'bbbbbbbb-0000-0000-0000-00000000000b'$$,
  'a user update of another profile is silently filtered by RLS'
);
reset role;

select is(
  (select preferred_theme from public.profiles where id = 'bbbbbbbb-0000-0000-0000-00000000000b'),
  'auto',
  'the other user keeps their value'
);

select * from finish();
rollback;
