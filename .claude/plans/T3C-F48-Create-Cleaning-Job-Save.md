# T3C-F48 Save the new cleaning job through the create_cleaning_job function

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Stage explicit paths only.

> **Branching for the Create Cleaning Job tickets: one ticket, one branch, one PR, in order F45 → F46 → F47 → F48.** Each branch is cut from `main` after the previous ticket's PR is merged.
> **This plan is LAST and REQUIRES T3C-F45, T3C-F46 and T3C-F47 to be done first** (`.claude/plans/T3C-F45-Create-Cleaning-Job-Existing-Clients.md`, `T3C-F46-Create-Cleaning-Job-New-Clients.md`, `T3C-F47-Create-Cleaning-Job-Assign-Cleaners.md`). Step 0 checks. If the check fails, **stop and report**; do not write the missing files yourself.
> This plan **changes the database** (one new migration). Docker must be running.

## Why

Source: ticket T3C-F48, Cleaning Jobs, "Create Screen (Save to Database)", High, depends on T3C-F45 and T3C-F46. It also saves the cleaners from T3C-F47.

> As operations, I want to save the cleaning job through a single database call, so it persists in one all-or-nothing step and can be tracked.

1. **Save** is enabled only when every required field is valid. Cleaners are not required.
2. Save calls the Postgres function `create_cleaning_job` once. The screen never inserts into tables directly.
3. The function takes the form values in one payload and creates the job. For a new client it also creates the client, contact and property. If cleaners are given it assigns them; if none are given the job is still created.
4. It runs in one transaction: if any step fails, nothing is stored.
5. It re-checks the input and the caller's permission, and returns the new job's id.
6. On success the user goes to the Cleaning Jobs list with a success message. On failure the user sees the error and the form keeps its data. Save cannot be double-clicked into duplicates.

## Facts (re-verified 2026-12-01 after T3C-F45 to T3C-F47 were merged to `main`)

Facts 1 to 3 describe what the earlier plans create. Step 0 checks them. (Earlier version of these facts was written before F45 to F47 existed; the anchors below were re-checked against `main` at `c5a52d0`.)

1. T3C-F45, F46 and F47 leave `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx` with, each exactly once: the line `import { Create, useSelect } from '@refinedev/antd'`; the line `import { Col, DatePicker, Divider, Form, Input, InputNumber, Row, Select } from 'antd'`; the line `import { usePreferredTimeZone } from '@/features/cleaning-jobs/usePreferredTimeZone'`; the line `  const { timeZone } = usePreferredTimeZone()`; the line `        layout="vertical"`; and the line `    <Create resource="cleaning_jobs" title="Create cleaning job" footerButtons={<></>}>` with the comment `// No Save button yet: saving arrives with T3C-F48.` just above it. The page also imports the components `components/CleanerAssignment.tsx` and `components/ClientContactPropertyFields.tsx`, and lays the form out in `Row`/`Col` blocks (cleaners in a right-hand column from `xxl`).
2. (T3C-F46 and T3C-F47) `createJobForm.ts` exports `CleaningJobFormValues` with these fields: `schedule` (a dayjs value), `company_id`, `cleaning_type_ids`, `client_id`, `contact_id`, `property_id`, `new_client { first_name, last_name }`, `new_contact { contact_no }`, `new_property { property_type_id, sqft, address_line_1, address_line_2, city, province_state, postal_code, country_code, parking_instructions }`, `est_hours`, `rate`, `notes`, `cleaner_ids`. New-client mode is on while `new_client` is an object.
3. Three page tests exist: `CleaningJobCreate.test.tsx` (F45), `CleaningJobCreate.newClient.test.tsx` (F46) and `CleaningJobCreate.cleaners.test.tsx` (F47). Each contains the line `vi.mock('@/features/cleaning-jobs/usePreferredTimeZone', () => ({` exactly once. The F45 file also contains `  it('starts with Contact and Property disabled and no Save button', () => {` and the line `    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()`.
4. **`cleaning_jobs` has no contact column** (`supabase/migrations/0022_cleaning_jobs.sql`: `id, schedule, client_id, property_id, cleaning_status_id, est_hours, cleaners_needed, rate, pets, description, created_at`). The form asks for a contact, so this plan adds a nullable `contact_id` (see Decisions).
5. Other columns the function fills: `est_hours` is `integer > 0`; `cleaners_needed` is `integer > 0` and **not null** (the form does not ask for it); `rate` is `numeric(10,2) >= 0`; `description` holds the Notes text; `cleaning_status_id` defaults to Booked. There is no company column: a client belongs to one company (`clients.company_id`).
6. Child tables (unique per pair): `cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)` and `cleaning_job_assignments (cleaning_job_id, cleaner_id)`. Admin and Super Admin can create in all of these tables; User can only read (`app_permissions` rows in the migrations `0007`, `0008`, `0019`, `0022`, `0024`, `0026`).
7. Pattern for a function that writes several tables: `supabase/migrations/0042_create_and_assign_cleaners.sql` (`language plpgsql`, `security invoker`, `set search_path = public`, `revoke execute ... from public, anon`, `grant execute ... to authenticated`). A refused insert raises SQLSTATE `42501`; a bad foreign key raises `23503`. pgTAP pattern: `supabase/tests/database/create_and_assign_cleaners.test.sql`.
8. The last migration is `0044_cleaning_status_sort.sql`, so the next number is `0045`. Seeds are in `supabase/seeds/`. `pnpm db:reset` runs `supabase db reset && pnpm db:types` and rewrites `src/types/database.types.ts`.
9. Web pattern: fetchers in `src/features/cleaning-jobs/api.ts` take the client as an argument; one React Query hook per function in `hooks.ts` (`cleaningJobKeys.all` is `['cleaning-jobs']`). `hooks.ts` starts with `import { keepPreviousData, useQuery } from '@tanstack/react-query'` and `import {\n  fetchCleanersForCleaningJob,` and contains the comment line `/** get_client_feedbacks_for_cleaning_job_id. Does nothing until a job id is given. */` once. `api.ts` has the line `import type { CleaningJobListRow, ClientFeedback, JobCleaner } from '@/types/db'` once.
10. `dayjs` is a dependency; its `utc` and `timezone` plugins ship with it (`dayjs/plugin/utc`, `dayjs/plugin/timezone`). The Create page already reads the user's preferred zone with `usePreferredTimeZone()`. The list shows dates in that zone, so a typed wall-clock time is read in that zone.
11. `CleanerCreate.tsx` shows the save pattern: `App.useApp()` for the message (static `message.error` does not render under React 19), `useNavigate` from `react-router`, `void navigate(...)`.
12. README line 34 ends with `E2E test scope: [0010 E2E Test Scope](docs/architecture/0010-E2E-Test-Scope.md).` The architecture folder has `0001` to `0010` (two files start with `0010`); the next free number is `0011`.

## Decisions already made (do not reopen)

- **Payload:** one `jsonb` argument, `p_payload`, because the new-client part is nested. Shape:

  ```json
  {
    "schedule": "2026-12-01T16:00:00.000Z",
    "company_id": "<uuid>",
    "cleaning_type_ids": ["<uuid>"],
    "est_hours": 3,
    "rate": 150,
    "notes": "text or null",
    "cleaner_ids": ["<uuid>"],
    "client":   { "id": "<uuid>" }  or  { "name": "text" },
    "contact":  { "id": "<uuid>" }  or  { "first_name": "", "last_name": "", "contact_no": "" },
    "property": { "id": "<uuid>" }  or  { "property_type_id": "<uuid>", "sqft": 1200, "address_line_1": "", "address_line_2": null, "city": "", "province_state": "", "postal_code": "", "country_code": "CA", "parking_instructions": null }
  }
  ```

- **New column `cleaning_jobs.contact_id`**, nullable (`references contacts (id) on delete set null`), with an index. Old jobs keep null. The function must save it, because the form requires a contact.
- **`cleaners_needed`** is set by the function to the number of distinct cleaners given, at least 1. (The form has no such field; this keeps the not-null column valid.)
- **Existing client:** the function checks that the client belongs to `company_id`, and that the contact and property belong to the client. Mismatch raises `23503`.
- **New client:** the client is created under `company_id`, then its contact and property, then the job.
- **New client name:** the form asks for a first and last name (T3C-F46). The web payload sends `client.name` as the two joined with one space, and the contact's `first_name` and `last_name` as those same two names, plus `contact_no`. The function takes the values as sent.
- **Cleaners must work for the company:** every id in `cleaner_ids` must be linked to `company_id` in `company_cleaners`, or the call fails with `23503`. (T3C-F47 only lists such cleaners; the function enforces it.)
- **Errors:** missing or invalid input raises `22023`; unknown ids raise `23503` (foreign keys or the checks above); a caller without permission gets `42501` from the table policies.
- **Security:** `security invoker`, so RLS and `has_permission` on every table decide, as in `0042`. `execute` is granted to `authenticated` only.
- **Save button:** the Refine `Create` save button, disabled until `form.validateFields({ validateOnly: true })` succeeds, with `loading` while saving.
- **Time zone:** the typed date and time are read as wall-clock time in the user's preferred zone, then sent as an ISO instant (UTC).
- **Notes:** blank becomes `null`.
- Result messages: success `Cleaning job created`, then go to `/cleaning-jobs`. Failure: the error message, form kept.
- Documented in `docs/architecture/0011-Create-Cleaning-Job-Function.md`.

**Open question (does not block):** should the list or a Show page display the contact? Not in this ticket.

## Out of scope

- Editing or deleting cleaning jobs, assigning cleaners after creation, notifications, showing the contact on the list, e2e tests.

## Steps

> **Changed after this plan was written (see `docs/architecture/0011-Create-Cleaning-Job-Function.md`, "Current definition").** The function in Step 1 is now replaced twice: `0046_create_cleaning_job_new_contact_property.sql` (an existing client can take a new contact and property) and `0047_create_cleaning_job_checks.sql` (no duplicate clients or contacts, a permission check first, plain messages, and the limits). Step 1's file is kept as committed. The pgTAP file now has 47 assertions, not 23 or 29. The web code has also changed: `createJobError.ts`, `useSaveReady.ts` and the route guard in `routes.tsx` were added after this plan.

### Step 0: check the earlier plans are done, and back up

```bash
git switch main
git log main --oneline --grep="Refs: T3C-F47" | wc -l
git switch -c feat/T3C-F48-Create-Cleaning-Job-Save
git branch --show-current
grep -q "cleaner_ids" src/features/cleaning-jobs/createJobForm.ts && echo "F47 ok"
test -f src/features/cleaning-jobs/components/CleanerAssignment.tsx && echo "F47 component ok"
grep -q "new_client" src/features/cleaning-jobs/createJobForm.ts && echo "F46 ok"
test -f src/features/cleaning-jobs/pages/CleaningJobCreate.tsx && echo "F45 ok"
grep -c "No Save button yet" src/features/cleaning-jobs/pages/CleaningJobCreate.tsx
pnpm vitest run src/features/cleaning-jobs
```

**Expect:** the `grep` count is `1` or more (F47 is merged to `main`), branch `feat/T3C-F48-Create-Cleaning-Job-Save`; output lines `F47 ok`, `F47 component ok`, `F46 ok`, `F45 ok`; the `grep -c` prints `1`; vitest 0 failed.

```bash
pnpm db:start
pnpm exec supabase db dump --local --data-only -f /tmp/dispatch-tracker-before-0045.sql
```

**Expect:** the stack is up and the dump file is written (this is only a safety copy of local data; the migration is additive). If Docker is not running, **stop and report**.

### Phase 1: database

#### Step 1: create `supabase/migrations/0045_create_cleaning_job.sql`

```sql
-- 0045_create_cleaning_job: save a cleaning job (and, for a new client, the client, contact and
-- property) in one call.

-- The Create Cleaning Job form asks for a contact, so a job can now record it. Nullable: jobs that
-- already exist have none. Deleting a contact keeps the job.
alter table public.cleaning_jobs
  add column contact_id uuid references public.contacts (id) on delete set null;

create index cleaning_jobs_contact_id_idx on public.cleaning_jobs (contact_id);

-- create_cleaning_job(p_payload): creates one cleaning job and returns its id.
--
-- p_payload is a jsonb object:
--   schedule, company_id, cleaning_type_ids[], est_hours, rate, notes (may be null),
--   cleaner_ids[] (may be empty or missing),
--   client   {id}  | {name}
--   contact  {id}  | {first_name, last_name, contact_no}
--   property {id}  | {property_type_id, sqft, address_line_1, address_line_2, city,
--                      province_state, postal_code, country_code, parking_instructions}
--
-- With client.id the job is for an existing client: the client must belong to company_id, and the
-- contact and property must belong to the client. Without it a new client is created under
-- company_id, with its contact and property.
--
-- A plpgsql function runs as one transaction, so if any step fails (an unknown cleaner id, say)
-- nothing is saved, not even a new client.
-- security invoker: every insert runs as the caller, so the RLS policies on clients, contacts,
-- properties, cleaning_jobs and the two child tables decide who may create. A User gets 42501.
-- Errors: 22023 for missing or invalid input, 23503 for an id that does not exist or does not match
-- (including a cleaner who does not work for company_id), 42501 when the caller may not create.
create or replace function public.create_cleaning_job(p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_client      jsonb := p_payload -> 'client';
  v_contact     jsonb := p_payload -> 'contact';
  v_property    jsonb := p_payload -> 'property';
  v_company_id  uuid := nullif(p_payload ->> 'company_id', '')::uuid;
  v_schedule    timestamptz := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_est_hours   integer := (p_payload ->> 'est_hours')::integer;
  v_rate        numeric := (p_payload ->> 'rate')::numeric;
  v_type_ids    uuid[];
  v_cleaner_ids uuid[];
  v_client_id   uuid;
  v_contact_id  uuid;
  v_property_id uuid;
  v_job_id      uuid;
begin
  select coalesce(array_agg(distinct t.id::uuid), '{}'::uuid[])
    into v_type_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaning_type_ids', '[]'::jsonb)) as t(id);

  select coalesce(array_agg(distinct c.id::uuid), '{}'::uuid[])
    into v_cleaner_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaner_ids', '[]'::jsonb)) as c(id);

  if v_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;
  if v_company_id is null
     or not exists (select 1 from public.companies where id = v_company_id) then
    raise exception 'Company % does not exist', v_company_id using errcode = '23503';
  end if;
  if v_est_hours is null or v_est_hours <= 0 then
    raise exception 'Estimated hours must be at least 1' using errcode = '22023';
  end if;
  if v_rate is null or v_rate < 0 then
    raise exception 'The rate must be 0 or more' using errcode = '22023';
  end if;
  if cardinality(v_type_ids) = 0 then
    raise exception 'Choose at least one cleaning type' using errcode = '22023';
  end if;
  -- Every cleaner must work for the chosen company (company_cleaners). An unknown id fails too.
  if exists (
    select 1
    from unnest(v_cleaner_ids) as u(cleaner_id)
    where not exists (
      select 1
      from public.company_cleaners cc
      where cc.company_id = v_company_id and cc.cleaner_id = u.cleaner_id
    )
  ) then
    raise exception 'Every cleaner must work for the chosen company' using errcode = '23503';
  end if;

  if nullif(v_client ->> 'id', '') is not null then
    -- Existing client: the client, contact and property must all match.
    v_client_id := (v_client ->> 'id')::uuid;
    v_contact_id := nullif(v_contact ->> 'id', '')::uuid;
    v_property_id := nullif(v_property ->> 'id', '')::uuid;

    if v_contact_id is null or v_property_id is null then
      raise exception 'A contact and a property are required for an existing client'
        using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.clients where id = v_client_id and company_id = v_company_id
    ) then
      raise exception 'Client % does not belong to company %', v_client_id, v_company_id
        using errcode = '23503';
    end if;
    if not exists (
      select 1 from public.contacts where id = v_contact_id and client_id = v_client_id
    ) then
      raise exception 'Contact % does not belong to client %', v_contact_id, v_client_id
        using errcode = '23503';
    end if;
    if not exists (
      select 1 from public.properties where id = v_property_id and client_id = v_client_id
    ) then
      raise exception 'Property % does not belong to client %', v_property_id, v_client_id
        using errcode = '23503';
    end if;
  else
    -- New client: create the client, then its contact and property.
    if nullif(trim(v_client ->> 'name'), '') is null then
      raise exception 'The client name is required' using errcode = '22023';
    end if;

    insert into public.clients (company_id, name)
    values (v_company_id, trim(v_client ->> 'name'))
    returning id into v_client_id;

    insert into public.contacts (client_id, first_name, last_name, contact_no)
    values (
      v_client_id,
      trim(v_contact ->> 'first_name'),
      trim(v_contact ->> 'last_name'),
      trim(v_contact ->> 'contact_no')
    )
    returning id into v_contact_id;

    insert into public.properties (
      client_id, property_type_id, sqft, address_line_1, address_line_2, city,
      province_state, postal_code, country_code, parking_instructions
    )
    values (
      v_client_id,
      (v_property ->> 'property_type_id')::uuid,
      (v_property ->> 'sqft')::double precision,
      trim(v_property ->> 'address_line_1'),
      nullif(trim(v_property ->> 'address_line_2'), ''),
      trim(v_property ->> 'city'),
      trim(v_property ->> 'province_state'),
      trim(v_property ->> 'postal_code'),
      upper(trim(v_property ->> 'country_code')),
      nullif(trim(v_property ->> 'parking_instructions'), '')
    )
    returning id into v_property_id;
  end if;

  insert into public.cleaning_jobs (
    schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate, description
  )
  values (
    v_schedule,
    v_client_id,
    v_property_id,
    v_contact_id,
    v_est_hours,
    greatest(1, cardinality(v_cleaner_ids)),
    v_rate,
    nullif(trim(p_payload ->> 'notes'), '')
  )
  returning id into v_job_id;

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select v_job_id, type_id from unnest(v_type_ids) as type_id;

  insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id)
  select v_job_id, cleaner_id from unnest(v_cleaner_ids) as cleaner_id;

  return v_job_id;
end;
$$;

revoke execute on function public.create_cleaning_job(jsonb) from public, anon;
grant  execute on function public.create_cleaning_job(jsonb) to authenticated;
```

#### Step 2: create `supabase/tests/database/create_cleaning_job.test.sql`

```sql
-- pgTAP: create_cleaning_job. Existing and new clients, optional cleaners, validation, access and
-- all-or-nothing.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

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

-- Fixture rows, inserted as the table owner (bypasses RLS).
insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'Test Co'),
  ('c0000000-0000-0000-0000-000000000002', 'Test Co 2');
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Existing Client'),
  ('c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'Other Client');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('c4000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'Pat', 'Lee', '555-0101'),
  ('c4000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000002', 'Sam', 'Roe', '555-0102');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA'),
  ('c6000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000002', 'c5000000-0000-0000-0000-000000000001', '2 Other Rd', 'Calgary', 'AB', 'T2P 1A1', 'CA');
insert into public.cleaning_types (id, name) values
  ('c7000000-0000-0000-0000-000000000001', 'Test Type A'),
  ('c7000000-0000-0000-0000-000000000002', 'Test Type B');
insert into public.cleaners (id, first_name, last_name) values
  ('c2000000-0000-0000-0000-000000000001', 'Zed', 'Adams'),
  ('c2000000-0000-0000-0000-000000000002', 'Amy', 'Brown'),
  ('c2000000-0000-0000-0000-000000000003', 'Cy', 'Cole');
-- Zed and Amy work for Test Co; Cy works only for Test Co 2.
insert into public.company_cleaners (cleaner_id, company_id) values
  ('c2000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('c2000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001'),
  ('c2000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000002');

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.create_cleaning_job('{}'::jsonb)$$,
  '42501',
  null,
  'anon cannot execute create_cleaning_job'
);
reset role;

-- Act as Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- Existing client, two cleaning types, two cleaners.
select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-01T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001", "c7000000-0000-0000-0000-000000000002"],
    "est_hours": 3, "rate": 150, "notes": "case existing",
    "cleaner_ids": ["c2000000-0000-0000-0000-000000000001", "c2000000-0000-0000-0000-000000000002"],
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  'an Admin can create a job for an existing client'
);

-- No cleaners at all: the job is still created.
select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-02T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "est_hours": 2, "rate": 80, "notes": "case no cleaners",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  'a job can be created with no cleaners'
);

-- New client, with a lower case country code and a blank second address line.
select lives_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-03T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "est_hours": 4, "rate": 200, "notes": "case new client",
    "cleaner_ids": ["c2000000-0000-0000-0000-000000000001"],
    "client": {"name": "Brand New Client"},
    "contact": {"first_name": "Nia", "last_name": "Fox", "contact_no": "555-0199"},
    "property": {"property_type_id": "c5000000-0000-0000-0000-000000000001", "sqft": 1200,
      "address_line_1": "9 New St", "address_line_2": null, "city": "Edmonton",
      "province_state": "AB", "postal_code": "T5J 0N3", "country_code": "ca",
      "parking_instructions": null}
  }'::jsonb)$$,
  'an Admin can create a job for a new client'
);

-- Invalid input and mismatches.
select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-04T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "est_hours": 2, "rate": 80, "notes": "case wrong contact",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000002"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '23503',
  null,
  'a contact of another client is rejected'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-04T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000002",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "est_hours": 2, "rate": 80, "notes": "case wrong company",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '23503',
  null,
  'a client that belongs to another company is rejected'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-04T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "est_hours": 0, "rate": 80, "notes": "case zero hours",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '22023',
  null,
  'zero estimated hours are rejected'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-04T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": [],
    "est_hours": 2, "rate": 80, "notes": "case no types",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '22023',
  null,
  'a job with no cleaning type is rejected'
);

-- A property type that does not exist fails the whole call, after the new client and its contact
-- were already inserted.
select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-05T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "est_hours": 2, "rate": 80, "notes": "case rollback",
    "cleaner_ids": ["c2000000-0000-0000-0000-000000000001"],
    "client": {"name": "Rollback Client"},
    "contact": {"first_name": "Rob", "last_name": "Back", "contact_no": "555-0100"},
    "property": {"property_type_id": "99999999-9999-9999-9999-999999999999", "sqft": 900,
      "address_line_1": "5 Back St", "address_line_2": null, "city": "Edmonton",
      "province_state": "AB", "postal_code": "T5J 0N3", "country_code": "CA",
      "parking_instructions": null}
  }'::jsonb)$$,
  '23503',
  null,
  'an unknown property type is rejected'
);

select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-05T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "est_hours": 2, "rate": 80, "notes": "case other company cleaner",
    "cleaner_ids": ["c2000000-0000-0000-0000-000000000003"],
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '23503',
  null,
  'a cleaner who works for another company is rejected'
);
reset role;

-- What the three good calls stored.
select is(
  (select count(*) from public.cleaning_jobs
    where description = 'case existing'
      and client_id = 'c1000000-0000-0000-0000-000000000001'
      and contact_id = 'c4000000-0000-0000-0000-000000000001'
      and property_id = 'c6000000-0000-0000-0000-000000000001'
      and est_hours = 3 and rate = 150 and cleaners_needed = 2
      and schedule = '2026-12-01 16:00:00+00'),
  1::bigint,
  'the existing client job stores the client, contact, property, hours, rate and cleaner count'
);

select is(
  (select count(*) from public.cleaning_job_assignments a
     join public.cleaning_jobs j on j.id = a.cleaning_job_id
    where j.description = 'case existing'),
  2::bigint,
  'the two cleaners are assigned'
);

select is(
  (select count(*) from public.cleaning_job_cleaning_types t
     join public.cleaning_jobs j on j.id = t.cleaning_job_id
    where j.description = 'case existing'),
  2::bigint,
  'both cleaning types are saved'
);

select is(
  (select cleaners_needed from public.cleaning_jobs where description = 'case no cleaners'),
  1,
  'a job with no cleaners still needs 1 cleaner'
);

select is(
  (select count(*) from public.cleaning_job_assignments a
     join public.cleaning_jobs j on j.id = a.cleaning_job_id
    where j.description = 'case no cleaners'),
  0::bigint,
  'a job with no cleaners has no assignments'
);

select is(
  (select count(*) from public.clients
    where name = 'Brand New Client' and company_id = 'c0000000-0000-0000-0000-000000000001'),
  1::bigint,
  'the new client is created under the chosen company'
);

select is(
  (select count(*) from public.contacts c
     join public.clients cl on cl.id = c.client_id
    where cl.name = 'Brand New Client' and c.first_name = 'Nia' and c.contact_no = '555-0199'),
  1::bigint,
  'the new client has its contact'
);

select is(
  (select count(*) from public.properties p
     join public.clients cl on cl.id = p.client_id
    where cl.name = 'Brand New Client' and p.address_line_1 = '9 New St'
      and p.country_code = 'CA' and p.address_line_2 is null and p.sqft = 1200),
  1::bigint,
  'the new client has its property, with the country code in capitals'
);

select is(
  (select count(*) from public.cleaning_jobs j
     join public.clients cl on cl.id = j.client_id
     join public.contacts c on c.id = j.contact_id and c.client_id = cl.id
     join public.properties p on p.id = j.property_id and p.client_id = cl.id
    where j.description = 'case new client' and cl.name = 'Brand New Client'),
  1::bigint,
  'the new client job is linked to the new client, contact and property'
);

-- The failed call left nothing behind.
select is(
  (select count(*) from public.clients where name = 'Rollback Client')
    + (select count(*) from public.cleaning_jobs where description = 'case rollback'),
  0::bigint,
  'a failed call saves no client and no job'
);

-- Act as Alice (User): RLS refuses the insert.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.create_cleaning_job('{
    "schedule": "2026-12-06T16:00:00.000Z",
    "company_id": "c0000000-0000-0000-0000-000000000001",
    "cleaning_type_ids": ["c7000000-0000-0000-0000-000000000001"],
    "est_hours": 2, "rate": 80, "notes": "case user",
    "client": {"id": "c1000000-0000-0000-0000-000000000001"},
    "contact": {"id": "c4000000-0000-0000-0000-000000000001"},
    "property": {"id": "c6000000-0000-0000-0000-000000000001"}
  }'::jsonb)$$,
  '42501',
  null,
  'a User cannot create a job through the function'
);
reset role;

select is(
  (select count(*) from public.cleaning_jobs where description = 'case user'),
  0::bigint,
  'the refused User call saved no job'
);

select * from finish();
rollback;
```

#### Step 3: apply it and regenerate the types

```bash
pnpm db:reset
```

**Expect:** `supabase db reset` applies `0045_create_cleaning_job.sql` with no error, reseeds, and `pnpm db:types` finishes. Then:

```bash
grep -c "create_cleaning_job" src/types/database.types.ts
grep -c "contact_id" src/types/database.types.ts
```

**Expect:** the first number is at least `1`, the second is at least `3` (the `Row`, `Insert` and `Update` types of `cleaning_jobs`).

#### Step 4: run the database tests

```bash
pnpm test:db
```

**Expect:** every file passes, including `create_cleaning_job.test.sql` (23 tests) and the existing `seed.test.sql`, `cleaning_jobs.test.sql` and `get_cleaning_jobs*.test.sql`. If one of the three `lives_ok` tests fails with `42501` for an Admin, an `app_permissions` row for a child table is missing: **stop and report** the exact output. Do not change grants or policies.

**Commits 1 (migration), 2 (pgTAP test), 3 (types).**

### Phase 2: payload, data access and hook

#### Step 5: create `src/features/cleaning-jobs/createJobPayload.ts`

```ts
import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import type { CleaningJobFormValues } from '@/features/cleaning-jobs/createJobForm'

dayjs.extend(utc)
dayjs.extend(timezone)

// A `type`, not an `interface`, so it can be sent where the generated Json type is expected.
export type CreateCleaningJobPayload = {
  schedule: string
  company_id: string
  cleaning_type_ids: string[]
  est_hours: number
  rate: number
  notes: string | null
  cleaner_ids: string[]
  client: { id: string } | { name: string }
  contact: { id: string } | { first_name: string; last_name: string; contact_no: string }
  property:
    | { id: string }
    | {
        property_type_id: string
        sqft: number
        address_line_1: string
        address_line_2: string | null
        city: string
        province_state: string
        postal_code: string
        country_code: string
        parking_instructions: string | null
      }
}

/**
 * The picked date and time is a wall-clock time, read in the time zone the user sees dates in.
 * Returns the matching instant as an ISO string (UTC).
 */
export function scheduleToIso(schedule: Dayjs, timeZone: string): string {
  return dayjs.tz(schedule.format('YYYY-MM-DD HH:mm:ss'), timeZone).toISOString()
}

function need<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Missing ${label}`)
  return value
}

function trimmed(value: string | undefined, label: string): string {
  return need(value, label).trim()
}

function blankToNull(value: string | undefined): string | null {
  const text = value?.trim() ?? ''
  return text === '' ? null : text
}

/**
 * Turns the validated form values into the payload of create_cleaning_job. Existing client: ids
 * only. New client: the typed-in first and last name (the client's name and the contact's name),
 * contact number and property. Throws if a required value is
 * missing, which the form's validation should already have stopped.
 */
export function buildCreateJobPayload(
  values: CleaningJobFormValues,
  timeZone: string,
): CreateCleaningJobPayload {
  const base = {
    schedule: scheduleToIso(need(values.schedule, 'date and time'), timeZone),
    company_id: need(values.company_id, 'company'),
    cleaning_type_ids: need(values.cleaning_type_ids, 'cleaning type'),
    est_hours: need(values.est_hours, 'estimated hours'),
    rate: need(values.rate, 'rate'),
    notes: blankToNull(values.notes),
    cleaner_ids: values.cleaner_ids ?? [],
  }

  if (values.new_client === undefined) {
    return {
      ...base,
      client: { id: need(values.client_id, 'client') },
      contact: { id: need(values.contact_id, 'contact') },
      property: { id: need(values.property_id, 'property') },
    }
  }

  const newClient = need(values.new_client, 'client name')
  const contact = need(values.new_contact, 'contact details')
  const property = need(values.new_property, 'property details')
  // The client's name and the contact's name are the same first and last name.
  const firstName = trimmed(newClient.first_name, 'first name')
  const lastName = trimmed(newClient.last_name, 'last name')
  return {
    ...base,
    client: { name: `${firstName} ${lastName}` },
    contact: {
      first_name: firstName,
      last_name: lastName,
      contact_no: trimmed(contact.contact_no, 'contact number'),
    },
    property: {
      property_type_id: need(property.property_type_id, 'property type'),
      sqft: need(property.sqft, 'square feet'),
      address_line_1: trimmed(property.address_line_1, 'address line 1'),
      address_line_2: blankToNull(property.address_line_2),
      city: trimmed(property.city, 'city'),
      province_state: trimmed(property.province_state, 'province or state'),
      postal_code: trimmed(property.postal_code, 'postal code'),
      country_code: trimmed(property.country_code, 'country code').toUpperCase(),
      parking_instructions: blankToNull(property.parking_instructions),
    },
  }
}
```

#### Step 6: create `src/features/cleaning-jobs/createJobPayload.test.ts`

```ts
import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import type { CleaningJobFormValues } from '@/features/cleaning-jobs/createJobForm'
import { buildCreateJobPayload, scheduleToIso } from '@/features/cleaning-jobs/createJobPayload'

describe('scheduleToIso', () => {
  it('reads the picked time as wall-clock time in the given zone', () => {
    const nineAm = dayjs('2026-12-01T09:00:00')
    expect(scheduleToIso(nineAm, 'America/Edmonton')).toBe('2026-12-01T16:00:00.000Z')
    expect(scheduleToIso(nineAm, 'UTC')).toBe('2026-12-01T09:00:00.000Z')
    expect(scheduleToIso(nineAm, 'Australia/Sydney')).toBe('2026-11-30T22:00:00.000Z')
  })

  it('follows daylight saving time', () => {
    expect(scheduleToIso(dayjs('2026-07-01T09:00:00'), 'America/Edmonton')).toBe(
      '2026-07-01T15:00:00.000Z',
    )
  })
})

const base: CleaningJobFormValues = {
  schedule: dayjs('2026-12-01T09:00:00'),
  company_id: 'co1',
  cleaning_type_ids: ['ct1', 'ct2'],
  est_hours: 3,
  rate: 150,
}

describe('buildCreateJobPayload: existing client', () => {
  it('sends ids for the client, contact and property', () => {
    expect(
      buildCreateJobPayload(
        {
          ...base,
          client_id: 'cl1',
          contact_id: 'k1',
          property_id: 'p1',
          cleaner_ids: ['z1'],
          notes: '  Bring ladder ',
        },
        'America/Edmonton',
      ),
    ).toEqual({
      schedule: '2026-12-01T16:00:00.000Z',
      company_id: 'co1',
      cleaning_type_ids: ['ct1', 'ct2'],
      est_hours: 3,
      rate: 150,
      notes: 'Bring ladder',
      cleaner_ids: ['z1'],
      client: { id: 'cl1' },
      contact: { id: 'k1' },
      property: { id: 'p1' },
    })
  })

  it('sends no cleaners and null notes when none were given', () => {
    const payload = buildCreateJobPayload(
      { ...base, client_id: 'cl1', contact_id: 'k1', property_id: 'p1', notes: '   ' },
      'UTC',
    )
    expect(payload.cleaner_ids).toEqual([])
    expect(payload.notes).toBeNull()
  })

  it('ignores typed-in new client values that are left over', () => {
    const payload = buildCreateJobPayload(
      {
        ...base,
        client_id: 'cl1',
        contact_id: 'k1',
        property_id: 'p1',
        new_contact: { contact_no: '555-0000' },
      },
      'UTC',
    )
    expect(payload.client).toEqual({ id: 'cl1' })
    expect(payload.contact).toEqual({ id: 'k1' })
  })
})

describe('buildCreateJobPayload: new client', () => {
  it('sends the client name, contact and property, trimmed, with blanks as null', () => {
    const payload = buildCreateJobPayload(
      {
        ...base,
        new_client: { first_name: ' Nia ', last_name: ' Fox ' },
        new_contact: { contact_no: '555-0199' },
        new_property: {
          property_type_id: 'pt1',
          sqft: 1200,
          address_line_1: ' 9 New St ',
          address_line_2: '  ',
          city: 'Edmonton',
          province_state: 'AB',
          postal_code: 'T5J 0N3',
          country_code: 'ca',
          parking_instructions: '',
        },
      },
      'UTC',
    )
    expect(payload.client).toEqual({ name: 'Nia Fox' })
    expect(payload.contact).toEqual({
      first_name: 'Nia',
      last_name: 'Fox',
      contact_no: '555-0199',
    })
    expect(payload.property).toEqual({
      property_type_id: 'pt1',
      sqft: 1200,
      address_line_1: '9 New St',
      address_line_2: null,
      city: 'Edmonton',
      province_state: 'AB',
      postal_code: 'T5J 0N3',
      country_code: 'CA',
      parking_instructions: null,
    })
  })
})

describe('buildCreateJobPayload: incomplete form', () => {
  it('throws when a required value is missing', () => {
    expect(() => buildCreateJobPayload({ ...base, client_id: 'cl1' }, 'UTC')).toThrow(
      'Missing contact',
    )
    expect(() =>
      buildCreateJobPayload({ ...base, company_id: undefined, client_id: 'cl1' }, 'UTC'),
    ).toThrow('Missing company')
    expect(() =>
      buildCreateJobPayload(
        {
          ...base,
          new_client: { first_name: 'Nia' },
          new_contact: { contact_no: '555-0199' },
          new_property: {},
        },
        'UTC',
      ),
    ).toThrow('Missing last name')
  })
})
```

**Gate:**

```bash
pnpm exec prettier --write src/features/cleaning-jobs/createJobPayload.ts src/features/cleaning-jobs/createJobPayload.test.ts
pnpm vitest run src/features/cleaning-jobs/createJobPayload.test.ts
```

**Expect:** 1 file passed, 8 tests passed. If a time zone result differs (for example the Sydney or Edmonton line), **stop and report** the printed values.

**Commit 4.**

#### Step 7: add the fetcher to `api.ts`

In `src/features/cleaning-jobs/api.ts`, find:

```ts
import type { CleaningJobListRow, ClientFeedback, JobCleaner } from '@/types/db'
```

Replace with:

```ts
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/createJobPayload'
import type { CleaningJobListRow, ClientFeedback, JobCleaner } from '@/types/db'
```

Then add this function at the **end** of `api.ts` (after `fetchClientFeedbacks`, leave one blank line before it):

```ts
/**
 * Calls create_cleaning_job: saves the job (and, for a new client, the client, contact and
 * property) in one database transaction, so either all of it is saved or none. Returns the new job's
 * id. The database rejects anyone who is not allowed to create cleaning jobs.
 */
export async function createCleaningJob(
  client: AppSupabaseClient,
  payload: CreateCleaningJobPayload,
): Promise<string> {
  const { data, error } = await client.rpc('create_cleaning_job', { p_payload: payload })
  if (error) throw new Error(error.message)
  return data
}
```

#### Step 8: add the hook to `hooks.ts`

In `src/features/cleaning-jobs/hooks.ts`:

(a) Find:

```ts
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  fetchCleanersForCleaningJob,
```

Replace with:

```ts
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createCleaningJob,
  fetchCleanersForCleaningJob,
```

(b) Find:

```ts
import { supabase } from '@/shared/supabase'
```

Replace with:

```ts
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/createJobPayload'
import { supabase } from '@/shared/supabase'
```

(c) Find:

```ts
/** get_client_feedbacks_for_cleaning_job_id. Does nothing until a job id is given. */
```

Replace with:

```ts
/** create_cleaning_job. After a save, every cached list of cleaning jobs is refreshed. */
export function useCreateCleaningJob() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateCleaningJobPayload) => createCleaningJob(supabase, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all }),
  })
}

/** get_client_feedbacks_for_cleaning_job_id. Does nothing until a job id is given. */
```

#### Step 9: test the fetcher and the hook

Create `src/features/cleaning-jobs/createCleaningJob.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createCleaningJob } from '@/features/cleaning-jobs/api'
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/createJobPayload'
import { useCreateCleaningJob } from '@/features/cleaning-jobs/hooks'
import type { AppSupabaseClient } from '@/shared/supabase'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

const payload: CreateCleaningJobPayload = {
  schedule: '2026-12-01T16:00:00.000Z',
  company_id: 'co1',
  cleaning_type_ids: ['ct1'],
  est_hours: 3,
  rate: 150,
  notes: null,
  cleaner_ids: [],
  client: { id: 'cl1' },
  contact: { id: 'k1' },
  property: { id: 'p1' },
}

describe('createCleaningJob', () => {
  it('calls create_cleaning_job once with the payload and returns the new id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'job-1', error: null }) }
    const id = await createCleaningJob(client as unknown as AppSupabaseClient, payload)
    expect(id).toBe('job-1')
    expect(client.rpc).toHaveBeenCalledTimes(1)
    expect(client.rpc).toHaveBeenCalledWith('create_cleaning_job', { p_payload: payload })
  })

  it('throws the database error message', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'Choose at least one cleaning type' } }),
    }
    await expect(
      createCleaningJob(client as unknown as AppSupabaseClient, payload),
    ).rejects.toThrow('Choose at least one cleaning type')
  })
})

describe('useCreateCleaningJob', () => {
  it('saves the job and refreshes the cached job lists', async () => {
    rpc.mockResolvedValue({ data: 'job-2', error: null })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useCreateCleaningJob(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(payload)
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(rpc).toHaveBeenCalledWith('create_cleaning_job', { p_payload: payload })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
  })

  it('reports the error and does not refresh the lists when the save fails', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'new row violates row-level security policy' } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useCreateCleaningJob(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(payload).catch(() => undefined)
    })

    await waitFor(() => {
      expect(result.current.isError).toBe(true)
    })
    expect(result.current.error?.message).toBe('new row violates row-level security policy')
    expect(invalidate).not.toHaveBeenCalled()
  })
})
```

**Gate:**

```bash
pnpm exec prettier --write src/features/cleaning-jobs/api.ts src/features/cleaning-jobs/hooks.ts src/features/cleaning-jobs/createCleaningJob.test.tsx
pnpm vitest run src/features/cleaning-jobs/createCleaningJob.test.tsx src/features/cleaning-jobs/api.test.ts src/features/cleaning-jobs/hooks.test.tsx
pnpm exec eslint src/features/cleaning-jobs && pnpm typecheck
```

**Expect:** the three files pass, 0 failed (`createCleaningJob.test.tsx` shows 4 passed); ESLint prints nothing; `tsc -b` exits 0. If `tsc` says `CreateCleaningJobPayload` is not assignable to `Json` in `api.ts`, or `create_cleaning_job` is not a known function name, **stop and report** the exact error (the second means Step 3 did not regenerate the types).

**Commit 5 (api and hook), commit 6 (test).**

### Phase 3: the Save button on the page

#### Step 10: edit `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`

Apply these edits in order. Each "find" text is one exact line of the file.

(a) Find:

```tsx
import { Create, useSelect } from '@refinedev/antd'
```

Replace with:

```tsx
import { useEffect, useState } from 'react'
import { Create, useSelect } from '@refinedev/antd'
```

(b) Find:

```tsx
import { Col, DatePicker, Divider, Form, Input, InputNumber, Row, Select } from 'antd'
```

Replace with:

```tsx
import { App, Col, DatePicker, Divider, Form, Input, InputNumber, Row, Select } from 'antd'
import { useNavigate } from 'react-router'
```

(c) Find:

```tsx
import { usePreferredTimeZone } from '@/features/cleaning-jobs/usePreferredTimeZone'
```

Replace with:

```tsx
import { buildCreateJobPayload } from '@/features/cleaning-jobs/createJobPayload'
import { useCreateCleaningJob } from '@/features/cleaning-jobs/hooks'
import { usePreferredTimeZone } from '@/features/cleaning-jobs/usePreferredTimeZone'
```

(d) Find:

```tsx
  const { timeZone } = usePreferredTimeZone()
```

Replace with:

```tsx
  const { timeZone } = usePreferredTimeZone()
  const navigate = useNavigate()
  // Static message.error does not render under React 19; use the App instance (as CleanerCreate does).
  const { message } = App.useApp()
  const { mutate: createJob, isPending } = useCreateCleaningJob()
  // Save stays disabled until every field that has to be filled in is valid.
  const formValues = Form.useWatch([], form)
  const [canSave, setCanSave] = useState(false)
  useEffect(() => {
    form.validateFields({ validateOnly: true }).then(
      () => {
        setCanSave(true)
      },
      () => {
        setCanSave(false)
      },
    )
  }, [form, formValues])
```

(e) Delete the comment line `// No Save button yet: saving arrives with T3C-F48.` (it sits just above the `<Create` line). If it is not there, find the matching comment and delete it by hand.

(f) Find:

```tsx
    <Create resource="cleaning_jobs" title="Create cleaning job" footerButtons={<></>}>
```

Replace with:

```tsx
    <Create
      resource="cleaning_jobs"
      title="Create cleaning job"
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        disabled: !canSave,
        loading: isPending,
      }}
    >
```

(g) Find:

```tsx
        layout="vertical"
```

Replace with:

```tsx
        layout="vertical"
        onFinish={(values) => {
          createJob(buildCreateJobPayload(values, timeZone), {
            onSuccess: () => {
              void message.success('Cleaning job created')
              void navigate('/cleaning-jobs')
            },
            onError: (error) => {
              void message.error(error.message)
            },
          })
        }}
```

#### Step 11: keep the three earlier page tests working

The page now uses a React Query hook, the router and `App.useApp()`, which the earlier page tests do not provide. In **each** of these three files:

- `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`
- `src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx`
- `src/features/cleaning-jobs/pages/CleaningJobCreate.cleaners.test.tsx`

find:

```tsx
vi.mock('@/features/cleaning-jobs/usePreferredTimeZone', () => ({
```

Replace with:

```tsx
vi.mock('@/features/cleaning-jobs/hooks', () => ({
  useCreateCleaningJob: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@/features/cleaning-jobs/usePreferredTimeZone', () => ({
```

Then, in `CleaningJobCreate.test.tsx` only: the Save button is now real in the app (this mock of `Create` does not draw it), so the old assertion is stale. Find:

```tsx
  it('starts with Contact and Property disabled and no Save button', () => {
```

Replace with:

```tsx
  it('starts with Contact and Property disabled', () => {
```

and find the line (inside that test):

```tsx
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()
```

and delete it.

**Gate:**

```bash
pnpm vitest run src/features/cleaning-jobs/pages
```

**Expect:** `CleaningJobCreate.test.tsx` 8 passed, `CleaningJobCreate.newClient.test.tsx` 9 passed, `CleaningJobCreate.cleaners.test.tsx` 3 passed, and `CleaningJobList.test.tsx` 19 passed (counts measured on `main` at `c5a52d0`), all 0 failed. Act warnings in the output are fine; failures are not. If an earlier test fails, **stop and report**.

#### Step 12: create the save test `src/features/cleaning-jobs/pages/CleaningJobCreate.save.test.tsx`

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'

const useSelect = vi.fn()
const createJob = vi.fn()
const navigate = vi.fn()
const useCreateCleaningJob = vi.fn()
const { messageSuccess, messageError } = vi.hoisted(() => ({
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

// The date picker is replaced by a plain input so the test can type a date; the message toasts come
// from App.useApp(), so the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const { default: dayjs } = await import('dayjs')
  return {
    ...antd,
    DatePicker: ({ id, onChange }: { id?: string; onChange?: (value: Dayjs) => void }) => (
      <input
        id={id}
        onChange={(event) => {
          onChange?.(dayjs(event.target.value))
        }}
      />
    ),
    App: {
      ...antd.App,
      useApp: () => ({ message: { success: messageSuccess, error: messageError } }),
    },
  }
})
vi.mock('@refinedev/antd', () => ({
  Create: ({
    children,
    saveButtonProps,
  }: {
    children: ReactNode
    saveButtonProps: { onClick: () => void; disabled?: boolean; loading?: boolean }
  }) => (
    <div>
      {children}
      <button
        onClick={saveButtonProps.onClick}
        disabled={saveButtonProps.disabled}
        data-loading={String(saveButtonProps.loading)}
      >
        Save
      </button>
    </div>
  ),
  useSelect: (args: unknown) => useSelect(args) as unknown,
}))
vi.mock('@refinedev/core', () => ({
  useList: () => ({
    result: {
      data: [
        {
          cleaner_id: 'z1',
          cleaners: { id: 'z1', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
        },
      ],
    },
  }),
}))
vi.mock('@/features/cleaning-jobs/hooks', () => ({
  useCreateCleaningJob: () => useCreateCleaningJob() as unknown,
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@/features/cleaning-jobs/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({
    timeZone: 'America/Edmonton',
    isLoaded: true,
    save: vi.fn(),
    isSaving: false,
  }),
}))

const OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [{ label: 'The Tidy Team', value: 'co1' }],
  cleaning_types: [{ label: 'Deep', value: 'ct1' }],
  clients: [{ label: 'Xavier Ashby', value: 'cl1' }],
  contacts: [{ label: 'Pat Lee', value: 'k1' }],
  properties: [{ label: '12 Maple Ridge Crescent, Edmonton, AB', value: 'p1' }],
}

beforeEach(() => {
  useSelect.mockImplementation((args: { resource: string }) => ({
    selectProps: { options: OPTIONS[args.resource] ?? [], showSearch: true },
  }))
  useCreateCleaningJob.mockReturnValue({ mutate: createJob, isPending: false })
})

async function choose(label: string, option: string) {
  await userEvent.click(screen.getByLabelText(label))
  await userEvent.click(await screen.findByTitle(option))
}

async function fillRequiredFields() {
  fireEvent.change(screen.getByLabelText('Date and time'), {
    target: { value: '2026-12-01T09:00' },
  })
  await choose('Company', 'The Tidy Team')
  await choose('Cleaning type', 'Deep')
  await choose('Client', 'Xavier Ashby')
  await vi.waitFor(() => {
    expect(screen.getByLabelText('Contact')).toBeEnabled()
  })
  await choose('Contact', 'Pat Lee')
  await choose('Property', '12 Maple Ridge Crescent, Edmonton, AB')
  await userEvent.type(screen.getByLabelText('Estimated hours'), '3')
  await userEvent.type(screen.getByLabelText('Rate (CAD)'), '150')
}

const EXPECTED_PAYLOAD = {
  schedule: '2026-12-01T16:00:00.000Z',
  company_id: 'co1',
  cleaning_type_ids: ['ct1'],
  est_hours: 3,
  rate: 150,
  notes: null,
  cleaner_ids: [],
  client: { id: 'cl1' },
  contact: { id: 'k1' },
  property: { id: 'p1' },
}

describe('CleaningJobCreate: save', () => {
  it('keeps Save disabled until every required field is valid', async () => {
    render(<CleaningJobCreate />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
  })

  it('saves once with the form values as the payload, with no cleaners assigned', async () => {
    render(<CleaningJobCreate />)
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    expect(createJob.mock.calls[0]?.[0]).toEqual(EXPECTED_PAYLOAD)
  })

  it('sends the assigned cleaners', async () => {
    render(<CleaningJobCreate />)
    await fillRequiredFields()
    await userEvent.click(screen.getByText('Zed Adams'))
    await userEvent.click(screen.getByRole('button', { name: /Add/ }))
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })
    expect(createJob.mock.calls[0]?.[0]).toEqual({ ...EXPECTED_PAYLOAD, cleaner_ids: ['z1'] })
  })

  it('shows a message and goes to the list after a successful save', async () => {
    render(<CleaningJobCreate />)
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })

    const options = createJob.mock.calls[0]?.[1] as { onSuccess: () => void }
    options.onSuccess()
    expect(messageSuccess).toHaveBeenCalledWith('Cleaning job created')
    expect(navigate).toHaveBeenCalledWith('/cleaning-jobs')
  })

  it('shows the error and stays on the form with its values when the save fails', async () => {
    render(<CleaningJobCreate />)
    await fillRequiredFields()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(createJob).toHaveBeenCalledTimes(1)
    })

    const options = createJob.mock.calls[0]?.[1] as { onError: (error: Error) => void }
    options.onError(new Error('Client does not belong to this company'))
    expect(messageError).toHaveBeenCalledWith('Client does not belong to this company')
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Estimated hours')).toHaveValue('3')
  })

  it('shows Save as loading while the save is running', async () => {
    useCreateCleaningJob.mockReturnValue({ mutate: createJob, isPending: true })
    render(<CleaningJobCreate />)
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('data-loading', 'true')
  })
})
```

**Gate:**

```bash
pnpm exec prettier --write src/features/cleaning-jobs/pages src/features/cleaning-jobs/pages/CleaningJobCreate.tsx
pnpm vitest run src/features/cleaning-jobs/pages
```

**Expect:** all page test files pass; `CleaningJobCreate.save.test.tsx` shows 6 passed. If a test fails because an option cannot be found (`findByTitle`), the fake date input cannot be typed into, or `Save` never becomes enabled, **stop and report** the failing test name and message. Do not loosen the assertions.

(`prettier --write src/features/cleaning-jobs/pages` also reformats `CleaningJobList.tsx`/`.test.tsx` if they are not already clean; run `git status --short` and `git checkout -- <file>` for any file this plan did not mean to touch, including those two.)

```bash
pnpm exec eslint src/features/cleaning-jobs && pnpm typecheck
```

**Expect:** ESLint prints nothing; `tsc -b` exits 0. If `tsc` rejects `saveButtonProps.disabled`, `mutate` options or `Form.useWatch([], form)`, **stop and report** the exact error.

**Commit 7 (page and all its tests together).**

### Phase 4: document the change

#### Step 13: create `docs/architecture/0011-Create-Cleaning-Job-Function.md`

```markdown
# 0011 Create cleaning job: one database function, one call

- Ticket: T3C-F45, T3C-F46, T3C-F47, T3C-F48
- Plans: `.claude/plans/T3C-F45-Create-Cleaning-Job-Existing-Clients.md`, `T3C-F46-Create-Cleaning-Job-New-Clients.md`, `T3C-F47-Create-Cleaning-Job-Assign-Cleaners.md`, `T3C-F48-Create-Cleaning-Job-Save.md`
- Date: 2026-12-01
- Status: implemented
- Builds on: [0003 Cleaning job data model](0003-Cleaning-Job-Data-Model.md), [0004 Cleaning jobs list function](0004-Cleaning-Jobs-List-Function.md)

## Summary

The Create Cleaning Job screen saves through one database function, `create_cleaning_job(p_payload jsonb)`. It creates the job and, for a new client, the client, contact and property, and it assigns the chosen cleaners. The browser never inserts into these tables directly.

## Why

A job for a new client touches up to six tables (clients, contacts, properties, cleaning_jobs, cleaning_job_cleaning_types, cleaning_job_assignments). Separate inserts from the browser could leave a client with no job if the second call failed. One plpgsql function runs as one transaction, so all of it is saved or none.

## How it works

- Input is one `jsonb` payload (shape in the comment above the function in `supabase/migrations/0045_create_cleaning_job.sql`). `client`, `contact` and `property` are each either `{ id }` (existing) or the new values.
- Existing client: the client must belong to the chosen company, and the contact and property must belong to the client, or the call fails with `23503`. New client: the client is created under the chosen company. The form's first and last name become the client's name (joined with a space) and the contact's name.
- Cleaners are optional. With none, the job is created with no assignments. `cleaners_needed` is set to the number of cleaners given, at least 1. Every cleaner must work for the chosen company (a `company_cleaners` link), or the call fails with `23503`.
- Errors: `22023` for missing or invalid input, `23503` for ids that do not exist or do not match, `42501` when the caller may not create (from the table policies).
- `security invoker`: RLS and `has_permission` on every table decide, as in [0001](0001-Role-Based-Access.md). Admin and Super Admin can create; User cannot. `execute` is granted to `authenticated` only.
- `cleaning_jobs.contact_id` is new (nullable, `on delete set null`): the form asks for a contact, so the job records it. Jobs created before this have none.
- Web: `buildCreateJobPayload` (`src/features/cleaning-jobs/createJobPayload.ts`) turns the form values into the payload and reads the picked date and time in the user's preferred time zone (see [0005](0005-Preferred-Time-Zone.md)); `createCleaningJob` in `api.ts` calls the function; `useCreateCleaningJob` in `hooks.ts` wraps it and refreshes the cached job lists. Save is disabled until every required field is valid.

## Known limits

- The Cleaning Jobs list does not show the contact yet.
- Cleaners cannot be assigned after the job is created, and jobs cannot be edited, from this screen.
- The screen offers only the chosen company's cleaners, so a cleaner who works for several companies appears under each.
```

#### Step 14: link it from the README

In `README.md`, find:

```
E2E test scope: [0010 E2E Test Scope](docs/architecture/0010-E2E-Test-Scope.md).
```

Replace with:

```
E2E test scope: [0010 E2E Test Scope](docs/architecture/0010-E2E-Test-Scope.md). Create cleaning job: [0011 Create cleaning job function](docs/architecture/0011-Create-Cleaning-Job-Function.md).
```

**Gate:**

```bash
pnpm exec prettier --check README.md docs/architecture/0011-Create-Cleaning-Job-Function.md
```

**Expect:** `All matched files use Prettier code style!`. If it reports a file, run `pnpm exec prettier --write` on that file only.

**Commit 8.**

### Phase 5: the full gate

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm test:db
pnpm exec prettier --check src/features/cleaning-jobs src/app/providers
```

**Expect:** ESLint clean, `tsc -b` exits 0, vitest 0 failed, every pgTAP file passes, `All matched files use Prettier code style!`. (`pnpm test:all` also runs the Deno and Playwright suites; run it too if the full stack is up, and report any failure.)

**Manual look (does not gate commits):** `pnpm dev`, sign in as `admin@example.com`, open `/cleaning-jobs/create`.

1. Fill an existing-client job with no cleaners and click **Save**: the list opens with the new job and a "Cleaning job created" message; the Address column shows the property.
2. Create a job for a new client (enroll a name, fill contact and property, assign one cleaner): the job appears; the new client shows on the Clients screen.
3. Sign in as `user@example.com`: no Create button on the list; opening `/cleaning-jobs/create` and saving shows the database error and keeps the form.

## Rollback

The migration only adds a nullable column, an index and a function. To undo on a local database, add a new migration (never edit `0045`) that runs:

```sql
drop function if exists public.create_cleaning_job(jsonb);
drop index if exists public.cleaning_jobs_contact_id_idx;
alter table public.cleaning_jobs drop column if exists contact_id;
```

then `pnpm db:reset`. The safety dump from Step 0 is `/tmp/dispatch-tracker-before-0045.sql`. For the web code, revert this plan's commits (`git revert`), or delete the unpushed branch and cut it again from `main`.

## Conventional commits

Own branch: `feat/T3C-F48-Create-Cleaning-Job-Save`, cut from `main` after T3C-F47 is merged. One PR for this ticket.

1. `feat(db): add create_cleaning_job and cleaning_jobs.contact_id`
   Stage: `supabase/migrations/0045_create_cleaning_job.sql`
   Body: `One transaction saves the job, a new client with its contact and property, and the cleaners.`
   Footer: `Refs: T3C-F48`, then `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
2. `test(db): cover create_cleaning_job`
   Stage: `supabase/tests/database/create_cleaning_job.test.sql`
   Footer: `Refs: T3C-F48`, then the `Co-Authored-By` line.
3. `chore(web): regenerate database types`
   Stage: `src/types/database.types.ts`
   Footer: `Refs: T3C-F48`, then the `Co-Authored-By` line.
4. `feat(web): build the create cleaning job payload`
   Stage: `src/features/cleaning-jobs/createJobPayload.ts`, `src/features/cleaning-jobs/createJobPayload.test.ts`
   Footer: `Refs: T3C-F48`, then the `Co-Authored-By` line.
5. `feat(web): call create_cleaning_job from a hook`
   Stage: `src/features/cleaning-jobs/api.ts`, `src/features/cleaning-jobs/hooks.ts`
   Footer: `Refs: T3C-F48`, then the `Co-Authored-By` line.
6. `test(web): cover the create cleaning job fetcher and hook`
   Stage: `src/features/cleaning-jobs/createCleaningJob.test.tsx`
   Footer: `Refs: T3C-F48`, then the `Co-Authored-By` line.
7. `feat(web): save the cleaning job from the create screen`
   Stage: `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`, `src/features/cleaning-jobs/pages/CleaningJobCreate.save.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobCreate.cleaners.test.tsx`
   Body: `The page and its tests are one commit: the earlier page tests need the new mocks, so a split would leave a red commit.`
   Footer: `Refs: T3C-F48`, then the `Co-Authored-By` line.
8. `docs(agents): document the create cleaning job function`
   Stage: `docs/architecture/0011-Create-Cleaning-Job-Function.md`, `README.md`
   Body: `The repo lists no docs scope, so this uses agents, the scope for repo guidance.`
   Footer: `Refs: T3C-F48`, then the `Co-Authored-By` line.
9. `docs(plans): add the T3C-F48 plan`
   Stage: `.claude/plans/T3C-F48-Create-Cleaning-Job-Save.md`
   Footer: `Refs: T3C-F48`, then the `Co-Authored-By` line.

PR title for this ticket: `feat(web): create cleaning jobs from the Cleaning Jobs screen`
