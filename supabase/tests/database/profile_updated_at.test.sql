-- pgTAP: profiles.updated_at trigger, column protection, and profiles.display_name length check.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('dddddddd-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sam@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002'
  where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000003'
  where id = 'dddddddd-0000-0000-0000-00000000000d';

-- Backdate created_at and updated_at so transaction-time now() is strictly newer after an update.
-- Disable the trigger for this setup statement so it does not overwrite updated_at with now().
alter table public.profiles disable trigger profiles_set_updated_at;
update public.profiles
set created_at = now() - interval '2 days',
    updated_at = now() - interval '2 days'
where id in ('aaaaaaaa-0000-0000-0000-00000000000a', 'dddddddd-0000-0000-0000-00000000000d');
alter table public.profiles enable trigger profiles_set_updated_at;

-- 1: updated_at starts equal to created_at.
select is(
  (select updated_at from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  (select created_at from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'initial updated_at matches created_at'
);

-- Act as Alice (User).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

-- 2-4: User can update own display_name (advancing updated_at), cannot exceed 100 chars, cannot write updated_at directly.
select lives_ok(
  $$update public.profiles set display_name = 'Ally' where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  'a User can update their own display_name'
);
select ok(
  (select updated_at > created_at from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'updating display_name advances updated_at via trigger'
);
select throws_ok(
  $$update public.profiles set display_name = repeat('x', 101) where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'display_name over 100 characters is rejected by table constraint'
);
select throws_ok(
  $$update public.profiles set updated_at = '2000-01-01T00:00:00Z' where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  '42501',
  null,
  'a User cannot write updated_at directly'
);
reset role;

-- Act as Sam (Super Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-00000000000d', true);

-- 6-7: Super Admin updating own company_id via admin_update_profile advances updated_at.
select lives_ok(
  $$select public.admin_update_profile('dddddddd-0000-0000-0000-00000000000d', 'Sam', '30000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001')$$,
  'a Super Admin can update their own company_id via admin_update_profile'
);
select ok(
  (select updated_at > created_at from public.profiles where id = 'dddddddd-0000-0000-0000-00000000000d'),
  'admin_update_profile advances updated_at via trigger'
);
reset role;

select * from finish();
rollback;
