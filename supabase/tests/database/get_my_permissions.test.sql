-- pgTAP: get_my_permissions() returns the caller's app_permissions rows and denies anon.
-- Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('e1100000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'norole@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('e1100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'user@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('e1100000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'admin@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('e1100000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'super@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002'
  where id = 'e1100000-0000-0000-0000-000000000002';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'e1100000-0000-0000-0000-000000000003';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000003'
  where id = 'e1100000-0000-0000-0000-000000000004';

-- 1: anon cannot execute get_my_permissions()
set local role anon;
select throws_ok(
  'select * from public.get_my_permissions()',
  '42501',
  null,
  'anon cannot call get_my_permissions()'
);
reset role;

-- 2: no-role user gets 0 rows
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1100000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e1100000-0000-0000-0000-000000000001', true);
select is(
  (select count(*) from public.get_my_permissions()),
  0::bigint,
  'a user with no role receives 0 rows'
);
reset role;

-- 3-4: User gets read-only dispatch rows and false for profiles
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1100000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e1100000-0000-0000-0000-000000000002', true);
select is(
  (select concat_ws(',', "read", "create", "update", "delete")
     from public.get_my_permissions() where resource = 'companies'),
  't,f,f,f',
  'User gets read-only permissions for companies'
);
select is(
  (select concat_ws(',', "read", "create", "update", "delete")
     from public.get_my_permissions() where resource = 'profiles'),
  'f,f,f,f',
  'User gets no permissions for profiles'
);
reset role;

-- 5-6: Admin gets write on companies, no delete on invoices, false on profiles
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1100000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e1100000-0000-0000-0000-000000000003', true);
select is(
  (select concat_ws(',', "read", "create", "update", "delete")
     from public.get_my_permissions() where resource = 'invoices'),
  't,t,t,f',
  'Admin cannot delete invoices'
);
select is(
  (select concat_ws(',', "read", "create", "update", "delete")
     from public.get_my_permissions() where resource = 'profiles'),
  'f,f,f,f',
  'Admin gets no admin permissions for profiles'
);
reset role;

-- 7: Super Admin gets read+update on profiles
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1100000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e1100000-0000-0000-0000-000000000004', true);
select is(
  (select concat_ws(',', "read", "create", "update", "delete")
     from public.get_my_permissions() where resource = 'profiles'),
  't,f,t,f',
  'Super Admin gets read and update for profiles'
);
reset role;

-- 8: updating app_permissions updates get_my_permissions() immediately
update public.app_permissions
set "create" = true
where role_id = '30000000-0000-0000-0000-000000000002'
  and resource = 'areas';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1100000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e1100000-0000-0000-0000-000000000002', true);
select is(
  (select "create" from public.get_my_permissions() where resource = 'areas'),
  true,
  'get_my_permissions() reflects changes in app_permissions'
);
reset role;

select * from finish();
rollback;
