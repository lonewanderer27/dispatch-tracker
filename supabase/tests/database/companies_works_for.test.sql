-- pgTAP: company_subcontractors table, constraints, trigger, restricted delete and RLS.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-5900-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'wf-alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-5900-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c',
   'authenticated', 'authenticated', 'wf-carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-5900-0000-0000-00000000000c';

insert into public.companies (id, name) values
  ('b9000000-0000-0000-0000-00000000000a', 'WF Parent One'),
  ('b9000000-0000-0000-0000-00000000000b', 'WF Parent Two'),
  ('b9000000-0000-0000-0000-00000000000c', 'WF Sub Co'),
  ('b9000000-0000-0000-0000-00000000000d', 'WF Leaf Co');

-- 1-2: old column gone, join table has RLS enabled.
select ok(
  not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'companies' and column_name = 'works_for_company_id'
  ),
  'companies no longer has works_for_company_id'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.company_subcontractors'::regclass),
  'company_subcontractors has RLS enabled'
);

-- 3: anon is denied.
set local role anon;
select throws_ok(
  $$select count(*) from public.company_subcontractors$$,
  '42501', null, 'anon cannot read company_subcontractors'
);
reset role;

-- 4: self-link rejected.
select throws_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id)
    values ('b9000000-0000-0000-0000-00000000000c', 'b9000000-0000-0000-0000-00000000000c')$$,
  '23514', null, 'a company cannot work for itself'
);

-- 5: missing company rejected.
select throws_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id)
    values ('00000000-0000-0000-0000-00000000dead', 'b9000000-0000-0000-0000-00000000000c')$$,
  '23503', null, 'company_id must point at a company'
);

-- 6: one subcontractor can work for two parent companies.
select lives_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id) values
    ('b9000000-0000-0000-0000-00000000000a', 'b9000000-0000-0000-0000-00000000000c'),
    ('b9000000-0000-0000-0000-00000000000b', 'b9000000-0000-0000-0000-00000000000c')$$,
  'a subcontractor can work for multiple parent companies'
);

-- 7-8: no chaining at table level.
select throws_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id)
    values ('b9000000-0000-0000-0000-00000000000c', 'b9000000-0000-0000-0000-00000000000d')$$,
  '23514', null, 'a subcontractor cannot have subcontractors of its own'
);
select throws_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id)
    values ('b9000000-0000-0000-0000-00000000000d', 'b9000000-0000-0000-0000-00000000000a')$$,
  '23514', null, 'a parent company cannot work for another company'
);

-- 9: a company with subcontractors cannot be deleted.
select throws_ok(
  $$delete from public.companies where id = 'b9000000-0000-0000-0000-00000000000a'$$,
  '23503', null, 'a company with subcontractors cannot be deleted'
);

-- Act as Alice (normal user).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-5900-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-5900-0000-0000-00000000000a', true);

-- 10-11: normal user reads links, cannot insert/delete.
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'b9000000-0000-0000-0000-00000000000c'),
  2::bigint,
  'a normal user can read company_subcontractors'
);
select throws_ok(
  $$insert into public.company_subcontractors (company_id, subcontractor_id)
    values ('b9000000-0000-0000-0000-00000000000a', 'b9000000-0000-0000-0000-00000000000d')$$,
  '42501', null, 'a normal user cannot insert company_subcontractors'
);
reset role;

-- Act as Carol (admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-5900-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-5900-0000-0000-00000000000c', true);

-- 12-13: admin can unlink and delete former parent; deleting subcontractor cascades its remaining link.
select lives_ok(
  $$delete from public.company_subcontractors
    where company_id = 'b9000000-0000-0000-0000-00000000000a'
      and subcontractor_id = 'b9000000-0000-0000-0000-00000000000c'$$,
  'an admin can remove a subcontractor link'
);
select lives_ok(
  $$delete from public.companies where id = 'b9000000-0000-0000-0000-00000000000a'$$,
  'an admin can delete a company once it has no subcontractors'
);
select lives_ok(
  $$delete from public.companies where id = 'b9000000-0000-0000-0000-00000000000c'$$,
  'deleting a subcontractor removes its remaining parent link via cascade'
);
select is(
  (select count(*) from public.company_subcontractors where subcontractor_id = 'b9000000-0000-0000-0000-00000000000c'),
  0::bigint,
  'no orphan link remains'
);
reset role;

select * from finish();
rollback;
