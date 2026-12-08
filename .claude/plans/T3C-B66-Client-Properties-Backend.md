# T3C-B66 Add the client property functions (list, add, update, delete)

> **Status: IMPLEMENTED and COMMITTED (2026-12-08).** Commits `ae70517`, `f602ce1`, `d36519f`, `72973d8` on branch `feat/T3C-B66-B67-Client-Properties` (one branch shared with T3C-B67). See the Implementation record below.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

Sprint sheet row T3C-B66 (Backend, Client Properties, High). The Edit Client page (T3C-B67) must show, add, change and delete a client's properties without touching the `properties` table directly. This plan adds four database functions the page calls:

- `get_client_properties`: the properties of one or more clients, each with its one-line address.
- `create_client_property`: add a property to a client.
- `update_client_property`: change a property.
- `delete_client_property`: delete a property that no cleaning job uses.

It also adds one small validation helper they share. There is no screen in this plan.

## Facts (verified 2026-12-08)

1. Branch is `main`. The newest migration is `supabase/migrations/0073_profiles_preferred_theme.sql`. This plan adds `0074_client_property_rpcs.sql`. If `0074_*` already exists, **stop and report**; do not renumber.
2. `public.properties` (`supabase/migrations/0019_properties.sql`) has the columns `id uuid`, `client_id uuid not null` (references `clients`, `on delete cascade`), `property_type_id uuid not null`, `sqft double precision` (nullable), `address_line_1`, `city`, `province_state`, `postal_code` (all `text not null`, non-blank check), `address_line_2 text` (nullable), `country_code text not null` (check `~ '^[A-Z]{2}$'`), `parking_instructions text` (nullable). **There is no `created_at` column.**
3. RLS on `properties` calls `has_permission('properties', 'read' | 'create' | 'update' | 'delete')`. `app_permissions` already has the three role rows (Admin and Super Admin: all true; User: read only). **No new `app_permissions` row is needed.**
4. `cleaning_jobs.property_id uuid not null references public.properties (id)` has **no** `on delete` clause (`0022_cleaning_jobs.sql:7`), so deleting a property that a job uses raises `foreign_key_violation` (23503).
5. `public.get_complete_address_for_property_id(uuid)` (`0028_cleaning_job_rpc.sql:5`) returns `concat_ws(', ', address_line_1, nullif(trim(address_line_2), ''), city, province_state, postal_code, country_code)`. The Cleaning Jobs list "Address" column uses it (`0057_get_cleaning_jobs_search_rate.sql:184`). `summary_address` below uses the same function, so the Clients page shows the same text as the Cleaning Jobs list.
6. Pattern to copy: `supabase/migrations/0049_client_rpcs.sql` (`delete_client`, lines 118 to 148) and `0072_save_company.sql`: `security invoker`, `set search_path = public`, the `has_permission` check first with `errcode 42501`, plain-English errors with no ids, then `revoke execute ... from public, anon` and `grant execute ... to authenticated`.
7. Error codes used here: `42501` no permission; `22004` a required value is missing; `22023` an invalid value; `23503` a client, property or property type no longer exists, or the property is used by a job.
8. pgTAP pattern to copy: `supabase/tests/database/client_rpcs.test.sql` (fixture users, `set local role authenticated`, `set_config('request.jwt.claims', ...)`, a User gets `42501`, anon cannot execute).
9. `supabase-js` omits an argument that is `undefined`, and a function parameter with a `default null` then takes null. The generated TypeScript type of a parameter with a default is optional but **not** `null`-able, so the frontend passes `undefined` (never `null`) for an empty optional value.
10. `pnpm db:reset` runs `supabase db reset && pnpm db:types` and regenerates `src/types/database.types.ts` (generated; never hand-edit). `pnpm test:db` runs `supabase test db`.
11. `git status` at plan time shows `M deno.lock`, `M package.json` and untracked plan files and `e2e/demo/`. They are not part of this work: leave them and never stage them.

## Decisions already made (do not reopen)

- **One read function for one or many clients**: `get_client_properties(p_client_ids uuid[])`. The Edit Client page passes one id; the Clients list passes the ten or so ids on the page in one call (no call per row). The sprint sheet wrote `get_client_properties(client_id)`; the array form is the same function that also works for the list. A null or empty array returns no rows.
- **Result columns**: `id, client_id, property_type_id, sqft, address_line_1, address_line_2, city, province_state, postal_code, country_code, parking_instructions, summary_address`.
- **Order**: `client_id`, then `lower(address_line_1)`, then `id`. The table has no `created_at`, so address order is the stable order. The first row of a client is the default selection in the UI.
- **Update replaces every editable field** (it is not a patch). The page sends all the form values each time. `client_id` and `id` can never change.
- **Required**: property type, address line 1, city, province or state, postal code, a 2 letter country code (stored upper case). **Optional**: square feet (null, or 1 to 1,000,000), address line 2, parking instructions. Text is trimmed and an empty optional text is stored as null.
- **Delete is a hard delete**, refused with a clear message when a cleaning job uses the property. Same behaviour as `delete_client`.
- **Security**: all four functions are `security invoker` (RLS also applies) and check `has_permission('properties', ...)` first. Anon gets no execute.
- **Helper**: `validate_property_input(...)` holds the checks that create and update share. It is granted to `authenticated` because the two functions run as the caller; it changes nothing.

### Open question (does not block)

1. A client's properties have no creation order. If the owner wants "first added is first", a later plan adds `properties.created_at`.

## Out of scope

- Any screen (T3C-B67).
- Moving a property to another client.
- Seed data (the 36 demo properties already give some clients several).
- Playwright and Vitest tests.

## Steps

Working directory for every command: the repo root (`dispatch-tracker`).

### Step 0. Branch and baseline

```bash
git status --short && git switch -c feat/T3C-B66-Client-Properties-Backend && pnpm db:start && ls supabase/migrations/0073_profiles_preferred_theme.sql && ls supabase/migrations | grep -c '^0074'
```

**Gate:** `git branch --show-current`
**Expect:** `feat/T3C-B66-Client-Properties-Backend`. The `ls` lists `0073_profiles_preferred_theme.sql` and the last command prints `0`. `git status --short` may list only the files in Fact 11. Anything else: stop and report.

### Step 1. Create the migration

Create `supabase/migrations/0074_client_property_rpcs.sql` with exactly this content:

```sql
-- 0074_client_property_rpcs: list, add, change and delete a client's properties (T3C-B66). The Edit
-- Client page and the Clients list call only these functions.
--
--   get_client_properties(p_client_ids)          the properties of those clients, with a one-line address
--   create_client_property(p_client_id, ...)     adds a property, returns its id
--   update_client_property(p_property_id, ...)   replaces a property's editable fields, returns its id
--   delete_client_property(p_property_id)        deletes a property no cleaning job uses
--
-- security invoker: every statement runs as the caller, so the RLS policies on properties also decide
-- who may read and write. The permission check runs first and gives a clear error. Errors are plain
-- English, with no ids:
--   42501 no permission; 22004 a required value is missing; 22023 an invalid value;
--   23503 a client, property or property type no longer exists, or the property has cleaning jobs.

-- validate_property_input: the checks create and update share. Raises on the first problem.
create or replace function public.validate_property_input(
  p_property_type_id uuid,
  p_address_line_1   text,
  p_city             text,
  p_province_state   text,
  p_postal_code      text,
  p_country_code     text,
  p_sqft             double precision default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if p_property_type_id is null then
    raise exception 'A property type is required' using errcode = '22004';
  end if;
  if not exists (select 1 from public.property_types pt where pt.id = p_property_type_id) then
    raise exception 'That property type no longer exists' using errcode = '23503';
  end if;
  if nullif(btrim(p_address_line_1), '') is null then
    raise exception 'Address line 1 is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_city), '') is null then
    raise exception 'City is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_province_state), '') is null then
    raise exception 'Province or state is required' using errcode = '22004';
  end if;
  if nullif(btrim(p_postal_code), '') is null then
    raise exception 'Postal code is required' using errcode = '22004';
  end if;
  if p_country_code is null or upper(btrim(p_country_code)) !~ '^[A-Z]{2}$' then
    raise exception 'Use the 2 letter country code, for example CA' using errcode = '22023';
  end if;
  if p_sqft is not null and (p_sqft < 1 or p_sqft > 1000000) then
    raise exception 'Square feet must be from 1 to 1,000,000' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.validate_property_input(uuid, text, text, text, text, text, double precision)
  from public, anon;
grant execute on function public.validate_property_input(uuid, text, text, text, text, text, double precision)
  to authenticated;

-- get_client_properties(p_client_ids): the properties of the given clients, ordered by client, then
-- address line 1, then id. summary_address is the same text the Cleaning Jobs list shows. A null or
-- empty list of ids returns no rows.
create or replace function public.get_client_properties(p_client_ids uuid[])
returns table (
  id                   uuid,
  client_id            uuid,
  property_type_id     uuid,
  sqft                 double precision,
  address_line_1       text,
  address_line_2       text,
  city                 text,
  province_state       text,
  postal_code          text,
  country_code         text,
  parking_instructions text,
  summary_address      text
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.has_permission('properties', 'read') then
    raise exception 'You do not have permission to read properties' using errcode = '42501';
  end if;

  return query
  select p.id, p.client_id, p.property_type_id, p.sqft, p.address_line_1, p.address_line_2, p.city,
         p.province_state, p.postal_code, p.country_code, p.parking_instructions,
         public.get_complete_address_for_property_id(p.id)
    from public.properties p
   where p.client_id = any (coalesce(p_client_ids, '{}'::uuid[]))
   order by p.client_id, lower(p.address_line_1), p.id;
end;
$$;

revoke execute on function public.get_client_properties(uuid[]) from public, anon;
grant execute on function public.get_client_properties(uuid[]) to authenticated;

-- create_client_property: adds a property to a client. Returns the new property id.
create or replace function public.create_client_property(
  p_client_id            uuid,
  p_property_type_id     uuid,
  p_address_line_1       text,
  p_city                 text,
  p_province_state       text,
  p_postal_code          text,
  p_country_code         text,
  p_sqft                 double precision default null,
  p_address_line_2       text default null,
  p_parking_instructions text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.has_permission('properties', 'create') then
    raise exception 'You do not have permission to add properties' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clients c where c.id = p_client_id) then
    raise exception 'That client no longer exists' using errcode = '23503';
  end if;

  perform public.validate_property_input(
    p_property_type_id, p_address_line_1, p_city, p_province_state, p_postal_code, p_country_code, p_sqft
  );

  insert into public.properties (
    client_id, property_type_id, sqft, address_line_1, address_line_2, city, province_state,
    postal_code, country_code, parking_instructions
  )
  values (
    p_client_id, p_property_type_id, p_sqft, btrim(p_address_line_1), nullif(btrim(p_address_line_2), ''),
    btrim(p_city), btrim(p_province_state), btrim(p_postal_code), upper(btrim(p_country_code)),
    nullif(btrim(p_parking_instructions), '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.create_client_property(
  uuid, uuid, text, text, text, text, text, double precision, text, text
) from public, anon;
grant execute on function public.create_client_property(
  uuid, uuid, text, text, text, text, text, double precision, text, text
) to authenticated;

-- update_client_property: replaces every editable field of a property. The client never changes.
-- Returns the property id.
create or replace function public.update_client_property(
  p_property_id          uuid,
  p_property_type_id     uuid,
  p_address_line_1       text,
  p_city                 text,
  p_province_state       text,
  p_postal_code          text,
  p_country_code         text,
  p_sqft                 double precision default null,
  p_address_line_2       text default null,
  p_parking_instructions text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_permission('properties', 'update') then
    raise exception 'You do not have permission to change properties' using errcode = '42501';
  end if;

  perform public.validate_property_input(
    p_property_type_id, p_address_line_1, p_city, p_province_state, p_postal_code, p_country_code, p_sqft
  );

  update public.properties p
     set property_type_id     = p_property_type_id,
         sqft                 = p_sqft,
         address_line_1       = btrim(p_address_line_1),
         address_line_2       = nullif(btrim(p_address_line_2), ''),
         city                 = btrim(p_city),
         province_state       = btrim(p_province_state),
         postal_code          = btrim(p_postal_code),
         country_code         = upper(btrim(p_country_code)),
         parking_instructions = nullif(btrim(p_parking_instructions), '')
   where p.id = p_property_id;

  if not found then
    raise exception 'That property no longer exists' using errcode = '23503';
  end if;

  return p_property_id;
end;
$$;

revoke execute on function public.update_client_property(
  uuid, uuid, text, text, text, text, text, double precision, text, text
) from public, anon;
grant execute on function public.update_client_property(
  uuid, uuid, text, text, text, text, text, double precision, text, text
) to authenticated;

-- delete_client_property: deletes one property. A property a cleaning job uses is refused.
create or replace function public.delete_client_property(p_property_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_deleted integer;
begin
  if not public.has_permission('properties', 'delete') then
    raise exception 'You do not have permission to delete properties' using errcode = '42501';
  end if;

  -- Only the delete itself is guarded: 23503 is also the code of the not-found error below.
  begin
    delete from public.properties where id = p_property_id;
    get diagnostics v_deleted = row_count;
  exception when foreign_key_violation then
    raise exception 'This property has cleaning jobs, so it cannot be deleted' using errcode = '23503';
  end;

  if v_deleted = 0 then
    raise exception 'That property no longer exists' using errcode = '23503';
  end if;
end;
$$;

revoke execute on function public.delete_client_property(uuid) from public, anon;
grant execute on function public.delete_client_property(uuid) to authenticated;
```

**Gate:** `pnpm db:reset`
**Expect:** exits 0; the log shows the migration `0074_client_property_rpcs.sql` applying with no error, and `src/types/database.types.ts` is rewritten. A SQL error: stop and report the message.

### Step 2. Create the pgTAP test

Create `supabase/tests/database/client_property_rpcs.test.sql` with exactly this content:

```sql
-- pgTAP: get_client_properties, create_client_property, update_client_property and
-- delete_client_property. Access, ordering, the one-line address, validation, and delete with and
-- without cleaning jobs.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give Alice the User role and Carol the Admin role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixtures, inserted as the table owner (bypasses RLS). Client E has p1 ("2 B St") and p2 ("1 A St");
-- client F has p3. A cleaning job uses p1.
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-00000000000e', 'c0000000-0000-0000-0000-000000000001', 'Client E'),
  ('d1000000-0000-0000-0000-00000000000f', 'c0000000-0000-0000-0000-000000000001', 'Client F');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state,
    postal_code, country_code)
select v.id::uuid, v.client_id::uuid, (select id from public.property_types order by name limit 1),
       v.address, 'Testville', 'AB', 'T0T 0T0', 'CA'
  from (values
    ('b2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-00000000000e', '2 B St'),
    ('b2000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-00000000000e', '1 A St'),
    ('b2000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-00000000000f', '9 Z St')
  ) as v(id, client_id, address);
insert into public.cleaning_jobs (id, schedule, client_id, property_id, est_hours, cleaners_needed, rate)
values ('f1000000-0000-0000-0000-000000000001', now(), 'd1000000-0000-0000-0000-00000000000e',
        'b2000000-0000-0000-0000-000000000001', 2, 1, 50);

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select * from public.get_client_properties(array['d1000000-0000-0000-0000-00000000000e']::uuid[])$$,
  '42501', null, 'anon cannot execute get_client_properties'
);
reset role;

-- Act as Alice (User): reads only.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select count(*) from public.get_client_properties(array['d1000000-0000-0000-0000-00000000000e']::uuid[])),
  2::bigint,
  'a User reads the properties of a client'
);
select throws_ok(
  $$select public.create_client_property('d1000000-0000-0000-0000-00000000000e',
      (select id from public.property_types order by name limit 1), '3 C St', 'Testville', 'AB', 'T0T 0T0', 'CA')$$,
  '42501', null, 'a User cannot add a property'
);
select throws_ok(
  $$select public.update_client_property('b2000000-0000-0000-0000-000000000002',
      (select id from public.property_types order by name limit 1), '1 A St', 'Newtown', 'AB', 'T0T 0T0', 'CA')$$,
  '42501', null, 'a User cannot change a property'
);
select throws_ok(
  $$select public.delete_client_property('b2000000-0000-0000-0000-000000000003')$$,
  '42501', null, 'a User cannot delete a property'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select is(
  (select address_line_1 from public.get_client_properties(array['d1000000-0000-0000-0000-00000000000e']::uuid[]) limit 1),
  '1 A St',
  'the first property of a client is the first by address'
);
select is(
  (select summary_address from public.get_client_properties(array['d1000000-0000-0000-0000-00000000000e']::uuid[]) limit 1),
  '1 A St, Testville, AB, T0T 0T0, CA',
  'summary_address is the one-line address the Cleaning Jobs list shows'
);
select is(
  (select count(*) from public.get_client_properties(
     array['d1000000-0000-0000-0000-00000000000e', 'd1000000-0000-0000-0000-00000000000f']::uuid[])),
  3::bigint,
  'several clients are read in one call'
);
select is(
  (select count(*) from public.get_client_properties('{}'::uuid[])),
  0::bigint,
  'an empty list of clients returns no properties'
);

select lives_ok(
  $$select public.create_client_property('d1000000-0000-0000-0000-00000000000e',
      (select id from public.property_types order by name limit 1), '3 C St', 'Testville', 'AB', 'T0T 0T0', 'ca', 900)$$,
  'an Admin adds a property'
);
select is(
  (select country_code from public.properties where address_line_1 = '3 C St'),
  'CA',
  'the new property is stored with an upper case country code'
);
select throws_ok(
  $$select public.create_client_property('d1000000-0000-0000-0000-00000000000e',
      (select id from public.property_types order by name limit 1), '  ', 'Testville', 'AB', 'T0T 0T0', 'CA')$$,
  '22004', 'Address line 1 is required', 'a blank address line 1 is refused'
);
select throws_ok(
  $$select public.create_client_property('d1000000-0000-0000-0000-00000000000e',
      (select id from public.property_types order by name limit 1), '4 D St', 'Testville', 'AB', 'T0T 0T0', 'CAN')$$,
  '22023', 'Use the 2 letter country code, for example CA', 'a 3 letter country code is refused'
);
select throws_ok(
  $$select public.create_client_property('d1000000-0000-0000-0000-0000000000ff',
      (select id from public.property_types order by name limit 1), '5 E St', 'Testville', 'AB', 'T0T 0T0', 'CA')$$,
  '23503', 'That client no longer exists', 'a property for an unknown client is refused'
);

select lives_ok(
  $$select public.update_client_property('b2000000-0000-0000-0000-000000000002',
      (select id from public.property_types order by name limit 1), '1 A St', 'Newtown', 'AB', 'T0T 0T0', 'CA')$$,
  'an Admin changes a property'
);
select is(
  (select city from public.properties where id = 'b2000000-0000-0000-0000-000000000002'),
  'Newtown',
  'the change is stored'
);
select throws_ok(
  $$select public.update_client_property('b2000000-0000-0000-0000-0000000000ff',
      (select id from public.property_types order by name limit 1), '1 A St', 'Newtown', 'AB', 'T0T 0T0', 'CA')$$,
  '23503', 'That property no longer exists', 'changing an unknown property says so'
);
select throws_ok(
  $$select public.update_client_property('b2000000-0000-0000-0000-000000000002',
      (select id from public.property_types order by name limit 1), '1 A St', ' ', 'AB', 'T0T 0T0', 'CA')$$,
  '22004', 'City is required', 'a blank city is refused'
);

select throws_ok(
  $$select public.delete_client_property('b2000000-0000-0000-0000-000000000001')$$,
  '23503', 'This property has cleaning jobs, so it cannot be deleted',
  'a property with cleaning jobs is not deleted'
);
select throws_ok(
  $$select public.delete_client_property('b2000000-0000-0000-0000-0000000000ff')$$,
  '23503', 'That property no longer exists', 'deleting an unknown property says so'
);
select lives_ok(
  $$select public.delete_client_property('b2000000-0000-0000-0000-000000000003')$$,
  'an Admin deletes a property no job uses'
);
reset role;
select is(
  (select count(*) from public.properties where id = 'b2000000-0000-0000-0000-000000000003'),
  0::bigint,
  'the deleted property is gone'
);

select * from finish();
rollback;
```

**Gate:** `pnpm test:db`
**Expect:** every file passes, including `client_property_rpcs.test.sql` with `22/22` and no `not ok`. A failure, or a plan count other than 22: stop and report the failing line.

### Step 3. Check the generated types

```bash
grep -c "get_client_properties\|create_client_property\|update_client_property\|delete_client_property\|validate_property_input" src/types/database.types.ts && git diff --stat -- src/types/database.types.ts
```

**Gate:** the command above.
**Expect:** the count is `5` or more, and the diff stat lists only `src/types/database.types.ts`. Do not hand-edit it.

### Step 4. Full gate

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm format:check
```

**Gate:** the command above.
**Expect:** all four pass. (`format:check` may report the untracked plan files and `e2e/demo/`; ignore files this plan did not touch.) A failure in a file this plan touched: stop and report.

No `AGENTS.md` or architecture-document change: this plan adds functions on an existing table and follows the existing access model.

## Rollback

Nothing is applied to UAT or production by this plan. Locally: delete `supabase/migrations/0074_client_property_rpcs.sql` and `supabase/tests/database/client_property_rpcs.test.sql`, run `git checkout -- src/types/database.types.ts`, then `pnpm db:reset`. If the branch is already merged, add a new migration that drops the five functions:

```sql
drop function if exists public.delete_client_property(uuid);
drop function if exists public.update_client_property(uuid, uuid, text, text, text, text, text, double precision, text, text);
drop function if exists public.create_client_property(uuid, uuid, text, text, text, text, text, double precision, text, text);
drop function if exists public.get_client_properties(uuid[]);
drop function if exists public.validate_property_input(uuid, text, text, text, text, text, double precision);
```

## Implementation record (2026-12-08)

- Branch: created from `main` as `feat/T3C-B66-Client-Properties-Backend`, then renamed to `feat/T3C-B66-B67-Client-Properties` when the owner asked for one branch for B66 and B67. The four plan commits are on it (`ae70517`, `f602ce1`, `d36519f`, `72973d8`). Not pushed. The Gates below were run before the commits.
- The migration is numbered `0074`, not `0073`: `0073_profiles_preferred_theme.sql` already existed. The plan was renumbered before implementation.
- Files added or changed: `supabase/migrations/0074_client_property_rpcs.sql` (new), `supabase/tests/database/client_property_rpcs.test.sql` (new), `src/types/database.types.ts` (regenerated, +17 lines).
- Gates:
  - Step 0: passed. `0073_profiles_preferred_theme.sql` present, no `0074_*` before the change.
  - Step 1: `pnpm db:reset` passed; `0074_client_property_rpcs.sql` applied with no error.
  - Step 2: `pnpm test:db` passed; `client_property_rpcs.test.sql` ok, 64 files and 895 tests all ok.
  - Step 3: grep count 5; the diff stat lists only `src/types/database.types.ts`.
  - Step 4: `pnpm lint`, `pnpm typecheck` and `pnpm test` passed. `pnpm format:check` failed on 49 files. None of them is a file this plan touched, and the baseline on `main` was not checked.

## Conventional commits

Branch: `feat/T3C-B66-Client-Properties-Backend`. Stage explicit paths. Each footer is `Refs: T3C-B66`, then the `Co-Authored-By` line.

1. `feat(db): add the client property functions` — `supabase/migrations/0074_client_property_rpcs.sql`
2. `test(db): test the client property functions` — `supabase/tests/database/client_property_rpcs.test.sql`
3. `chore(web): regenerate database types for client properties` — `src/types/database.types.ts`
4. `docs(plans): add the client properties backend plan` — `.claude/plans/T3C-B66-Client-Properties-Backend.md`

PR title: `feat(db): add client property functions (T3C-B66)`
