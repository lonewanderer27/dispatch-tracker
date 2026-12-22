# T3C-F49 Edit cleaning job screen (save to database), with pets

> **Status: APPROVED for implementation (2026-12-03).**
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Order of work

Do the steps in the order written; these dependencies are why:

- Phase 1 (database) first: Steps 1 and 1A regenerate `src/types/database.types.ts`, which the web code needs.
- Step 6 (rename the error module) before Step 7 (the update call imports `jobSaveError`).
- Step 8A (the `keptCleaners` prop) before Step 8B (the shared cleaners component passes it).
- Step 8B (shared components) before Step 8C (pets uses `JobPetsField`) and Step 9 (the Edit page uses them all).
- Commits follow the list at the end; each leaves lint, typecheck and the tests green.

## Why

- T3C-F49: "Cleaning Jobs: Edit Screen (Save to Database)". A dispatcher opens a job from the list, changes it and saves it. Today a job can only be created (T3C-F48) and read; there is no edit route and no way to change one.
- The save follows the pattern of the client save (T3C-F53/F54, `save_client`): **one database function does the whole save in one transaction**, a one-file `api/` function calls it with the client as argument, and the page calls it directly with a local `saving` flag, then invalidates the lists. No `useMutation` hook.

## Facts (verified 2026-12-03)

1. Branch `main`, only `deno.lock` modified. Latest migration is `supabase/migrations/0049_client_rpcs.sql`; the next free number is `0050`.
2. `save_client` (`0049`) is `security invoker`, checks `has_permission('clients', 'update')` first (42501), keeps links already saved, only checks that **newly added** cleaners work for the company (23503), deletes links not chosen and inserts missing ones with `on conflict do nothing`. `src/features/clients/api/saveClient.ts` calls it with `client.rpc('save_client', {...})` and throws `new Error(error.message)`. `ClientEdit.tsx` calls it from `onFinish` with `useState` `saving`, then `invalidate({ resource, invalidates: ['list'] })`, `message.success`, `navigate`.
3. `create_cleaning_job` (`0047`) shows the rules to repeat: `est_hours` whole 1 to 24, `rate` 0 to 99999999.99, notes at most 2000 characters, at least one cleaning type and all of them must exist, `cleaners_needed = greatest(1, cardinality(cleaner_ids))`, notes saved as `description` (`nullif(trim(...), '')`), error messages are plain English with no ids.
4. `cleaning_jobs` columns: `id, schedule, client_id, property_id, cleaning_status_id, est_hours, cleaners_needed, rate, pets, description, created_at, contact_id` (nullable, `on delete set null`). RLS update policy uses `has_permission('cleaning_jobs','update')`; Admin and Super Admin have it, User does not. `cleaning_job_assignments` (unique `(cleaning_job_id, cleaner_id)`) and `cleaning_job_cleaning_types` (unique `(cleaning_job_id, cleaning_type_id)`) both cascade on job delete and grant insert/update/delete to Admin and Super Admin only.
5. `cleaning_statuses` has `id, name, color_motif` and `sort_order integer not null` (added in `0044_cleaning_status_sort.sql`; the list's status sort uses it). Fixed ids `10000000-0000-0000-0000-00000000000{1..4}` = Booked, Confirmed, In Progress, Done.
6. `src/features/cleaning-jobs/routes.tsx` has `resource { name: 'cleaning_jobs', list, create }` and a `create` route wrapped in `<CanAccess resource="cleaning_jobs" action="create" fallback={<Navigate to="/cleaning-jobs" replace />}>`. No `edit`.
7. `accessControlProvider.ts`: `cleaning_jobs` is in `ADMIN_WRITE_ONLY`; any action except `list`/`show` (so `edit` too) needs Admin or Super Admin.
8. `CleaningJobList.tsx` renders `Table<CleaningJobListRow>` with columns Assignee, Company, Status, Scheduled Date, Client Name, Address, Cleaning Type, Notes, Feedback, Rating, Rate (CAD). No actions column. `ClientList.tsx` uses `<EditButton hideText size="small" recordItemId={record.id} />` from `@refinedev/antd`.
9. `CleaningJobCreate.tsx` is the form to mirror: `Form.useForm`, `usePreferredTimeZone()` (`{ timeZone, isLoaded }`), `useSaveReady(form, formValues)`, `App.useApp()` for `message`, a `savingRef` double-submit guard, `useSelect` for `cleaning_types`, `<CleanerAssignment companyId clientId />`, `FIELD_COL`, constants `MAX_HOURS = 24` and `MAX_RATE = 99999999.99` declared at the top of the file.
10. `createJobPayload.ts` exports `scheduleToIso(schedule: Dayjs, timeZone)` and extends dayjs with `utc` and `timezone`. `createJobForm.ts` exports `contactLabel`, `propertyLabel`, `FIELD_COL`. `createJobError.ts` exports `CreateJobError(message, code)` and `createJobErrorMessage(error)`; its `42501` case says "create cleaning jobs". Used by `createCleaningJob.ts`, `CleaningJobCreate.tsx`, `createJobError.test.ts`, `createCleaningJob.test.ts` and `CleaningJobCreate.save.test.tsx`. The names say "create", but the edit save needs the same error handling.
11. `cleaningJobKeys.all = ['cleaning-jobs']` is what the list's React Query cache uses; `useCreateCleaningJob` invalidates it. The list is not a Refine list, so a save must invalidate this key, not only the Refine one.
12. PostgREST embeds work through `meta.select` on a Refine `useOne`/`useList` (`ClientList` does it). `cleaning_jobs` has foreign keys to `clients`, and child tables point at `cleaning_jobs`, so `clients(...)`, `cleaning_job_cleaning_types(...)` and `cleaning_job_assignments(...)` embed.
13. pgTAP fixtures to copy are in `supabase/tests/database/create_cleaning_job.test.sql` lines 35 to 42 (`property_types (id, name)`, `properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code)`, `cleaning_types (id, name)`) and the identity/role block in `client_rpcs.test.sql` lines 9 to 20.

## Decisions already made (do not reopen)

- **Pets** (`cleaning_jobs.pets`, text, optional, at most 500 characters) is a field on **both** screens: the new Edit screen and the existing Create screen (which never saved it). It is the **last item of the Client section**, a full-width two-row text area labelled "Pets", placeholder "Optional, for example two dogs, one is nervous". Saved by `update_cleaning_job` (payload key `pets`, blank saved as null) and by `create_cleaning_job`, which gets a new migration `0051_create_cleaning_job_pets.sql` that replaces the function from `0047` with the `pets` key added. The list does not show pets (out of scope).

- **Editable fields:** date and time, status, cleaning types, contact, property, estimated hours, rate, notes, assigned cleaners.
- **Not editable:** company and client (shown as read-only text). Changing them would mean re-picking the contact, property and cleaners; a mistaken client is fixed by creating a new job. Creating a new contact or property from the edit screen is out of scope: the user picks among the client's existing ones.
- One new function `update_cleaning_job(p_job_id uuid, p_payload jsonb) returns uuid`, `security invoker`, in `0050_update_cleaning_job.sql`. Permission check first (`has_permission('cleaning_jobs','update')`, 42501). Locks the job row (`for update`) so two saves do not interleave.
- Child rows are **diffed, not replaced**: delete the ones not chosen, insert the missing ones with `on conflict do nothing`. Existing assignments are kept as they are, and **only newly added cleaners** must work for the job's company (same rule as `save_client`; a cleaner who has since left the company stays on old jobs, as `remove_cleaner_company_keeps_jobs.test.sql` requires).
- `cleaners_needed = greatest(1, cardinality(chosen cleaners))`, as in create.
- Contact is **required**, like the property (the create screen requires it too). A job made before `0045` has no contact, so its edit screen opens with Contact empty and Save stays off until one is chosen. A contact and the property must belong to the job's client (23503 otherwise); a missing contact is 22023 `Choose the contact`.
- Payload keys: `schedule` (ISO), `cleaning_status_id`, `cleaning_type_ids[]`, `est_hours`, `rate`, `notes` (nullable), `pets` (nullable), `cleaner_ids[]`, `contact_id`, `property_id`.
- **The create and the edit save share one error module, so it gets a neutral name.** `createJobError.ts` is renamed `jobSaveError.ts`, `CreateJobError` becomes `JobSaveError` and `createJobErrorMessage` becomes `jobSaveErrorMessage`, by a plain rename in its own commit with no behaviour change (Step 7). `jobSaveErrorMessage` then gets an optional second argument `action: 'create' | 'change' = 'create'` that only changes the 42501 sentence.
- **The Create screen still calls only `create_cleaning_job`; only the Edit screen calls `update_cleaning_job`.** What they share is the form, so the shared pieces are neutral components, not "create" or "edit" ones (Step 8A): `JobWhenFields`, `JobDetailFields`, `JobPetsField` and `JobCleanersFields` in `src/features/cleaning-jobs/components/`. The Client section differs too much to share (the create client modes against the read-only client and plain selects), so each page keeps its own. `createJobForm.ts` keeps its name: it holds the Create form's types and also helpers both screens use (`FIELD_COL`, labels, limits); renaming it is out of scope.
- Page: `CleaningJobEdit.tsx`, route `/cleaning-jobs/edit/:id`, behind `CanAccess action="edit"` with the same fallback as create. Loaded with `useOne` and `meta.select`, no extra request per child. The form is filled once, after both the job and the preferred time zone have loaded; Save stays off until then (a save before it would send empty cleaners and remove the saved ones).
- The list gets an Actions column with `<EditButton hideText size="small" recordItemId={record.id} resource="cleaning_jobs" />`, hidden for a User by Refine's access control.
- Status options are sorted by `sort_order` ascending (Booked, Confirmed, In Progress, Done), the life-cycle order the list's status sort uses.
- No new architecture decision file: this adds one more RPC of the kind `0011` and `0049` already describe. `AGENTS.md` gets one line (Step 12).

- **A cleaner who left the company stays visible and locked.** The cleaners already on the job are loaded with it (with their names). One who no longer works for the company is still listed under Assigned, tagged "No longer with the company", disabled: they cannot be moved back to Available, so they cannot be removed. They are always sent in `cleaner_ids`, and `update_cleaning_job` keeps them (it only checks newly added cleaners). `CleanerAssignment` gets an optional `keptCleaners` prop for this; the create screen does not pass it.

## Out of scope

- Changing company or client, creating a contact or property while editing, deleting a job, showing pets in the list, areas and items, feedback, the show page, status change history (`cleaning_job_updates`).

## Steps

### Step 0: Preconditions

```bash
git status --short && git branch --show-current && ls supabase/migrations | tail -1 && grep -c "get_cleaning_jobs" src/types/database.types.ts && pnpm db:start
```

Expect: only `deno.lock` modified; `main` (or your start branch); `0049_client_rpcs.sql`; a number 1 or more; the stack starts. Otherwise **stop and report**. Then `git switch -c feat/T3C-F49-Edit-Cleaning-Job-Save`.

### Phase 1: database

### Step 1: Create `supabase/migrations/0050_update_cleaning_job.sql` (new, in full)

```sql
-- 0050_update_cleaning_job: save a change to one cleaning job in one call (T3C-F49).
--
-- update_cleaning_job(p_job_id, p_payload) updates the job and its cleaning types and assigned
-- cleaners together, so either all of it is saved or none. The company and client of a job are not
-- changed here.
--
-- p_payload is a jsonb object:
--   schedule, cleaning_status_id, cleaning_type_ids[], est_hours, rate, notes (may be null),
--   pets (may be null or missing), cleaner_ids[] (may be empty or missing), contact_id, property_id
--
-- Cleaning types and cleaners are diffed: rows not chosen any more are deleted, missing ones are
-- inserted, the rest are left alone. A cleaner newly added must work for the job's company; one
-- already assigned stays even if they have left the company since.
--
-- security invoker: every statement runs as the caller, so the RLS policies decide who may write.
-- The permission check runs first, so a user without it gets 42501 whatever else is wrong.
-- Errors are plain English, with no ids:
--   42501 no permission; 22023 invalid or missing input; 23503 the job, a status, a cleaning type,
--   a cleaner, the contact or the property no longer exists or does not match.
create or replace function public.update_cleaning_job(p_job_id uuid, p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_client_id   uuid;
  v_company_id  uuid;
  v_status_id   uuid;
  v_schedule    timestamptz;
  v_est_hours   numeric;
  v_rate        numeric;
  v_contact_id  uuid;
  v_property_id uuid;
  v_type_ids    uuid[];
  v_cleaner_ids uuid[];
  v_new_ids     uuid[];
  v_found       integer;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;

  -- The job and its client's company. The job row is locked until the transaction ends.
  select j.client_id, cl.company_id
    into v_client_id, v_company_id
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  v_schedule    := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_status_id   := nullif(p_payload ->> 'cleaning_status_id', '')::uuid;
  v_est_hours   := nullif(p_payload ->> 'est_hours', '')::numeric;
  v_rate        := nullif(p_payload ->> 'rate', '')::numeric;
  v_contact_id  := nullif(p_payload ->> 'contact_id', '')::uuid;
  v_property_id := nullif(p_payload ->> 'property_id', '')::uuid;

  select coalesce(array_agg(distinct t.id::uuid) filter (where t.id is not null), '{}'::uuid[])
    into v_type_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaning_type_ids', '[]'::jsonb)) as t(id);

  select coalesce(array_agg(distinct c.id::uuid) filter (where c.id is not null), '{}'::uuid[])
    into v_cleaner_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaner_ids', '[]'::jsonb)) as c(id);

  if v_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;
  if v_est_hours is null or v_est_hours < 1 or v_est_hours > 24 or v_est_hours <> trunc(v_est_hours) then
    raise exception 'Estimated hours must be a whole number from 1 to 24' using errcode = '22023';
  end if;
  if v_rate is null or v_rate < 0 or v_rate > 99999999.99 then
    raise exception 'The rate must be from 0 to 99999999.99' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'notes', '')) > 2000 then
    raise exception 'Notes can be at most 2000 characters' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'pets', '')) > 500 then
    raise exception 'Pets can be at most 500 characters' using errcode = '22023';
  end if;

  if v_status_id is null
     or not exists (select 1 from public.cleaning_statuses where id = v_status_id) then
    raise exception 'That status is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  if cardinality(v_type_ids) = 0 then
    raise exception 'Choose at least one cleaning type' using errcode = '22023';
  end if;
  select count(*) into v_found from public.cleaning_types where id = any(v_type_ids);
  if v_found <> cardinality(v_type_ids) then
    raise exception 'A cleaning type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  if v_property_id is null
     or not exists (
       select 1 from public.properties where id = v_property_id and client_id = v_client_id
     ) then
    raise exception 'That property does not belong to this client. Pick the property again.'
      using errcode = '23503';
  end if;
  if v_contact_id is null then
    raise exception 'Choose the contact' using errcode = '22023';
  end if;
  if not exists (
       select 1 from public.contacts where id = v_contact_id and client_id = v_client_id
     ) then
    raise exception 'That contact does not belong to this client. Pick the contact again.'
      using errcode = '23503';
  end if;

  -- Only cleaners not yet on the job must work for the company. The company_cleaners rows are
  -- locked (for share) until the transaction ends, as in create_cleaning_job.
  select coalesce(array_agg(c), '{}'::uuid[])
    into v_new_ids
    from unnest(v_cleaner_ids) as c
   where not exists (
     select 1 from public.cleaning_job_assignments a
      where a.cleaning_job_id = p_job_id and a.cleaner_id = c
   );
  if cardinality(v_new_ids) > 0 then
    perform 1
      from public.company_cleaners cc
     where cc.company_id = v_company_id and cc.cleaner_id = any(v_new_ids)
       for share;
    select count(*) into v_found
      from public.company_cleaners cc
     where cc.company_id = v_company_id and cc.cleaner_id = any(v_new_ids);
    if v_found <> cardinality(v_new_ids) then
      raise exception 'Some cleaners do not work for this company. Remove them and try again.'
        using errcode = '23503';
    end if;
  end if;

  update public.cleaning_jobs
     set schedule           = v_schedule,
         cleaning_status_id = v_status_id,
         property_id        = v_property_id,
         contact_id         = v_contact_id,
         est_hours          = v_est_hours::integer,
         cleaners_needed    = greatest(1, cardinality(v_cleaner_ids)),
         rate               = v_rate,
         description        = nullif(trim(p_payload ->> 'notes'), ''),
         pets               = nullif(trim(p_payload ->> 'pets'), '')
   where id = p_job_id;

  delete from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_job_id and not (t.cleaning_type_id = any(v_type_ids));
  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
    select p_job_id, type_id from unnest(v_type_ids) as type_id
    on conflict (cleaning_job_id, cleaning_type_id) do nothing;

  delete from public.cleaning_job_assignments a
   where a.cleaning_job_id = p_job_id and not (a.cleaner_id = any(v_cleaner_ids));
  insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id)
    select p_job_id, cleaner_id from unnest(v_cleaner_ids) as cleaner_id
    on conflict (cleaning_job_id, cleaner_id) do nothing;

  return p_job_id;
end;
$$;

revoke execute on function public.update_cleaning_job(uuid, jsonb) from public, anon;
grant  execute on function public.update_cleaning_job(uuid, jsonb) to authenticated;
```

Gate:

```bash
pnpm db:reset && git status --short
```

Expect: the reset succeeds; `src/types/database.types.ts` is modified (it now has `update_cleaning_job` with `Args: { p_job_id: string; p_payload: Json }` and `Returns: string`) next to the new migration. Run `grep -n "update_cleaning_job" src/types/database.types.ts` and expect one match.

### Step 1A: Create `supabase/migrations/0051_create_cleaning_job_pets.sql` (new, in full)

It replaces `create_cleaning_job` from `0047` with two additions, marked below: the `pets` length check and the `pets` column in the insert. Everything else is the `0047` function unchanged.

```sql
-- 0051_create_cleaning_job_pets: create_cleaning_job also saves the job's pets (T3C-F49).
-- Replaces the function from 0047; the signature and grants stay the same. The payload gains an
-- optional `pets` (text, may be null or missing, at most 500 characters), saved to
-- cleaning_jobs.pets. Everything else is as in 0047.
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
  v_company_id  uuid;
  v_schedule    timestamptz;
  v_est_hours   numeric;
  v_rate        numeric;
  v_sqft        double precision;
  v_name        text;
  v_type_ids    uuid[];
  v_cleaner_ids uuid[];
  v_found       integer;
  v_client_id   uuid;
  v_contact_id  uuid;
  v_property_id uuid;
  v_job_id      uuid;
begin
  if not public.has_permission('cleaning_jobs', 'create') then
    raise exception 'You do not have permission to create cleaning jobs' using errcode = '42501';
  end if;

  v_company_id := nullif(p_payload ->> 'company_id', '')::uuid;
  v_schedule := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_est_hours := nullif(p_payload ->> 'est_hours', '')::numeric;
  v_rate := nullif(p_payload ->> 'rate', '')::numeric;

  select coalesce(array_agg(distinct t.id::uuid) filter (where t.id is not null), '{}'::uuid[])
    into v_type_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaning_type_ids', '[]'::jsonb)) as t(id);

  select coalesce(array_agg(distinct c.id::uuid) filter (where c.id is not null), '{}'::uuid[])
    into v_cleaner_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaner_ids', '[]'::jsonb)) as c(id);

  if v_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;
  if v_company_id is null
     or not exists (select 1 from public.companies where id = v_company_id) then
    raise exception 'That company no longer exists' using errcode = '23503';
  end if;
  if v_est_hours is null or v_est_hours < 1 or v_est_hours > 24 or v_est_hours <> trunc(v_est_hours) then
    raise exception 'Estimated hours must be a whole number from 1 to 24' using errcode = '22023';
  end if;
  if v_rate is null or v_rate < 0 or v_rate > 99999999.99 then
    raise exception 'The rate must be from 0 to 99999999.99' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'notes', '')) > 2000 then
    raise exception 'Notes can be at most 2000 characters' using errcode = '22023';
  end if;
  if char_length(coalesce(p_payload ->> 'pets', '')) > 500 then
    raise exception 'Pets can be at most 500 characters' using errcode = '22023';
  end if;

  if cardinality(v_type_ids) = 0 then
    raise exception 'Choose at least one cleaning type' using errcode = '22023';
  end if;
  select count(*) into v_found from public.cleaning_types where id = any(v_type_ids);
  if v_found <> cardinality(v_type_ids) then
    raise exception 'A cleaning type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  -- Every cleaner must work for the chosen company. The rows are locked (for share) until the
  -- transaction ends, so a cleaner cannot be unlinked from the company between this check and the
  -- insert.
  perform 1
    from public.company_cleaners cc
   where cc.company_id = v_company_id and cc.cleaner_id = any(v_cleaner_ids)
   for share;
  select count(*) into v_found
    from public.company_cleaners cc
   where cc.company_id = v_company_id and cc.cleaner_id = any(v_cleaner_ids);
  if v_found <> cardinality(v_cleaner_ids) then
    raise exception 'Some cleaners do not work for this company any more. Remove them and try again.'
      using errcode = '23503';
  end if;

  -- Client: an existing one of this company, or a new one that is not a duplicate.
  if nullif(v_client ->> 'id', '') is not null then
    v_client_id := (v_client ->> 'id')::uuid;
    if not exists (
      select 1 from public.clients where id = v_client_id and company_id = v_company_id
    ) then
      raise exception 'That client is not in the chosen company. Pick the client again.'
        using errcode = '23503';
    end if;
  else
    v_name := trim(v_client ->> 'name');
    if nullif(v_name, '') is null then
      raise exception 'The client name is required' using errcode = '22023';
    end if;
    if char_length(v_name) > 201 then
      raise exception 'The client name is too long' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.clients
       where company_id = v_company_id and lower(btrim(name)) = lower(btrim(v_name))
    ) then
      raise exception 'A client with this name already exists for this company. Pick them from the list.'
        using errcode = '23505';
    end if;
    insert into public.clients (company_id, name)
    values (v_company_id, v_name)
    returning id into v_client_id;
  end if;

  -- Contact: an existing contact of this client, or a new one that is not a duplicate.
  if nullif(v_contact ->> 'id', '') is not null then
    v_contact_id := (v_contact ->> 'id')::uuid;
    if not exists (
      select 1 from public.contacts where id = v_contact_id and client_id = v_client_id
    ) then
      raise exception 'That contact does not belong to this client. Pick the contact again.'
        using errcode = '23503';
    end if;
  else
    if nullif(trim(v_contact ->> 'first_name'), '') is null
       or nullif(trim(v_contact ->> 'last_name'), '') is null
       or nullif(trim(v_contact ->> 'contact_no'), '') is null then
      raise exception 'The contact name and number are required' using errcode = '22023';
    end if;
    if char_length(trim(v_contact ->> 'first_name')) > 100
       or char_length(trim(v_contact ->> 'last_name')) > 100 then
      raise exception 'The contact name is too long' using errcode = '22023';
    end if;
    if char_length(trim(v_contact ->> 'contact_no')) > 50 then
      raise exception 'The contact number is too long' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.contacts
       where client_id = v_client_id
         and lower(btrim(first_name)) = lower(btrim(v_contact ->> 'first_name'))
         and lower(btrim(last_name)) = lower(btrim(v_contact ->> 'last_name'))
         and btrim(contact_no) = btrim(v_contact ->> 'contact_no')
    ) then
      raise exception 'This contact already exists for this client. Pick them from the list.'
        using errcode = '23505';
    end if;
    insert into public.contacts (client_id, first_name, last_name, contact_no)
    values (
      v_client_id,
      trim(v_contact ->> 'first_name'),
      trim(v_contact ->> 'last_name'),
      trim(v_contact ->> 'contact_no')
    )
    returning id into v_contact_id;
  end if;

  -- Property: an existing property of this client, or a new one under it.
  if nullif(v_property ->> 'id', '') is not null then
    v_property_id := (v_property ->> 'id')::uuid;
    if not exists (
      select 1 from public.properties where id = v_property_id and client_id = v_client_id
    ) then
      raise exception 'That property does not belong to this client. Pick the property again.'
        using errcode = '23503';
    end if;
  else
    if nullif(v_property ->> 'property_type_id', '') is null then
      raise exception 'Choose the property type' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.property_types
       where id = (v_property ->> 'property_type_id')::uuid
    ) then
      raise exception 'That property type is no longer available' using errcode = '23503';
    end if;
    v_sqft := nullif(v_property ->> 'sqft', '')::double precision;
    if v_sqft is null or v_sqft <= 0 or v_sqft > 1000000 then
      raise exception 'Square feet must be from 1 to 1000000' using errcode = '22023';
    end if;
    if nullif(trim(v_property ->> 'address_line_1'), '') is null
       or nullif(trim(v_property ->> 'city'), '') is null
       or nullif(trim(v_property ->> 'province_state'), '') is null
       or nullif(trim(v_property ->> 'postal_code'), '') is null then
      raise exception 'The property address, city, province or state and postal code are required'
        using errcode = '22023';
    end if;
    if char_length(trim(v_property ->> 'address_line_1')) > 200
       or char_length(trim(coalesce(v_property ->> 'address_line_2', ''))) > 200 then
      raise exception 'The property address is too long' using errcode = '22023';
    end if;
    if char_length(trim(v_property ->> 'city')) > 100
       or char_length(trim(v_property ->> 'province_state')) > 100 then
      raise exception 'The city or province is too long' using errcode = '22023';
    end if;
    if char_length(trim(v_property ->> 'postal_code')) > 20 then
      raise exception 'The postal code is too long' using errcode = '22023';
    end if;
    if upper(trim(coalesce(v_property ->> 'country_code', ''))) !~ '^[A-Z]{2}$' then
      raise exception 'Use the 2 letter country code, for example CA' using errcode = '22023';
    end if;
    if char_length(coalesce(v_property ->> 'parking_instructions', '')) > 1000 then
      raise exception 'Parking instructions can be at most 1000 characters' using errcode = '22023';
    end if;

    insert into public.properties (
      client_id, property_type_id, sqft, address_line_1, address_line_2, city,
      province_state, postal_code, country_code, parking_instructions
    )
    values (
      v_client_id,
      (v_property ->> 'property_type_id')::uuid,
      v_sqft,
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
    schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate, description, pets
  )
  values (
    v_schedule,
    v_client_id,
    v_property_id,
    v_contact_id,
    v_est_hours::integer,
    greatest(1, cardinality(v_cleaner_ids)),
    v_rate,
    nullif(trim(p_payload ->> 'notes'), ''),
    nullif(trim(p_payload ->> 'pets'), '')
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

Gate:

```bash
pnpm db:reset && pnpm test:db
```

Expect: the reset succeeds and every existing pgTAP file still passes (`create_cleaning_job.test.sql` is unchanged: a payload without `pets` saves null).

### Step 2: Create `supabase/tests/database/update_cleaning_job.test.sql` (new, in full)

```sql
-- pgTAP: update_cleaning_job. Access, a full change, all-or-nothing on a rejected value, a cleaner
-- already on the job staying after they leave the company, and the client's own contact and property.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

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

-- Fixtures, inserted as the table owner (bypasses RLS).
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Client One'),
  ('d1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'Client Two');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'Kim', 'One', '780-555-0101'),
  ('d2000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-000000000001', 'Lee', 'One', '780-555-0102'),
  ('d2000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-000000000002', 'Max', 'Two', '780-555-0103');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA'),
  ('c6000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '3 Other St', 'Edmonton', 'AB', 'T5J 0N4', 'CA'),
  ('c6000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-000000000002', 'c5000000-0000-0000-0000-000000000001', '2 Other Rd', 'Calgary', 'AB', 'T2P 1A1', 'CA');
insert into public.cleaning_types (id, name) values
  ('c7000000-0000-0000-0000-000000000001', 'Test Type A'),
  ('c7000000-0000-0000-0000-000000000002', 'Test Type B');
insert into public.cleaners (id, first_name, last_name) values
  ('e1000000-0000-0000-0000-00000000000a', 'Amy', 'In'),
  ('e1000000-0000-0000-0000-00000000000b', 'Ben', 'In'),
  ('e1000000-0000-0000-0000-00000000000c', 'Cal', 'Out');
-- Cal does not work for the company; Amy and Ben do.
insert into public.company_cleaners (cleaner_id, company_id) values
  ('e1000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001'),
  ('e1000000-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-000000000001');
-- The job: Client One, Amy assigned, type A, status Booked (the column default).
insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate, description) values
  ('f0000000-0000-0000-0000-000000000001', '2026-01-10 09:00+00', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001', 2, 1, 50, 'old notes');
insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id) values
  ('f0000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-00000000000a');
insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id) values
  ('f0000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001');

-- anon has no execute grant.
set local role anon;
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', '{}'::jsonb)$$,
  '42501', null, 'anon cannot execute update_cleaning_job'
);
reset role;

-- Alice (User): no update permission.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', '{}'::jsonb)$$,
  '42501', null, 'a User cannot change a cleaning job'
);
reset role;

-- Carol (Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select lives_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-02-01T15:30:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000002',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000002'),
      'est_hours', 4, 'rate', 75.5, 'notes', '  new notes ', 'pets', ' Two cats ',
      'cleaner_ids', jsonb_build_array('e1000000-0000-0000-0000-00000000000b'),
      'contact_id', 'd2000000-0000-0000-0000-000000000002',
      'property_id', 'c6000000-0000-0000-0000-000000000002'))$$,
  'an Admin changes every editable field'
);
select results_eq(
  $$select est_hours, cleaners_needed, rate, description, pets, cleaning_status_id,
           contact_id, property_id, schedule
      from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001'$$,
  $$values (4, 1, 75.50::numeric, 'new notes'::text, 'Two cats'::text, '10000000-0000-0000-0000-000000000002'::uuid,
            'd2000000-0000-0000-0000-000000000002'::uuid, 'c6000000-0000-0000-0000-000000000002'::uuid,
            '2026-02-01 15:30+00'::timestamptz)$$,
  'the job columns changed, notes and pets trimmed'
);
select results_eq(
  $$select cleaner_id from public.cleaning_job_assignments
     where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'$$,
  $$values ('e1000000-0000-0000-0000-00000000000b'::uuid)$$,
  'Amy was removed and Ben added'
);
select results_eq(
  $$select cleaning_type_id from public.cleaning_job_cleaning_types
     where cleaning_job_id = 'f0000000-0000-0000-0000-000000000001'$$,
  $$values ('c7000000-0000-0000-0000-000000000002'::uuid)$$,
  'the cleaning type was swapped'
);

-- A cleaner who does not work for the company cannot be added; nothing else in the call is saved.
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'est_hours', 9, 'rate', 10, 'notes', null,
      'cleaner_ids', jsonb_build_array('e1000000-0000-0000-0000-00000000000c'),
      'contact_id', 'd2000000-0000-0000-0000-000000000001', 'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '23503', 'Some cleaners do not work for this company. Remove them and try again.',
  'a cleaner of no company is refused'
);
select is(
  (select est_hours from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001'),
  4,
  'the refused save changed nothing'
);

-- The contact and property must be the client's.
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'est_hours', 2, 'rate', 10, 'cleaner_ids', '[]'::jsonb,
      'contact_id', 'd2000000-0000-0000-0000-000000000003',
      'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '23503', null, 'a contact of another client is refused'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'est_hours', 2, 'rate', 10, 'cleaner_ids', '[]'::jsonb,
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000003'))$$,
  '23503', null, 'a property of another client is refused'
);

-- Input limits. The contact is required.
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'est_hours', 2, 'rate', 10, 'cleaner_ids', '[]'::jsonb,
      'contact_id', null, 'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '22023', 'Choose the contact', 'no contact is refused'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'est_hours', 25, 'rate', 10, 'cleaner_ids', '[]'::jsonb,
      'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '22023', 'Estimated hours must be a whole number from 1 to 24', 'hours above 24 are refused'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'est_hours', 2, 'rate', 10, 'pets', repeat('x', 501), 'cleaner_ids', '[]'::jsonb,
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '22023', 'Pets can be at most 500 characters', 'pets above 500 characters are refused'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-03-01T10:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000001',
      'cleaning_type_ids', '[]'::jsonb,
      'est_hours', 2, 'rate', 10, 'cleaner_ids', '[]'::jsonb,
      'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '22023', 'Choose at least one cleaning type', 'no cleaning type is refused'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-0000000000ff', '{}'::jsonb)$$,
  '23503', 'That cleaning job no longer exists', 'a missing job is refused'
);

-- Ben leaves the company; he stays on the job when the job is saved again with him still chosen.
reset role;
delete from public.company_cleaners where cleaner_id = 'e1000000-0000-0000-0000-00000000000b';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', '2026-02-01T15:30:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000002',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000002'),
      'est_hours', 4, 'rate', 75.5,
      'cleaner_ids', jsonb_build_array('e1000000-0000-0000-0000-00000000000b'),
      'contact_id', 'd2000000-0000-0000-0000-000000000002',
      'property_id', 'c6000000-0000-0000-0000-000000000002'))$$,
  'a cleaner already on the job stays after leaving the company'
);

select * from finish();
rollback;
```

Gate:

```bash
pnpm test:db
```

Expect: all files pass, and `update_cleaning_job.test.sql` reports 16 of 16 (anon, User, the full change with its three checks, the refused cleaner with its check, contact of another client, property of another client, no contact, hours, pets too long, cleaning type, missing job, and the kept cleaner). If the count differs from `select plan(16)`, **stop and report**; do not edit the plan number.

### Step 2A: Create `supabase/tests/database/create_cleaning_job_pets.test.sql` (new, in full)

```sql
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
  'est_hours', 2, 'rate', 10, 'notes', null, 'pets', ' Two dogs ', 'cleaner_ids', '[]'::jsonb,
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
      'est_hours', 2, 'rate', 10, 'pets', '  ', 'cleaner_ids', '[]'::jsonb,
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
      'est_hours', 2, 'rate', 10, 'pets', repeat('x', 501), 'cleaner_ids', '[]'::jsonb,
      'client', jsonb_build_object('id', 'd1000000-0000-0000-0000-000000000001'),
      'contact', jsonb_build_object('id', 'd2000000-0000-0000-0000-000000000001'),
      'property', jsonb_build_object('id', 'c6000000-0000-0000-0000-000000000001')))$$,
  '22023', 'Pets can be at most 500 characters', 'pets above 500 characters are refused'
);

select * from finish();
rollback;
```

Gate: `pnpm test:db`. Expect: `create_cleaning_job_pets.test.sql` reports 4 of 4, all files pass. If the temp-table setup fails under the `authenticated` role, **stop and report**.

### Step 3: Commit phase 1

Commits (see the end): the two migrations and `src/types/database.types.ts`, then the two pgTAP files.

### Phase 2: the save call

### Step 4: Create `src/features/cleaning-jobs/utils/editJobForm.ts` (new, in full)

```ts
import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import type { Cleaner, CleaningJob } from '@/types/db'

dayjs.extend(utc)
dayjs.extend(timezone)

/** What the Edit Cleaning Job form holds. */
export interface EditJobFormValues {
  schedule?: Dayjs
  cleaning_status_id?: string
  cleaning_type_ids?: string[]
  contact_id?: string
  property_id?: string
  est_hours?: number
  rate?: number
  notes?: string
  pets?: string
  /** The ids of the cleaners assigned to the job. */
  cleaner_ids?: string[]
}

/** The select of the one request that loads a job with its client, cleaning types and cleaners. */
export const EDIT_JOB_SELECT =
  '*, clients(name, company_id, companies(name)), cleaning_job_cleaning_types(cleaning_type_id), cleaning_job_assignments(cleaner_id, cleaners(id, first_name, middle_name, last_name))'

/** A cleaning job as loaded for the edit screen. */
export type EditJobRow = CleaningJob & {
  clients: { name: string; company_id: string; companies: { name: string } | null } | null
  cleaning_job_cleaning_types: { cleaning_type_id: string }[]
  cleaning_job_assignments: { cleaner_id: string; cleaners: Cleaner | null }[]
}

/**
 * The form values of a loaded job. The schedule is shown as a wall-clock time in the time zone the
 * user sees dates in (the reverse of `scheduleToIso`).
 */
export function jobToFormValues(job: EditJobRow, timeZone: string): EditJobFormValues {
  return {
    schedule: dayjs(dayjs(job.schedule).tz(timeZone).format('YYYY-MM-DDTHH:mm:ss')),
    cleaning_status_id: job.cleaning_status_id,
    cleaning_type_ids: job.cleaning_job_cleaning_types.map((row) => row.cleaning_type_id),
    contact_id: job.contact_id ?? undefined,
    property_id: job.property_id,
    est_hours: job.est_hours,
    rate: job.rate,
    notes: job.description ?? undefined,
    pets: job.pets ?? undefined,
    cleaner_ids: job.cleaning_job_assignments.map((row) => row.cleaner_id),
  }
}
```

Also edit `src/types/db.ts`: find `export type CleaningType = Tables<'cleaning_types'>` and replace with:

```ts
export type CleaningType = Tables<'cleaning_types'>
export type CleaningJob = Tables<'cleaning_jobs'>
```

(If `CleaningJob` already exists in `db.ts` (it did not on 2026-12-03), skip this edit.) Create `src/features/cleaning-jobs/utils/editJobForm.test.ts` (new, in full):

```ts
import { describe, expect, it } from 'vitest'
import { jobToFormValues, type EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'

const job = {
  id: 'j1',
  schedule: '2026-02-01T15:30:00+00:00',
  client_id: 'd1',
  property_id: 'p1',
  contact_id: null,
  cleaning_status_id: 's1',
  est_hours: 4,
  cleaners_needed: 2,
  rate: 75.5,
  pets: 'Two cats',
  description: 'Back door',
  created_at: '2026-01-01T00:00:00+00:00',
  clients: { name: 'Client One', company_id: 'c1', companies: { name: 'Test Co' } },
  cleaning_job_cleaning_types: [{ cleaning_type_id: 't1' }, { cleaning_type_id: 't2' }],
  cleaning_job_assignments: [
    {
      cleaner_id: 'k1',
      cleaners: { id: 'k1', first_name: 'Amy', middle_name: null, last_name: 'In' },
    },
  ],
} satisfies EditJobRow

describe('jobToFormValues', () => {
  it('maps the job and its child rows to form values', () => {
    const values = jobToFormValues(job, 'UTC')
    expect(values).toMatchObject({
      cleaning_status_id: 's1',
      cleaning_type_ids: ['t1', 't2'],
      contact_id: undefined,
      property_id: 'p1',
      est_hours: 4,
      rate: 75.5,
      notes: 'Back door',
      pets: 'Two cats',
      cleaner_ids: ['k1'],
    })
  })

  it('shows the schedule as wall-clock time in the given zone', () => {
    expect(jobToFormValues(job, 'UTC').schedule?.format('YYYY-MM-DD HH:mm')).toBe('2026-02-01 15:30')
    expect(jobToFormValues(job, 'America/Edmonton').schedule?.format('YYYY-MM-DD HH:mm')).toBe(
      '2026-02-01 08:30',
    )
  })
})
```

Gate: `pnpm exec vitest run src/features/cleaning-jobs/utils/editJobForm.test.ts && pnpm typecheck`. Expect: 2 tests pass; no type errors. (If `satisfies` fails because `CleaningJob` or `Cleaner` has other columns, **stop and report**: add the missing columns to the fixture only if they are plain nullable columns, otherwise report.)

### Step 5: Create `src/features/cleaning-jobs/utils/editJobPayload.ts` (new, in full)

```ts
import type { EditJobFormValues } from '@/features/cleaning-jobs/utils/editJobForm'
import { scheduleToIso } from '@/features/cleaning-jobs/utils/createJobPayload'

// A `type`, not an `interface`, so it can be sent where the generated Json type is expected.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type UpdateCleaningJobPayload = {
  schedule: string
  cleaning_status_id: string
  cleaning_type_ids: string[]
  est_hours: number
  rate: number
  notes: string | null
  pets: string | null
  cleaner_ids: string[]
  contact_id: string
  property_id: string
}

function need<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Missing ${label}`)
  return value
}

/**
 * Turns the validated form values into the payload of update_cleaning_job. Throws if a required
 * value is missing, which the form's validation should already have stopped.
 */
export function buildUpdateJobPayload(
  values: EditJobFormValues,
  timeZone: string,
): UpdateCleaningJobPayload {
  const notes = values.notes?.trim() ?? ''
  const pets = values.pets?.trim() ?? ''
  return {
    schedule: scheduleToIso(need(values.schedule, 'date and time'), timeZone),
    cleaning_status_id: need(values.cleaning_status_id, 'status'),
    cleaning_type_ids: need(values.cleaning_type_ids, 'cleaning type'),
    est_hours: need(values.est_hours, 'estimated hours'),
    rate: need(values.rate, 'rate'),
    notes: notes === '' ? null : notes,
    pets: pets === '' ? null : pets,
    cleaner_ids: values.cleaner_ids ?? [],
    contact_id: need(values.contact_id, 'contact'),
    property_id: need(values.property_id, 'property'),
  }
}
```

Create `src/features/cleaning-jobs/utils/editJobPayload.test.ts` (new, in full):

```ts
import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import { buildUpdateJobPayload } from '@/features/cleaning-jobs/utils/editJobPayload'

const base = {
  schedule: dayjs('2026-02-01T08:30:00'),
  cleaning_status_id: 's1',
  cleaning_type_ids: ['t1'],
  contact_id: 'c1',
  property_id: 'p1',
  est_hours: 4,
  rate: 75.5,
}

describe('buildUpdateJobPayload', () => {
  it('builds the payload and reads the schedule in the given zone', () => {
    expect(buildUpdateJobPayload(
        { ...base, notes: ' Back door ', pets: ' Two cats ', cleaner_ids: ['k1'], contact_id: 'c1' },
        'America/Edmonton',
      )).toEqual({
      schedule: '2026-02-01T15:30:00.000Z',
      cleaning_status_id: 's1',
      cleaning_type_ids: ['t1'],
      est_hours: 4,
      rate: 75.5,
      notes: 'Back door',
      pets: 'Two cats',
      cleaner_ids: ['k1'],
      contact_id: 'c1',
      property_id: 'p1',
    })
  })

  it('sends blank notes and pets as null and no cleaners as an empty list', () => {
    const payload = buildUpdateJobPayload({ ...base, notes: '  ' }, 'UTC')
    expect(payload.notes).toBeNull()
    expect(payload.pets).toBeNull()
    expect(payload.cleaner_ids).toEqual([])
  })

  it('throws when a required value is missing', () => {
    expect(() => buildUpdateJobPayload({ ...base, property_id: undefined }, 'UTC')).toThrow(
      'Missing property',
    )
    expect(() => buildUpdateJobPayload({ ...base, contact_id: undefined }, 'UTC')).toThrow(
      'Missing contact',
    )
  })
})
```

Gate: `pnpm exec vitest run src/features/cleaning-jobs/utils/editJobPayload.test.ts`. Expect: 3 tests pass. Run `pnpm exec prettier --write` on the file you just created (the long line in the first test) before the commit.

### Step 6: Give the shared error module a neutral name

The create and the edit save use one error class and message function. Rename them first, with no change in behaviour.

```bash
git mv src/features/cleaning-jobs/utils/createJobError.ts src/features/cleaning-jobs/utils/jobSaveError.ts
git mv src/features/cleaning-jobs/utils/createJobError.test.ts src/features/cleaning-jobs/utils/jobSaveError.test.ts
grep -rl "createJobError\|CreateJobError\|createJobErrorMessage" src e2e | xargs sed -i '' -e 's#utils/createJobError#utils/jobSaveError#g' -e 's/createJobErrorMessage/jobSaveErrorMessage/g' -e 's/CreateJobError/JobSaveError/g'
grep -rn "createJobError\|CreateJobError\|createJobErrorMessage" src e2e
```

Expect: the last command prints nothing. `git status --short` shows the two renames and edits in `createCleaningJob.ts`, `createCleaningJob.test.ts`, `CleaningJobCreate.tsx` and `CleaningJobCreate.save.test.tsx` only. Any other file means **stop and report**.

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs`. Expect: all pass. This part is a commit of its own (`refactor(web): rename the job save error module`); the `action` argument below is the next one.

Then edit `src/features/cleaning-jobs/utils/jobSaveError.ts`:

1. Find `export function jobSaveErrorMessage(error: unknown): string {` and replace with `export function jobSaveErrorMessage(\n  error: unknown,\n  action: 'create' | 'change' = 'create',\n): string {`.
2. Find `      return 'You do not have permission to create cleaning jobs.'` and replace with `      return `You do not have permission to ${action} cleaning jobs.``.

Edit `src/features/cleaning-jobs/utils/jobSaveError.test.ts`: add inside the existing top-level `describe` (find its last `})` line at the end of the file, replace with the lines below plus that `})`):

```ts
  it('says "change" for a refused edit', () => {
    expect(jobSaveErrorMessage(new JobSaveError('x', '42501'), 'change')).toBe(
      'You do not have permission to change cleaning jobs.',
    )
  })
```

(If the test file has no single top-level `describe`, put the test in a new `describe('jobSaveErrorMessage action', () => { ... })` block at the end instead.)

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs/utils src/features/cleaning-jobs/api`. Expect: no errors; all pass.

### Step 7: Create `src/features/cleaning-jobs/api/updateCleaningJob.ts` (new, in full)

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import { JobSaveError } from '@/features/cleaning-jobs/utils/jobSaveError'
import type { UpdateCleaningJobPayload } from '@/features/cleaning-jobs/utils/editJobPayload'

/**
 * Calls update_cleaning_job: saves the job, its cleaning types and its assigned cleaners in one
 * database transaction, so either all of it is saved or none. Returns the job id. The database
 * rejects anyone who may not change cleaning jobs.
 */
export async function updateCleaningJob(
  client: AppSupabaseClient,
  jobId: string,
  payload: UpdateCleaningJobPayload,
): Promise<string> {
  const { data, error } = await client.rpc('update_cleaning_job', {
    p_job_id: jobId,
    p_payload: payload,
  })
  if (error) throw new JobSaveError(error.message, error.code)
  return data
}
```

Create `src/features/cleaning-jobs/api/updateCleaningJob.test.ts` (new, in full):

```ts
import { describe, expect, it, vi } from 'vitest'
import { updateCleaningJob } from '@/features/cleaning-jobs/api/updateCleaningJob'
import { JobSaveError } from '@/features/cleaning-jobs/utils/jobSaveError'
import type { UpdateCleaningJobPayload } from '@/features/cleaning-jobs/utils/editJobPayload'
import type { AppSupabaseClient } from '@/shared/supabase'

const payload: UpdateCleaningJobPayload = {
  schedule: '2026-02-01T15:30:00.000Z',
  cleaning_status_id: 's1',
  cleaning_type_ids: ['t1'],
  est_hours: 4,
  rate: 75.5,
  notes: null,
  pets: null,
  cleaner_ids: ['k1'],
  contact_id: 'c1',
  property_id: 'p1',
}

describe('updateCleaningJob', () => {
  it('calls update_cleaning_job with the job id and payload and returns the id', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'j1', error: null })
    const id = await updateCleaningJob({ rpc } as unknown as AppSupabaseClient, 'j1', payload)
    expect(rpc).toHaveBeenCalledWith('update_cleaning_job', { p_job_id: 'j1', p_payload: payload })
    expect(id).toBe('j1')
  })

  it('throws a JobSaveError with the database message and code when refused', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'That cleaning job no longer exists', code: '23503' },
    })
    const result = updateCleaningJob({ rpc } as unknown as AppSupabaseClient, 'j1', payload)
    await expect(result).rejects.toBeInstanceOf(JobSaveError)
    await expect(result).rejects.toMatchObject({
      message: 'That cleaning job no longer exists',
      code: '23503',
    })
  })
})
```

### Phase 3: the screen

### Step 8: Move the field limits to one place

Edit `src/features/cleaning-jobs/utils/createJobForm.ts`: find `/** Column span for each field: three across from lg, two from md, one below. */` and replace with:

```ts
/** The most hours one job can be estimated at (the form and the database both enforce it). */
export const MAX_HOURS = 24
/** The largest rate the database column (numeric(10,2)) can hold. */
export const MAX_RATE = 99999999.99
/** The most characters the pets text can hold (the form and the database both enforce it). */
export const MAX_PETS = 500

/** Column span for each field: three across from lg, two from md, one below. */
```

(`CleaningJobCreate.tsx` still declares its own `MAX_HOURS` and `MAX_RATE`; Step 8B removes them when it rewrites that file.)

Gate: `pnpm lint && pnpm typecheck`. Expect: no errors. Own commit (`refactor(web): export the job form limits`).

### Step 8A: Show assigned cleaners who left the company, locked

Edit `src/features/cleaning-jobs/components/CleanerAssignment.tsx`:

1. Find `  clientId?: string\n}` (the end of `interface Props`) and replace with:

```ts
  clientId?: string
  /**
   * The cleaners already on the job (edit screen). One of them who does not work for the company
   * any more is still listed under Assigned, tagged and locked: they cannot be removed.
   */
  keptCleaners?: Cleaner[]
}
```

2. Find `export function CleanerAssignment({ value = [], onChange, companyId, clientId }: Props) {` and replace with `export function CleanerAssignment({\n  value = [],\n  onChange,\n  companyId,\n  clientId,\n  keptCleaners = [],\n}: Props) {`.

3. Find the block

```ts
  const dataSource = ordered.map((cleaner) => ({
    key: cleaner.id,
    title: cleanerLabel(cleaner),
    preferred: preferredIds.has(cleaner.id),
  }))
```

and replace with:

```ts
  // A cleaner on the job who is not in the company's list any more: shown, but locked.
  const listedIds = new Set(cleaners.map((cleaner) => cleaner.id))
  const locked = companyId
    ? keptCleaners.filter((cleaner) => !listedIds.has(cleaner.id)).sort(compareCleaners)
    : []
  const dataSource = [
    ...ordered.map((cleaner) => ({
      key: cleaner.id,
      title: cleanerLabel(cleaner),
      preferred: preferredIds.has(cleaner.id),
      locked: false,
    })),
    ...locked.map((cleaner) => ({
      key: cleaner.id,
      title: cleanerLabel(cleaner),
      preferred: false,
      locked: true,
    })),
  ]
```

4. Find `      render={(item) => (\n        <>\n          {item.title}` and replace with `      render={(item) => (\n        <>\n          {item.title}\n          {item.locked ? (\n            <Tag style={{ marginInlineStart: 8 }}>No longer with the company</Tag>\n          ) : null}`. Then find `import { Grid, Transfer } from 'antd'` and replace with `import { Grid, Tag, Transfer } from 'antd'`.

5. Find `      dataSource={dataSource}` and replace with `      dataSource={dataSource.map((item) => ({ ...item, disabled: item.locked }))}`. antd keeps a disabled item where it is, so a locked cleaner cannot be moved back to Available.

Add to `CleanerAssignment.test.tsx` (read the file first, reuse its `useList` mock and render helper) two tests:

- `keptCleaners` holds a cleaner who is not in the company's list: their name and the text `No longer with the company` show under Assigned, and their checkbox is disabled.
- A cleaner in `keptCleaners` who **is** in the company's list is shown once, with no tag.

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs/components/CleanerAssignment.test.tsx`. Expect: all pass (existing tests unchanged: `keptCleaners` defaults to empty).

### Step 8B: Extract the form fields both screens share

The Create and Edit screens have the same fields in three places, so they are components, written once and used by both: "When and what", "Job details" and "Cleaners". (Pets is added in Step 8C.) The Client section stays in each page: Create has the new-client modes, Edit shows the client read-only. The pages keep the layout skeleton (the two columns, the dividers and the "Fill in the required fields" note). The components know nothing about creating or editing: they only need the form they sit in.

1. Create `src/features/cleaning-jobs/components/JobWhenFields.tsx` (new, in full):

```tsx
import type { ReactNode } from 'react'
import { useSelect } from '@refinedev/antd'
import { Col, DatePicker, Form, Row, Select } from 'antd'
import { FIELD_COL } from '@/features/cleaning-jobs/utils/createJobForm'
import type { CleaningType } from '@/types/db'

interface Props {
  /** The time zone the date is read in; shown under the picker. */
  timeZone: string
  /** The field between the date and the cleaning type: the company when creating, the status when editing. A `Form.Item`. */
  middle: ReactNode
}

/** "When and what": the date and time, one more field (`middle`) and the cleaning types. */
export function JobWhenFields({ timeZone, middle }: Props) {
  const { selectProps } = useSelect<CleaningType>({
    resource: 'cleaning_types',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    pagination: { mode: 'off' },
  })
  return (
    <Row gutter={[24, 0]}>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Date and time"
          name="schedule"
          extra={`Times are in ${timeZone}.`}
          rules={[{ required: true, message: 'Choose the date and time' }]}
        >
          <DatePicker
            showTime={{ minuteStep: 15 }}
            format="ddd D MMM YYYY, h:mm A"
            style={{ width: '100%' }}
          />
        </Form.Item>
      </Col>
      <Col {...FIELD_COL}>{middle}</Col>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Cleaning type"
          name="cleaning_type_ids"
          rules={[{ required: true, message: 'Choose at least one cleaning type' }]}
        >
          <Select {...selectProps} mode="multiple" placeholder="Cleaning type" />
        </Form.Item>
      </Col>
    </Row>
  )
}
```

2. Create `src/features/cleaning-jobs/components/JobDetailFields.tsx` (new, in full):

```tsx
import { Col, Form, Input, InputNumber, Row } from 'antd'
import { FIELD_COL, MAX_HOURS, MAX_RATE } from '@/features/cleaning-jobs/utils/createJobForm'

/** "Job details": the estimated hours, the rate and the notes. */
export function JobDetailFields() {
  return (
    <Row gutter={[24, 0]}>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Estimated hours"
          name="est_hours"
          extra={`Whole hours, from 1 to ${String(MAX_HOURS)}.`}
          rules={[
            {
              required: true,
              type: 'number',
              min: 1,
              max: MAX_HOURS,
              message: `Enter a whole number of hours from 1 to ${String(MAX_HOURS)}`,
            },
          ]}
        >
          <InputNumber min={1} max={MAX_HOURS} precision={0} style={{ width: '100%' }} />
        </Form.Item>
      </Col>
      <Col {...FIELD_COL}>
        <Form.Item
          label="Rate (CAD)"
          name="rate"
          rules={[
            {
              required: true,
              type: 'number',
              min: 0,
              max: MAX_RATE,
              message: 'Enter a rate from 0 to 99,999,999.99',
            },
          ]}
        >
          <InputNumber min={0} max={MAX_RATE} precision={2} prefix="$" style={{ width: '100%' }} />
        </Form.Item>
      </Col>
      <Col span={24}>
        <Form.Item
          label="Notes"
          name="notes"
          rules={[{ max: 2000, message: 'Keep it under 2000 characters' }]}
        >
          <Input.TextArea rows={3} placeholder="Optional" />
        </Form.Item>
      </Col>
    </Row>
  )
}
```

3. Create `src/features/cleaning-jobs/components/JobCleanersFields.tsx` (new, in full):

```tsx
import type { ReactNode } from 'react'
import { Col, Divider, Form, Row } from 'antd'
import { CleanerAssignment } from '@/features/cleaning-jobs/components/CleanerAssignment'
import type { Cleaner } from '@/types/db'

interface Props {
  companyId: string | undefined
  clientId: string | undefined
  /** The cleaners already on the job (edit); see CleanerAssignment. */
  keptCleaners?: Cleaner[]
  /** The hint under the picker. */
  extra: ReactNode
}

/** "Cleaners (optional)": the heading and the picker that fills `cleaner_ids`. */
export function JobCleanersFields({ companyId, clientId, keptCleaners, extra }: Props) {
  return (
    <>
      <Divider orientation="left" orientationMargin={0}>
        Cleaners (optional)
      </Divider>
      <Row gutter={[24, 0]}>
        <Col span={24}>
          <Form.Item label="Assign cleaners" name="cleaner_ids" extra={extra}>
            <CleanerAssignment
              companyId={companyId}
              clientId={clientId}
              keptCleaners={keptCleaners}
            />
          </Form.Item>
        </Col>
      </Row>
    </>
  )
}
```

(`keptCleaners` is the prop Step 8A added to `CleanerAssignment`.)

4. Rewrite `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx` (replace the whole file with the following; it is the same screen with the three sections replaced by the components, and `MAX_HOURS` and `MAX_RATE` gone):

```tsx
import { useRef } from 'react'
import { Create, useSelect } from '@refinedev/antd'
import { App, Col, Divider, Form, Row, Select, Typography } from 'antd'
import { useNavigate } from 'react-router'
import { ClientContactPropertyFields } from '@/features/cleaning-jobs/components/ClientContactPropertyFields'
import { JobCleanersFields } from '@/features/cleaning-jobs/components/JobCleanersFields'
import { JobDetailFields } from '@/features/cleaning-jobs/components/JobDetailFields'
import { JobWhenFields } from '@/features/cleaning-jobs/components/JobWhenFields'
import { PreferredMark } from '@/features/cleaning-jobs/components/PreferredMark'
import {
  dependentFieldsToClear,
  FIELD_COL,
  type CleaningJobFormValues,
} from '@/features/cleaning-jobs/utils/createJobForm'
import { jobSaveErrorMessage } from '@/features/cleaning-jobs/utils/jobSaveError'
import { buildCreateJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'
import { useCreateCleaningJob } from '@/features/cleaning-jobs/hooks/useCreateCleaningJob'
import { useSaveReady } from '@/features/cleaning-jobs/hooks/useSaveReady'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Company } from '@/types/db'

export function CleaningJobCreate() {
  const [form] = Form.useForm<CleaningJobFormValues>()
  const { timeZone, isLoaded } = usePreferredTimeZone()
  const navigate = useNavigate()
  // Static message.error does not render under React 19; use the App instance (as CleanerCreate does).
  const { message } = App.useApp()
  const { mutate: createJob, isPending } = useCreateCleaningJob()
  // True from the moment a save starts until it settles (success or failure).
  const savingRef = useRef(false)
  // Save stays disabled until every required field is valid and the time zone has loaded (the
  // date is read in that zone, so saving earlier would use the default zone).
  const formValues = Form.useWatch([], form)
  const formReady = useSaveReady(form, formValues)
  const canSave = formReady && isLoaded
  const companyId = Form.useWatch('company_id', form)
  const clientId = Form.useWatch('client_id', form)
  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    pagination: { mode: 'off' },
  })
  // The chosen company's name for the cleaners hint; empty until a company is chosen.
  const companyLabel = companySelectProps.options?.find(
    (option) => option.value === companyId,
  )?.label
  const companyName = typeof companyLabel === 'string' ? companyLabel : undefined

  return (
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
      <Form
        form={form}
        layout="vertical"
        onFinish={(values) => {
          // Enter in a text field also submits the form, and two quick clicks can both pass validation
          // before the button shows its loading state. A ref is set at once, so only one save runs.
          if (savingRef.current) return
          let payload: ReturnType<typeof buildCreateJobPayload>
          try {
            payload = buildCreateJobPayload(values, timeZone)
          } catch {
            // The form's own validation should have stopped this; say so rather than do nothing.
            void message.error('Check the form and try again.')
            return
          }
          savingRef.current = true
          createJob(payload, {
            onSuccess: () => {
              void message.success('Cleaning job created')
              void navigate('/cleaning-jobs')
            },
            onError: (error) => {
              void message.error(jobSaveErrorMessage(error))
            },
            onSettled: () => {
              savingRef.current = false
            },
          })
        }}
        style={{ maxWidth: 1600 }}
        onValuesChange={(changed: Partial<CleaningJobFormValues>) => {
          // setFieldsValue does not call onValuesChange again, so this cannot loop.
          const current = form.getFieldsValue(true) as Partial<CleaningJobFormValues>
          form.setFieldsValue(dependentFieldsToClear(changed, current))
        }}
      >
        {/* Shown while Save is off, so the reason is visible and read out to screen readers. */}
        {canSave ? null : (
          <Typography.Paragraph type="secondary" role="status" aria-live="polite">
            Fill in the required fields to save.
          </Typography.Paragraph>
        )}
        {/* Two columns only at xxl (1600px and up); below that everything stacks, cleaners last. */}
        <Row gutter={[24, 0]}>
          <Col xs={24} xxl={15}>
            <Divider orientation="left" orientationMargin={0}>
              When and what
            </Divider>
            <JobWhenFields
              timeZone={timeZone}
              middle={
                <Form.Item
                  label="Company"
                  name="company_id"
                  rules={[{ required: true, message: 'Choose a company' }]}
                >
                  <Select {...companySelectProps} placeholder="Company" />
                </Form.Item>
              }
            />

            <Divider orientation="left" orientationMargin={0}>
              Client
            </Divider>
            <Row gutter={[24, 0]}>
              <ClientContactPropertyFields form={form} companyId={companyId} />
            </Row>

            <Divider orientation="left" orientationMargin={0}>
              Job details
            </Divider>
            <JobDetailFields />
          </Col>
          <Col xs={24} xxl={9}>
            <JobCleanersFields
              companyId={companyId}
              clientId={clientId}
              extra={
                companyName ? (
                  <>
                    Cleaners who work for {companyName}. <PreferredMark /> marks the preferred
                    cleaners of the client
                  </>
                ) : (
                  'Choose a company first.'
                )
              }
            />
          </Col>
        </Row>
      </Form>
    </Create>
  )
}
```

   `FIELD_COL` is imported but now unused in this file: **remove it from the import** (ESLint fails on an unused import). The file above already omits nothing else; if `pnpm lint` reports any other unused name, remove it and nothing more.

5. Tests, one file beside each component (read `CleanerAssignment.test.tsx` first and use the same `render`/`screen` imports; each component sits in an antd `Form`):
   - `JobDetailFields.test.tsx`: renders the labels "Estimated hours", "Rate (CAD)" and "Notes" and the hint "Whole hours, from 1 to 24.".
   - `JobWhenFields.test.tsx`: `vi.mock('@refinedev/antd', () => ({ useSelect: () => ({ selectProps: { options: [] } }) }))`; renders with `timeZone="America/Edmonton"` and `middle={<Form.Item label="Status" name="status"><input /></Form.Item>}`; expects the labels "Date and time", "Status", "Cleaning type" and the text "Times are in America/Edmonton.".
   - `JobCleanersFields.test.tsx`: `vi.mock('@/features/cleaning-jobs/components/CleanerAssignment', () => ({ CleanerAssignment: (props: { companyId?: string; clientId?: string }) => <div data-testid="picker">{props.companyId}/{props.clientId}</div> }))`; renders with `companyId="c1" clientId="d1" extra="Hint"`; expects the heading "Cleaners (optional)", the label "Assign cleaners", the text "Hint" and the picker showing `c1/d1`.

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs`. Expect: all pass, including the unchanged `CleaningJobCreate*.test.tsx` files (the screen behaves as before). If a Create test fails, **stop and report**. Own commit (`refactor(web): share the job form fields between screens`).

### Step 8C: Add pets to the Create screen

1. Create `src/features/cleaning-jobs/components/JobPetsField.tsx` (new, in full):

```tsx
import { Col, Form, Input } from 'antd'
import { MAX_PETS } from '@/features/cleaning-jobs/utils/createJobForm'

/**
 * The pets field: the last item of the Client section on both screens. A full-width column, so it
 * goes inside the `Row` of the Client section.
 */
export function JobPetsField() {
  return (
    <Col span={24}>
      <Form.Item
        label="Pets"
        name="pets"
        rules={[{ max: MAX_PETS, message: `Keep it under ${String(MAX_PETS)} characters` }]}
      >
        <Input.TextArea rows={2} placeholder="Optional, for example two dogs, one is nervous" />
      </Form.Item>
    </Col>
  )
}
```

   and `JobPetsField.test.tsx` beside it: inside an antd `Form`, expects the label "Pets" and the placeholder text "Optional, for example two dogs, one is nervous".
2. Edit `src/features/cleaning-jobs/utils/createJobForm.ts`: in `interface CleaningJobFormValues`, find `  notes?: string\n` and replace with `  notes?: string\n  pets?: string\n`.
3. Edit `src/features/cleaning-jobs/utils/createJobPayload.ts`: in `CreateCleaningJobPayload`, find `  notes: string | null\n` and replace with `  notes: string | null\n  pets: string | null\n`; in `buildCreateJobPayload`, find `    notes: blankToNull(values.notes),\n` and replace with `    notes: blankToNull(values.notes),\n    pets: blankToNull(values.pets),\n`.
4. Edit `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`: add `import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'` after the `JobDetailFields` import, then find

```tsx
              <ClientContactPropertyFields form={form} companyId={companyId} />
            </Row>
```

and replace with:

```tsx
              <ClientContactPropertyFields form={form} companyId={companyId} />
              <JobPetsField />
            </Row>
```

   Pets is the last item of the Client section, below the client, contact and property fields, in both modes (existing client and new client).
5. Tests: in `createJobPayload.test.ts`, add `pets: null` to each expected payload (`toEqual`) and one test that `pets: ' Two dogs '` becomes `'Two dogs'` and blank becomes `null`. In `CleaningJobCreate.save.test.tsx` and `CleaningJobCreate.newClient.test.tsx`, add `pets: null` to each expected payload, plus one case in `CleaningJobCreate.save.test.tsx` that typing in the Pets field sends it. If any other test fails, **stop and report**.

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs`. Expect: all pass. Own commit (`feat(web): add pets to the create cleaning job form`).

### Step 9: Create `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx` (new, in full)

The same screen as Create, built from the same shared components (Step 8B and 8C). What differs: the job is loaded and filled in, Company and Client are read-only, Contact and Property are plain selects of the client's own, Status is the middle field of "When and what", and Save calls `update_cleaning_job`.

```tsx
import { useEffect, useRef, useState } from 'react'
import { Edit, useSelect } from '@refinedev/antd'
import { useInvalidate, useOne } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { App, Col, Divider, Form, Input, Row, Select, Typography } from 'antd'
import { useNavigate, useParams } from 'react-router'
import { updateCleaningJob } from '@/features/cleaning-jobs/api/updateCleaningJob'
import { JobCleanersFields } from '@/features/cleaning-jobs/components/JobCleanersFields'
import { JobDetailFields } from '@/features/cleaning-jobs/components/JobDetailFields'
import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'
import { JobWhenFields } from '@/features/cleaning-jobs/components/JobWhenFields'
import { PreferredMark } from '@/features/cleaning-jobs/components/PreferredMark'
import { useSaveReady } from '@/features/cleaning-jobs/hooks/useSaveReady'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { contactLabel, FIELD_COL, propertyLabel } from '@/features/cleaning-jobs/utils/createJobForm'
import {
  EDIT_JOB_SELECT,
  jobToFormValues,
  type EditJobFormValues,
  type EditJobRow,
} from '@/features/cleaning-jobs/utils/editJobForm'
import { buildUpdateJobPayload } from '@/features/cleaning-jobs/utils/editJobPayload'
import { jobSaveErrorMessage } from '@/features/cleaning-jobs/utils/jobSaveError'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { CleaningStatus, Contact, Tables } from '@/types/db'

export function CleaningJobEdit() {
  const { id } = useParams<{ id: string }>()
  const [form] = Form.useForm<EditJobFormValues>()
  const { timeZone, isLoaded } = usePreferredTimeZone()
  const navigate = useNavigate()
  // Static message.error does not render under React 19; use the App instance.
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const invalidate = useInvalidate()
  const [saving, setSaving] = useState(false)
  // True from the moment a save starts until it settles, so two quick clicks run one save.
  const savingRef = useRef(false)

  const { result: job, query } = useOne<EditJobRow>({
    resource: 'cleaning_jobs',
    id,
    meta: { select: EDIT_JOB_SELECT },
    queryOptions: { enabled: id !== undefined },
  })

  // The job as saved is filled into the form once, when it and the time zone have loaded. Save
  // waits for that: a save before then would send empty cleaners and remove the saved ones.
  const [filled, setFilled] = useState(false)
  const filledRef = useRef(false)
  useEffect(() => {
    if (job === undefined || !isLoaded || filledRef.current) return
    filledRef.current = true
    form.setFieldsValue(jobToFormValues(job, timeZone))
    setFilled(true)
  }, [job, isLoaded, timeZone, form])

  const formValues = Form.useWatch([], form)
  const formReady = useSaveReady(form, formValues)
  const canSave = formReady && filled

  const clientId = job?.client_id
  const companyId = job?.clients?.company_id
  const companyName = job?.clients?.companies?.name
  // The cleaners saved on the job. One who left the company stays listed, locked.
  const keptCleaners = (job?.cleaning_job_assignments ?? []).flatMap((row) =>
    row.cleaners ? [row.cleaners] : [],
  )
  const { selectProps: statusSelectProps } = useSelect<CleaningStatus>({
    resource: 'cleaning_statuses',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'sort_order', order: 'asc' }],
    pagination: { mode: 'off' },
  })
  // The client's own contacts and properties. Nothing loads until the job has.
  const { selectProps: contactSelectProps } = useSelect<Contact>({
    resource: 'contacts',
    optionLabel: (contact) => contactLabel(contact),
    optionValue: 'id',
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    pagination: { mode: 'off' },
    queryOptions: { enabled: Boolean(clientId) },
  })
  const { selectProps: propertySelectProps } = useSelect<Tables<'properties'>>({
    resource: 'properties',
    optionLabel: (property) => propertyLabel(property),
    optionValue: 'id',
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    pagination: { mode: 'off' },
    queryOptions: { enabled: Boolean(clientId) },
  })

  // The job is saved with its cleaning types and cleaners by update_cleaning_job.
  async function onFinish(values: EditJobFormValues) {
    if (id === undefined || savingRef.current) return
    let payload: ReturnType<typeof buildUpdateJobPayload>
    try {
      payload = buildUpdateJobPayload(values, timeZone)
    } catch {
      // The form's own validation should have stopped this; say so rather than do nothing.
      void message.error('Check the form and try again.')
      return
    }
    savingRef.current = true
    setSaving(true)
    try {
      await updateCleaningJob(supabase, id, payload)
      await queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
      void message.success('Cleaning job saved')
      void navigate('/cleaning-jobs')
    } catch (error) {
      void message.error(jobSaveErrorMessage(error, 'change'))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <Edit
      resource="cleaning_jobs"
      recordItemId={id}
      title="Edit cleaning job"
      canDelete={false}
      isLoading={query.isLoading}
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        disabled: !canSave,
        loading: saving,
      }}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={(values) => void onFinish(values)}
        style={{ maxWidth: 1600 }}
      >
        {canSave ? null : (
          <Typography.Paragraph type="secondary" role="status" aria-live="polite">
            Fill in the required fields to save.
          </Typography.Paragraph>
        )}
        <Row gutter={[24, 0]}>
          <Col xs={24} xxl={15}>
            <Divider orientation="left" orientationMargin={0}>
              When and what
            </Divider>
            <JobWhenFields
              timeZone={timeZone}
              middle={
                <Form.Item
                  label="Status"
                  name="cleaning_status_id"
                  rules={[{ required: true, message: 'Choose a status' }]}
                >
                  <Select {...statusSelectProps} placeholder="Status" />
                </Form.Item>
              }
            />

            <Divider orientation="left" orientationMargin={0}>
              Client
            </Divider>
            <Row gutter={[24, 0]}>
              <Col {...FIELD_COL}>
                <Form.Item label="Company" extra="A job stays with its company and client.">
                  <Input value={companyName ?? ''} readOnly />
                </Form.Item>
              </Col>
              <Col {...FIELD_COL}>
                <Form.Item label="Client">
                  <Input value={job?.clients?.name ?? ''} readOnly />
                </Form.Item>
              </Col>
              <Col {...FIELD_COL}>
                <Form.Item
                  label="Contact"
                  name="contact_id"
                  rules={[{ required: true, message: 'Choose the contact' }]}
                >
                  <Select {...contactSelectProps} placeholder="Contact" />
                </Form.Item>
              </Col>
              <Col {...FIELD_COL}>
                <Form.Item
                  label="Property"
                  name="property_id"
                  rules={[{ required: true, message: 'Choose the property' }]}
                >
                  <Select {...propertySelectProps} placeholder="Property" />
                </Form.Item>
              </Col>
              <JobPetsField />
            </Row>

            <Divider orientation="left" orientationMargin={0}>
              Job details
            </Divider>
            <JobDetailFields />
          </Col>
          <Col xs={24} xxl={9}>
            <JobCleanersFields
              companyId={companyId}
              clientId={clientId}
              keptCleaners={keptCleaners}
              extra={
                <>
                  Cleaners who work for {companyName ?? 'the company'}. A cleaner who has left it
                  stays on the job and cannot be removed. <PreferredMark /> marks the preferred
                  cleaners of the client
                </>
              }
            />
          </Col>
        </Row>
      </Form>
    </Edit>
  )
}
```

Gate: `pnpm typecheck && pnpm lint`. Expect: no errors. If `useSelect`'s `optionLabel` rejects a function in this Refine version, or `useOne` has no `result`/`query` (the code mirrors `usePreferredTimeZone`, which uses both), **stop and report**.

### Step 10: Route and list button

1. Edit `src/features/cleaning-jobs/routes.tsx`:
   - Find `import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'` and replace with that line plus `\nimport { CleaningJobEdit } from '@/features/cleaning-jobs/pages/CleaningJobEdit'`.
   - Find `    create: '/cleaning-jobs/create',` and replace with `    create: '/cleaning-jobs/create',\n    edit: '/cleaning-jobs/edit/:id',`.
   - Find the line `    </Route>\n  ),` at the end of the file (the closing of `<Route path="/cleaning-jobs">`) and insert before `    </Route>`:

```tsx
      {/* Only an Admin or Super Admin may change a job; anyone else goes back to the list. */}
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="cleaning_jobs"
            action="edit"
            fallback={<Navigate to="/cleaning-jobs" replace />}
          >
            <CleaningJobEdit />
          </CanAccess>
        }
      />
```

2. Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`: add `import { EditButton, List } from '@refinedev/antd'` (merge with the existing `@refinedev/antd` import, which today imports `List`), and add as the **last** column, after the `Rate (CAD)` column and before `</Table>`:

```tsx
        <Table.Column<CleaningJobListRow>
          title="Actions"
          fixed="right"
          render={(_, record) => (
            <EditButton hideText size="small" resource="cleaning_jobs" recordItemId={record.id} />
          )}
        />
```

3. `CleaningJobList.test.tsx` and `routes.test.tsx` may fail on the new column and route. Fix only what the change breaks: in `CleaningJobList.test.tsx`, if it mocks `@refinedev/antd`, add `EditButton: () => null` to the mock factory; in `routes.test.tsx`, add `'/cleaning-jobs/edit/:id'` to whatever list of paths it asserts. If more than that fails, **stop and report**.

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs`. Expect: all pass.

### Step 11: Test the screen (new file, in full) `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`

Mirror `CleaningJobCreate.save.test.tsx` for the mocks: read it first and reuse its mock setup for `@refinedev/antd`, `@refinedev/core`, `antd` `App`, `react-router`, `usePreferredTimeZone` and `supabase`. Add these mocks on top: `useOne` returns `{ result: job, query: { isLoading: false } }` with the `job` fixture from `editJobForm.test.ts` (status `s1`, types `t1`, cleaners `k1`, `contacts`/`properties` empty lists), and `updateCleaningJob` mocked with `vi.mock('@/features/cleaning-jobs/api/updateCleaningJob')`. Cases (one `it` each):

1. fills the form from the job; a job with no contact opens with Contact empty and Save off (the rate field shows `75.5`, the Company and Client inputs show the loaded names);
2. Save is disabled until the job and time zone have loaded (render with `useOne` returning `result: undefined`, expect the button disabled; with `isLoaded: false`, expect disabled);
3. a valid save calls `updateCleaningJob(supabase, 'j1', <payload with cleaner_ids ['k1'] and the schedule as ISO in the zone>)`, then the success message and `navigate('/cleaning-jobs')`;
4. a refused save (`updateCleaningJob` rejects with `new JobSaveError('Some cleaners do not work for this company. Remove them and try again.', '23503')`) shows that message, does not navigate, and re-enables Save;
5. a permission error (`JobSaveError('x', '42501')`) shows `You do not have permission to change cleaning jobs.`;
6. two quick Save clicks call `updateCleaningJob` once;
7. the Pets field is filled from the job and a save sends the edited text as `pets` (blank sends `null`);
8. a saved cleaner who is not in the company's list (mock `company_cleaners` empty) is shown under Assigned as `No longer with the company`, and a save still sends their id in `cleaner_ids`.

Gate: `pnpm exec vitest run src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`. Expect: 8 tests pass.

### Phase 4: end to end and docs

### Step 12: E2E and docs

1. Edit `e2e/cleaning-jobs.spec.ts`: add one test in a new `test.describe('Edit cleaning job', ...)` block with `test.use({ storageState: AUTH.admin })`: open `/cleaning-jobs`, click the first row's edit button, change the notes to a unique text (`Edited ${Date.now()}`), click Save, expect the URL `/cleaning-jobs` and the success message `Cleaning job saved`, then search that row's notes column for the text. The suite already has 14 tests, over the target in `AGENTS.md`; add exactly this one and do not remove or change any other.
2. Edit `AGENTS.md`: in the Architecture decisions list, find the line starting `- Cleaning jobs: [0003 Data model]` and append at its end (after its final period) the sentence ` Saving an edit: \`update_cleaning_job\` in \`supabase/migrations/0050_update_cleaning_job.sql\`.`

Gate (the full gate):

```bash
pnpm test:all
```

Expect: lint, typecheck, vitest, pgTAP, Deno and Playwright all pass.

### Step 13: Manual check

`pnpm dev`, sign in as the seeded Admin, open Cleaning Jobs, click the edit icon on a row, change status, cleaners and notes, Save. Expect: back on the list with the new status and cleaners. Sign in as the seeded User: the list has no edit icon, and `/cleaning-jobs/edit/<id>` goes back to the list.

## Rollback

- Before merge: delete the branch.
- After the migration is applied to a shared database: `drop function public.update_cleaning_job(uuid, jsonb);` in a new migration `0052_drop_update_cleaning_job.sql`; the table data is untouched because the function only updates rows. Revert the web commits. `0051` only adds the `pets` write to `create_cleaning_job`; to undo it, a new migration restores the function from `0047`.

## Conventional commits

Branch `feat/T3C-F49-Edit-Cleaning-Job-Save`. Stage explicit paths. Every commit ends with `Refs: T3C-F49` and the `Co-Authored-By` line. Each leaves the suites green.

1. `docs(plans): add the edit cleaning job save plan`: `.claude/plans/T3C-F49-Edit-Cleaning-Job-Save.md`
2. `feat(db): add update_cleaning_job RPC`: `supabase/migrations/0050_update_cleaning_job.sql`
3. `feat(db): save pets in create_cleaning_job`: `supabase/migrations/0051_create_cleaning_job_pets.sql`, `src/types/database.types.ts`
4. `test(db): cover update_cleaning_job and pets`: `supabase/tests/database/update_cleaning_job.test.sql`, `supabase/tests/database/create_cleaning_job_pets.test.sql`
5. `refactor(web): rename the job save error module`: Step 6, first part (the two renames and the files `sed` changed)
6. `feat(web): name the action in the save permission message`: `jobSaveError.ts`, `jobSaveError.test.ts`
7. `feat(web): add the update cleaning job call and payload`: `editJobForm.ts`, `editJobPayload.ts`, `updateCleaningJob.ts`, `src/types/db.ts`
8. `test(web): cover the update cleaning job call and payload`: the three matching `*.test.ts` files
9. `refactor(web): export the job form limits`: `createJobForm.ts`
10. `feat(web): lock assigned cleaners who left the company`: `CleanerAssignment.tsx`, `CleanerAssignment.test.tsx`
11. `refactor(web): share the job form fields between screens`: the three new components with their tests, `CleaningJobCreate.tsx`
12. `feat(web): add pets to the create cleaning job form`: `JobPetsField.tsx` and its test, `createJobForm.ts`, `createJobPayload.ts`, `CleaningJobCreate.tsx` and the edited tests
13. `feat(web): add the edit cleaning job screen`: `CleaningJobEdit.tsx`, `routes.tsx`, `CleaningJobList.tsx`
14. `test(web): cover the edit cleaning job screen`: `CleaningJobEdit.test.tsx`, the edited list and route tests
15. `test(e2e): cover editing a cleaning job`: `e2e/cleaning-jobs.spec.ts`
16. `docs(agents): note update_cleaning_job`: `AGENTS.md`

PR title: `feat(web): edit a cleaning job and save it to the database`
