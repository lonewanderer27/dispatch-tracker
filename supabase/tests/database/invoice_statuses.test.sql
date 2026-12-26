-- pgTAP: invoice_statuses. RLS, access, constraints, required reference rows.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Required system statuses are installed by a migration so hosted projects do not depend on seeds.
-- Only check the fixed ids (other tests may add statuses).
select results_eq(
  $$select name from public.invoice_statuses where id in ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000005') order by id$$,
  $$values ('Draft'), ('Sent'), ('Paid'), ('Void'), ('Partially Paid')$$,
  'required invoice statuses exist'
);

insert into public.invoice_statuses (id, name) values
  ('20000000-0000-0000-0000-000000000001', 'Draft'),
  ('20000000-0000-0000-0000-000000000002', 'Sent'),
  ('20000000-0000-0000-0000-000000000003', 'Paid'),
  ('20000000-0000-0000-0000-000000000004', 'Void'),
  ('20000000-0000-0000-0000-000000000005', 'Partially Paid')
on conflict (id) do nothing;

select is(
  (select count(*) from public.invoice_statuses where id in ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000005')),
  5::bigint,
  'seeding twice creates no duplicate invoice statuses'
);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give the test users a role: User for all, then Admin for Carol.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;

update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixture rows, inserted as the table owner (bypasses RLS).
insert into public.invoice_statuses (name) values ('Test Invoice Status');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoice_statuses'::regclass),
  'invoice_statuses has RLS enabled'
);

set local role anon;
select throws_ok(
  $$select count(*) from public.invoice_statuses$$,
  '42501',
  null,
  'anon is denied select on invoice_statuses'
);
reset role;

-- Act as Carol (Admin role): can write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into public.invoice_statuses (name) values ('Admin Invoice Status')$$,
  'an Admin can insert into invoice_statuses'
);
reset role;

-- Act as Alice (User role): can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from public.invoice_statuses) >= 1,
  'a User can read invoice_statuses'
);

select throws_ok(
  $$insert into public.invoice_statuses (name) values ('Alice Invoice Status')$$,
  '42501',
  null,
  'a User cannot insert into invoice_statuses'
);

select lives_ok(
  $$update public.invoice_statuses set id = id$$,
  'a User update is silently filtered by RLS'
);

select lives_ok(
  $$delete from public.invoice_statuses$$,
  'a User delete is silently filtered by RLS'
);
reset role;

select ok(
  (select count(*) from public.invoice_statuses) >= 1,
  'rows survive the User update and delete attempts'
);

-- Constraints (as owner).
select throws_ok(
  $$insert into public.invoice_statuses (name) values ('Test Invoice Status')$$,
  '23505',
  null,
  'name must be unique'
);

select throws_ok(
  $$insert into public.invoice_statuses (name) values (null)$$,
  '23502',
  null,
  'name is required'
);

select throws_ok(
  $$insert into public.invoice_statuses (name) values ('   ')$$,
  '23514',
  null,
  'name cannot be blank'
);

select * from finish();
rollback;
