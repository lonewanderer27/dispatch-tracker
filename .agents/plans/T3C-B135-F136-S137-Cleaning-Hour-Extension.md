# T3C-B135-F136-S137 Cleaning hour extensions and `hours` column

> Follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- **T3C-B135 (Backend):** Rename `cleaning_jobs.est_hours` to `hours` (the original designated hours of cleaning, editable only while `Booked` or `Confirmed` and locked from `In Progress` onwards), create the append-only `cleaning_jobs_hour_durations` table (`cleaning_job_id`, `new_hours`, `reason`, `changed_by`, `created_at`) with RLS and `app_permissions`, add `extend_cleaning_job_hours` (`In Progress` only + CAS check), and update `get_cleaning_jobs`, `get_cleaners_hours`, and dashboard utilization RPCs to use the latest extended hours.
- **T3C-F136 (Frontend):** Display the new `Hours` column in the Cleaning Jobs list, lock the `Hours` field on Edit once the job is `In Progress` onwards, let authorized users click `Hours` on `In Progress` jobs to open `ExtendHoursModal` (showing original & current assigned hours, suggested increments, an arbitrary hours input, preset reasons + `Custom` textbox, and extension history), and display the extension history on View Cleaning Job (`CleaningJobShow`).
- **T3C-S137 (Seed):** Update existing cleaning job seeds from `est_hours` to `hours` and seed a realistic hour extension in `30_cleaning_jobs_hour_durations.sql` on a local `In Progress` job (`e3000000-...0071`) so the `Hours` column, modal history, and View screen showcase extensions out of the box.

## Facts (verified 2026-12-30)

1. `supabase/migrations/` ends at `0106_optional_property_sqft.sql` (`create_cleaning_job(jsonb)`). `0022_cleaning_jobs.sql` defines `cleaning_jobs.est_hours integer not null check (est_hours > 0)`.
2. Latest SQL definitions referencing `est_hours`:
   - `create_cleaning_job(jsonb)` in `supabase/migrations/0106_optional_property_sqft.sql` (lines 4–291)
   - `update_cleaning_job(uuid, jsonb)`, `schedule_next_cleaning_job(uuid, timestamptz, text)`, `reschedule_cancelled_cleaning_job(uuid, timestamptz, text)`, `get_cleaners_hours(date, date, text, uuid[])`, and `get_cleaning_jobs(...)` in `supabase/migrations/0101_cancelled_cleaning_status_and_reschedule.sql` (lines 250–1390)
   - `cleaning_jobs_active_schedule_idx`, `get_dashboard_booked_hours_vs_capacity(text)`, and `get_dashboard_cleaner_utilization(date, date, text)` in `supabase/migrations/0104_dashboard_rpcs.sql` (lines 8–11, 419–513)
3. `supabase/tests/database/rbac.test.sql` (lines 55–62) fails if any `public` table lacks a row in `public.app_permissions` for any role (`Admin`: `3000...0001`, `User`: `3000...0002`, `Super Admin`: `3000...0003`).
4. `supabase/seeds/` loads files listed in `supabase/config.jsonc` (`db.seed.sql_paths`, lines 84–113), ending at `./seeds/29_cancelled_cleaning_jobs.sql`. Three seed files reference `est_hours`: `13_cleaning_jobs.sql`, `27_cleaning_job_updates.sql`, and `29_cancelled_cleaning_jobs.sql`.
5. 27 pgTAP test files under `supabase/tests/database/` reference `est_hours`, and `update_cleaning_job.test.sql` (line 169) asserts `'Estimated hours must be a whole number from 1 to 24'`.
6. Frontend files referencing `est_hours` or `'Estimated hours'` / `'Est. hours'`:
   - `src/features/cleaning-jobs/utils/createJobForm.ts`, `createJobPayload.ts`, `editJobForm.ts`, `editJobPayload.ts`, and their `.test.ts` files
   - `src/features/cleaning-jobs/components/JobDetailFields.tsx` and `JobDetailFields.test.tsx`
   - `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`, `CleaningJobCreate.save.test.tsx`, `CleaningJobEdit.tsx`, `CleaningJobEdit.test.tsx`, `CleaningJobShow.tsx`, `CleaningJobShow.test.tsx`
   - `src/features/cleaning-jobs/api/createCleaningJob.test.ts`, `updateCleaningJob.test.ts`, `src/features/cleaning-jobs/hooks/useCreateCleaningJob.test.tsx`
   - `src/features/clients/api/fetchClientJobs.ts`, `fetchClientJobs.test.ts`, `src/features/clients/pages/ClientShow.test.tsx`
   - `e2e/cleaning-jobs.spec.ts` (line 171), `e2e/demo/user-journey.demo.ts` (line 131), `docs-site/src/content/docs/cleaning-jobs/create-and-edit-jobs.md` (line 31)
7. `src/features/cleaning-jobs/utils/columnOrder.ts` defines `DEFAULT_COLUMN_ORDER` ending in `'rating', 'rate', 'payment_status'`. `CleaningJobList.test.tsx` (line 239) asserts the exact list of column headers in order; `e2e/cleaning-jobs.spec.ts` (lines 36, 109, 120) uses `td:nth-child(3)` for the `Status` column, so inserting `'hours'` before `'rate'` keeps `Status` at column 3.
8. `profiles` RLS (`0105_permissions_source_of_truth.sql`) allows reading other users' profiles only for `Super Admin`, so client queries on `cleaning_jobs_hour_durations` must not depend on embedding `profiles(display_name)`.
9. `docs/architecture/` ends at `0031-Prod-Deployment-And-Backups.md`.

## Decisions already made (do not reopen)

- **Original hours (`cleaning_jobs.hours`):** Renames `est_hours` (`integer not null check (hours > 0)`), stays whole hours `1` to `24` in Create and Edit. Editable **only** when the job's current status is `Booked` (`10000000-0000-0000-0000-000000000001`) or `Confirmed` (`10000000-0000-0000-0000-000000000002`); locked for `In Progress`, `Done`, and `Cancelled` in both UI (`JobDetailFields` `disabled`) and DB (`update_cleaning_job` `22023` error + `cleaning_jobs_enforce_hours_lock` `BEFORE UPDATE` trigger).
- **Duplicating & rescheduling:** `schedule_next_cleaning_job` and `reschedule_cancelled_cleaning_job` copy `v_src.hours` (the original designated hours), not ad-hoc extensions from `cleaning_jobs_hour_durations`.
- **Extension table (`public.cleaning_jobs_hour_durations`):**
  - Columns: `id uuid primary key default gen_random_uuid()`, `cleaning_job_id uuid not null references public.cleaning_jobs(id) on delete cascade`, `new_hours numeric(5, 2) not null check (new_hours > 0 and new_hours <= 168)`, `reason text not null check (char_length(trim(reason)) > 0 and char_length(reason) <= 500)`, `changed_by uuid null references public.profiles(id) on delete set null`, `created_at timestamptz not null default now()`.
  - Append-only: `Admin` and `Super Admin` get `read = true, create = true, update = false, delete = false` in `app_permissions`; `User` gets `read = true` only. Direct `UPDATE` and `DELETE` are revoked.
  - `BEFORE INSERT` trigger `cleaning_jobs_hour_durations_validate_insert` locks the parent job `for update`, rejects non-`In Progress` jobs (`restrict_violation`), rejects `new_hours <= current_effective_hours` (`check_violation`), trims `reason`, and records `changed_by` from `auth.uid()` when signed in.
- **Extension RPC (`extend_cleaning_job_hours`):** `extend_cleaning_job_hours(p_job_id uuid, p_extend_by numeric, p_reason text, p_expected_hours numeric default null) returns uuid`, `security invoker`. Accepts the incremental hours to add (`0 < p_extend_by <= 24`, up to 2 decimal places), performs a compare-and-set check against `p_expected_hours` (`40001` on mismatch), computes `v_new_hours := round(v_current_hours + p_extend_by, 2)`, and inserts into `cleaning_jobs_hour_durations`.
- **List RPC (`get_cleaning_jobs`):** Returns `hours integer`, `effective_hours numeric`, and `extension_count bigint`, and supports sorting by `'hours'` (`coalesce(latest.new_hours, j.hours::numeric)`).
- **Capacity & dashboard utilization:** `get_cleaners_hours`, `get_dashboard_booked_hours_vs_capacity`, and `get_dashboard_cleaner_utilization` use `coalesce(latest.new_hours, j.hours::numeric)`. `get_cleaners_hours` uses `trim_scale(...)` so integer totals still serialize without trailing `.00` in JSONB.
- **Modal & UI rules:**
  - `CleaningJobList` adds the `Hours` column right before `Rate (CAD)` (sortable). Only when `status` is `In Progress` **and** the user has `cleaning_jobs_hour_durations` `create` permission is the cell a clickable button opening `ExtendHoursModal`; all other statuses and read-only users see non-clickable hours text.
  - `ExtendHoursModal` shows Original designated hours, Current assigned hours, New total preview, quick-pick suggestions (`+0.5 hr`, `+1 hr`, `+1.5 hrs`, `+2 hrs`, `+3 hrs`, `+4 hrs`), an arbitrary `InputNumber` (`min={0.25}`, `max={24}`, `step={0.5}`, `precision={2}`), a required Reason dropdown (6 operational presets + `Custom` showing a required `TextArea`), and the chronological/newest-first `HourExtensionHistory`.
  - `CleaningJobShow` renames the top metric `Est. hours` to `Hours` (showing effective hours, original hours if extended, and an `Extend` button when `In Progress` and authorized) and renders an `Hour extensions` card containing `<HourExtensionHistory />`.
  - `CleaningJobEdit` loads `useCleaningJobHourDurations(id)` and passes `extendedHours` + `originalHours` to `JobDetailFields` so that whenever an entry exists in `cleaning_jobs_hour_durations`, the locked `Hours` input also displays the latest `new_hours` (while keeping `cleaning_jobs.hours` in a hidden field so saving other edits keeps `cleaning_jobs.hours` unchanged). Every place cleaning job hours are displayed (`CleaningJobList`, `CleaningJobShow`, `CleaningJobEdit`, `ExtendHoursModal`, `CleanerAssignment` utilization, and Dashboard charts) reflects the latest `new_hours` whenever present.

### Open question (does not block)

- Should `p_extend_by` allow more than 24 hours in a single extension or stay capped at 24 per extension (total `<= 168`)? Capped at 24 per extension (`<= 168` cumulative) is safe and reversible in a future migration.

## Out of scope

- Recalculating `cleaning_jobs.rate` or invoice totals automatically when hours are extended.
- Editing or deleting an already-recorded row in `cleaning_jobs_hour_durations`.
- Showing `hours` as a new column in `ClientShow`'s Cleaning Jobs sub-table (only `fetchClientJobs` is updated from `est_hours` to `hours`).
- Re-capturing `docs-site` PNG screenshots (only the markdown doc text is updated here).

---

## Phase 1: Database migration, seeds, pgTAP tests, and generated types

### Step 0: Baseline check

Run from repo root:

```bash
git status --short && supabase status
```

**Expect:** Clean working tree (or only unrelated untracked files) and local Supabase stack running. If Supabase is not running, run `pnpm db:start`.

### Step 1: Create migration `supabase/migrations/0107_cleaning_job_hours_and_extensions.sql`

Create `supabase/migrations/0107_cleaning_job_hours_and_extensions.sql` with the following full contents:

```sql
-- 0107_cleaning_job_hours_and_extensions:
-- 1) Rename cleaning_jobs.est_hours -> hours (original designated hours, locked once In Progress+).
-- 2) Add append-only cleaning_jobs_hour_durations table with RLS, app_permissions, and validation trigger.
-- 3) Add extend_cleaning_job_hours RPC (CAS + In Progress guard).
-- 4) Update cleaning job, cleaner capacity, and dashboard RPCs to use hours / latest new_hours.

-- 1. Rename est_hours -> hours on cleaning_jobs.
alter table public.cleaning_jobs rename column est_hours to hours;

-- 2. Lock cleaning_jobs.hours once status moves past Booked / Confirmed.
create function public.cleaning_jobs_enforce_hours_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_booked_id    constant uuid := '10000000-0000-0000-0000-000000000001';
  v_confirmed_id constant uuid := '10000000-0000-0000-0000-000000000002';
begin
  if new.hours is distinct from old.hours
     and old.cleaning_status_id not in (v_booked_id, v_confirmed_id) then
    raise exception 'Hours can only be modified while the cleaning job is Booked or Confirmed'
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create trigger cleaning_jobs_enforce_hours_lock
  before update of hours on public.cleaning_jobs
  for each row
  when (old.hours is distinct from new.hours)
  execute function public.cleaning_jobs_enforce_hours_lock();

-- 3. Create cleaning_jobs_hour_durations (append-only extension log).
create table public.cleaning_jobs_hour_durations (
  id              uuid primary key default gen_random_uuid(),
  cleaning_job_id uuid not null references public.cleaning_jobs (id) on delete cascade,
  new_hours       numeric(5, 2) not null check (new_hours > 0 and new_hours <= 168),
  reason          text not null check (char_length(trim(reason)) > 0 and char_length(reason) <= 500),
  changed_by      uuid null references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);

create index cleaning_jobs_hour_durations_job_created_idx
  on public.cleaning_jobs_hour_durations (cleaning_job_id, created_at desc, id desc);

alter table public.cleaning_jobs_hour_durations enable row level security;

revoke all on public.cleaning_jobs_hour_durations from anon, authenticated;
grant select, insert on public.cleaning_jobs_hour_durations to authenticated;

create policy cleaning_jobs_hour_durations_select
  on public.cleaning_jobs_hour_durations for select to authenticated
  using ((select public.has_permission('cleaning_jobs_hour_durations', 'read')));

create policy cleaning_jobs_hour_durations_insert
  on public.cleaning_jobs_hour_durations for insert to authenticated
  with check ((select public.has_permission('cleaning_jobs_hour_durations', 'create')));

insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'cleaning_jobs_hour_durations', true, true,  false, false),
  ('30000000-0000-0000-0000-000000000002', 'cleaning_jobs_hour_durations', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'cleaning_jobs_hour_durations', true, true,  false, false);

create function public.cleaning_jobs_hour_durations_validate_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_in_prog_id     constant uuid := '10000000-0000-0000-0000-000000000003';
  v_status_id      uuid;
  v_original_hours integer;
  v_current_hours  numeric;
  v_actor          uuid;
begin
  select j.cleaning_status_id, j.hours
    into v_status_id, v_original_hours
    from public.cleaning_jobs j
   where j.id = new.cleaning_job_id
     for update;

  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = 'foreign_key_violation';
  end if;

  if v_status_id <> v_in_prog_id then
    raise exception 'Hours can only be extended while the cleaning job is In Progress'
      using errcode = 'restrict_violation';
  end if;

  select coalesce(
    (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where d.cleaning_job_id = new.cleaning_job_id
       order by d.created_at desc, d.id desc
       limit 1
    ),
    v_original_hours::numeric
  )
    into v_current_hours;

  if new.new_hours <= v_current_hours then
    raise exception 'New hours must be greater than current assigned hours'
      using errcode = 'check_violation';
  end if;

  new.reason := trim(new.reason);

  select p.id
    into v_actor
    from public.profiles p
   where p.id = (select auth.uid());

  new.changed_by := coalesce(v_actor, new.changed_by);

  return new;
end;
$$;

create trigger cleaning_jobs_hour_durations_validate_insert
  before insert on public.cleaning_jobs_hour_durations
  for each row execute function public.cleaning_jobs_hour_durations_validate_insert();

-- 4. RPC: extend_cleaning_job_hours.
create function public.extend_cleaning_job_hours(
  p_job_id         uuid,
  p_extend_by      numeric,
  p_reason         text,
  p_expected_hours numeric default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_in_prog_id     constant uuid := '10000000-0000-0000-0000-000000000003';
  v_status_id      uuid;
  v_original_hours integer;
  v_current_hours  numeric;
  v_new_hours      numeric(5, 2);
  v_reason         text;
  v_id             uuid;
begin
  if not public.has_permission('cleaning_jobs_hour_durations', 'create') then
    raise exception 'You do not have permission to extend cleaning job hours' using errcode = '42501';
  end if;

  if p_extend_by is null or p_extend_by <= 0 or p_extend_by > 24 or round(p_extend_by, 2) <> p_extend_by then
    raise exception 'Extension hours must be greater than 0 and at most 24 (up to 2 decimal places)'
      using errcode = '22023';
  end if;

  v_reason := nullif(trim(coalesce(p_reason, '')), '');
  if v_reason is null then
    raise exception 'A reason is required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'Reason can be at most 500 characters' using errcode = '22023';
  end if;

  select j.cleaning_status_id, j.hours
    into v_status_id, v_original_hours
    from public.cleaning_jobs j
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  if v_status_id <> v_in_prog_id then
    raise exception 'Hours can only be extended while the cleaning job is In Progress'
      using errcode = '22023';
  end if;

  select coalesce(
    (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where d.cleaning_job_id = p_job_id
       order by d.created_at desc, d.id desc
       limit 1
    ),
    v_original_hours::numeric
  )
    into v_current_hours;

  if p_expected_hours is not null and v_current_hours is distinct from p_expected_hours then
    raise exception 'Hours were updated by someone else. Reload and try again.'
      using errcode = '40001';
  end if;

  if v_current_hours + p_extend_by > 168 then
    raise exception 'Total assigned hours cannot exceed 168' using errcode = '22023';
  end if;

  v_new_hours := round(v_current_hours + p_extend_by, 2);

  insert into public.cleaning_jobs_hour_durations (cleaning_job_id, new_hours, reason)
  values (p_job_id, v_new_hours, v_reason)
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.extend_cleaning_job_hours(uuid, numeric, text, numeric) from public, anon;
grant  execute on function public.extend_cleaning_job_hours(uuid, numeric, text, numeric) to authenticated;

-- 5. Update create_cleaning_job to read and store hours instead of est_hours.
create or replace function public.create_cleaning_job(p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_client            jsonb := p_payload -> 'client';
  v_contact           jsonb := p_payload -> 'contact';
  v_property          jsonb := p_payload -> 'property';
  v_company_id        uuid;
  v_schedule          timestamptz;
  v_hours             numeric;
  v_rate              numeric;
  v_sqft              double precision;
  v_name              text;
  v_type_ids          uuid[];
  v_cleaner_ids       uuid[];
  v_recurring_type_id uuid;
  v_effective_from    date;
  v_effective_to      date;
  v_effective_period  daterange;
  v_found             integer;
  v_client_id         uuid;
  v_contact_id        uuid;
  v_property_id       uuid;
  v_job_id            uuid;
begin
  if not public.has_permission('cleaning_jobs', 'create') then
    raise exception 'You do not have permission to create cleaning jobs' using errcode = '42501';
  end if;

  v_company_id := nullif(p_payload ->> 'company_id', '')::uuid;
  v_schedule := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_hours := nullif(p_payload ->> 'hours', '')::numeric;
  v_rate := nullif(p_payload ->> 'rate', '')::numeric;
  v_recurring_type_id := nullif(p_payload ->> 'recurring_type_id', '')::uuid;
  v_effective_from := public.parse_iso_date_param(p_payload ->> 'effective_from', 'Effective start date');
  v_effective_to := public.parse_iso_date_param(p_payload ->> 'effective_to', 'Effective end date');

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
  if v_hours is null or v_hours < 1 or v_hours > 24 or v_hours <> trunc(v_hours) then
    raise exception 'Hours must be a whole number from 1 to 24' using errcode = '22023';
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

  if v_recurring_type_id is null and (v_effective_from is not null or v_effective_to is not null) then
    raise exception 'Choose a recurring type when setting an effective period' using errcode = '22023';
  end if;
  if v_recurring_type_id is not null
     and not exists (select 1 from public.recurring_types where id = v_recurring_type_id) then
    raise exception 'That recurring type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;
  if v_effective_from is not null and v_effective_to is not null and v_effective_from > v_effective_to then
    raise exception 'Effective end date cannot be before the start date' using errcode = '22023';
  end if;

  if v_recurring_type_id is not null then
    if not public.has_permission('recurring_cleaning_jobs', 'create') then
      raise exception 'You do not have permission to create recurring cleaning jobs' using errcode = '42501';
    end if;
    v_effective_period := case
      when v_effective_from is null and v_effective_to is null then null
      when v_effective_from is not null and v_effective_to is null then daterange(v_effective_from, null, '[)')
      when v_effective_from is null and v_effective_to is not null then daterange(null, v_effective_to, '(]')
      else daterange(v_effective_from, v_effective_to, '[]')
    end;
  end if;

  if cardinality(v_type_ids) = 0 then
    raise exception 'Choose at least one cleaning type' using errcode = '22023';
  end if;
  select count(*) into v_found from public.cleaning_types where id = any(v_type_ids);
  if v_found <> cardinality(v_type_ids) then
    raise exception 'A cleaning type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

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
       or nullif(trim(v_contact ->> 'last_name'), '') is null then
      raise exception 'The contact name is required' using errcode = '22023';
    end if;
    if char_length(trim(v_contact ->> 'first_name')) > 100
       or char_length(trim(v_contact ->> 'last_name')) > 100 then
      raise exception 'The contact name is too long' using errcode = '22023';
    end if;
    if char_length(trim(v_contact ->> 'contact_no')) > 50 then
      raise exception 'The contact number is too long' using errcode = '22023';
    end if;
    if char_length(trim(coalesce(v_contact ->> 'messenger_link', ''))) > 500 then
      raise exception 'The Messenger link is too long' using errcode = '22023';
    end if;
    if char_length(trim(coalesce(v_contact ->> 'whatsapp', ''))) > 50 then
      raise exception 'The WhatsApp number is too long' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.contacts
       where client_id = v_client_id
         and lower(btrim(first_name)) = lower(btrim(v_contact ->> 'first_name'))
         and lower(btrim(last_name)) = lower(btrim(v_contact ->> 'last_name'))
         and coalesce(btrim(contact_no), '') = coalesce(btrim(v_contact ->> 'contact_no'), '')
    ) then
      raise exception 'This contact already exists for this client. Pick them from the list.'
        using errcode = '23505';
    end if;
    insert into public.contacts (client_id, first_name, last_name, contact_no, messenger_link, whatsapp)
    values (
      v_client_id,
      trim(v_contact ->> 'first_name'),
      trim(v_contact ->> 'last_name'),
      nullif(trim(v_contact ->> 'contact_no'), ''),
      nullif(trim(v_contact ->> 'messenger_link'), ''),
      nullif(trim(v_contact ->> 'whatsapp'), '')
    )
    returning id into v_contact_id;
  end if;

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
    v_sqft := nullif(trim(coalesce(v_property ->> 'sqft', '')), '')::double precision;
    if v_sqft is not null and (v_sqft < 1 or v_sqft > 1000000) then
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
    schedule, client_id, property_id, contact_id, hours, cleaners_needed, rate, description, pets
  )
  values (
    v_schedule,
    v_client_id,
    v_property_id,
    v_contact_id,
    v_hours::integer,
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

  if v_recurring_type_id is not null then
    insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period)
    values (v_job_id, v_recurring_type_id, v_effective_period);
  end if;

  return v_job_id;
end;
$$;

-- 6. Update update_cleaning_job to read hours and enforce lock when status is In Progress onwards.
create or replace function public.update_cleaning_job(p_job_id uuid, p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_booked_id         constant uuid := '10000000-0000-0000-0000-000000000001';
  v_confirmed_id      constant uuid := '10000000-0000-0000-0000-000000000002';
  v_in_prog_id        constant uuid := '10000000-0000-0000-0000-000000000003';
  v_cancelled_id      constant uuid := '10000000-0000-0000-0000-000000000005';
  v_client_id         uuid;
  v_company_id        uuid;
  v_current_status_id uuid;
  v_current_hours     integer;
  v_status_id         uuid;
  v_schedule          timestamptz;
  v_hours             numeric;
  v_rate              numeric;
  v_contact_id        uuid;
  v_property_id       uuid;
  v_type_ids          uuid[];
  v_cleaner_ids       uuid[];
  v_new_ids           uuid[];
  v_recurring_type_id uuid;
  v_effective_from    date;
  v_effective_to      date;
  v_effective_period  daterange;
  v_found             integer;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;

  select j.client_id, cl.company_id, j.cleaning_status_id, j.hours
    into v_client_id, v_company_id, v_current_status_id, v_current_hours
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  if v_current_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified' using errcode = '22023';
  end if;

  v_schedule          := nullif(p_payload ->> 'schedule', '')::timestamptz;
  v_status_id         := nullif(p_payload ->> 'cleaning_status_id', '')::uuid;
  v_hours             := nullif(p_payload ->> 'hours', '')::numeric;
  v_rate              := nullif(p_payload ->> 'rate', '')::numeric;
  v_contact_id        := nullif(p_payload ->> 'contact_id', '')::uuid;
  v_property_id       := nullif(p_payload ->> 'property_id', '')::uuid;
  v_recurring_type_id := nullif(p_payload ->> 'recurring_type_id', '')::uuid;
  v_effective_from    := public.parse_iso_date_param(p_payload ->> 'effective_from', 'Effective start date');
  v_effective_to      := public.parse_iso_date_param(p_payload ->> 'effective_to', 'Effective end date');

  select coalesce(array_agg(distinct t.id::uuid) filter (where t.id is not null), '{}'::uuid[])
    into v_type_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaning_type_ids', '[]'::jsonb)) as t(id);

  select coalesce(array_agg(distinct c.id::uuid) filter (where c.id is not null), '{}'::uuid[])
    into v_cleaner_ids
    from jsonb_array_elements_text(coalesce(p_payload -> 'cleaner_ids', '[]'::jsonb)) as c(id);

  if v_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;
  if v_hours is null or v_hours < 1 or v_hours > 24 or v_hours <> trunc(v_hours) then
    raise exception 'Hours must be a whole number from 1 to 24' using errcode = '22023';
  end if;
  if v_current_status_id not in (v_booked_id, v_confirmed_id)
     and v_hours::integer is distinct from v_current_hours then
    raise exception 'Hours can only be modified while the cleaning job is Booked or Confirmed'
      using errcode = '22023';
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

  if v_recurring_type_id is null and (v_effective_from is not null or v_effective_to is not null) then
    raise exception 'Choose a recurring type when setting an effective period' using errcode = '22023';
  end if;
  if v_recurring_type_id is not null
     and not exists (select 1 from public.recurring_types where id = v_recurring_type_id) then
    raise exception 'That recurring type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;
  if v_effective_from is not null and v_effective_to is not null and v_effective_from > v_effective_to then
    raise exception 'Effective end date cannot be before the start date' using errcode = '22023';
  end if;

  if v_status_id is null
     or not exists (select 1 from public.cleaning_statuses where id = v_status_id) then
    raise exception 'That status is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;
  if v_status_id = v_cancelled_id
     and v_current_status_id not in (v_booked_id, v_confirmed_id, v_in_prog_id) then
    raise exception 'Only Booked, Confirmed, or In Progress cleaning jobs can be cancelled' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_payload ->> 'cancellation_reason', ''))) > 500 then
    raise exception 'Cancellation reason can be at most 500 characters' using errcode = '22023';
  end if;
  if v_status_id <> v_cancelled_id
     and nullif(trim(coalesce(p_payload ->> 'cancellation_reason', '')), '') is not null then
    raise exception 'Only cancelled cleaning jobs can have a cancellation reason' using errcode = '22023';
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
         hours              = v_hours::integer,
         cleaners_needed    = greatest(1, cardinality(v_cleaner_ids)),
         rate                = v_rate,
         description         = nullif(trim(p_payload ->> 'notes'), ''),
         pets                = nullif(trim(p_payload ->> 'pets'), ''),
         cancellation_reason = case
           when v_status_id = v_cancelled_id then nullif(trim(coalesce(p_payload ->> 'cancellation_reason', '')), '')
           else null
         end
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

  if v_recurring_type_id is null then
    if exists (select 1 from public.recurring_cleaning_jobs where cleaning_job_id = p_job_id) then
      if not public.has_permission('recurring_cleaning_jobs', 'delete') then
        raise exception 'You do not have permission to remove recurring settings' using errcode = '42501';
      end if;
      delete from public.recurring_cleaning_jobs where cleaning_job_id = p_job_id;
    end if;
  else
    if not public.has_permission('recurring_cleaning_jobs', 'create')
       or not public.has_permission('recurring_cleaning_jobs', 'update') then
      raise exception 'You do not have permission to change recurring settings' using errcode = '42501';
    end if;
    v_effective_period := case
      when v_effective_from is null and v_effective_to is null then null
      when v_effective_from is not null and v_effective_to is null then daterange(v_effective_from, null, '[)')
      when v_effective_from is null and v_effective_to is not null then daterange(null, v_effective_to, '(]')
      else daterange(v_effective_from, v_effective_to, '[]')
    end;
    insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period)
    values (p_job_id, v_recurring_type_id, v_effective_period)
    on conflict (cleaning_job_id) do update
      set recurring_type_id = excluded.recurring_type_id,
          effective_period  = excluded.effective_period;
  end if;

  return p_job_id;
end;
$$;

-- 7. Update schedule_next_cleaning_job and reschedule_cancelled_cleaning_job to copy hours.
create or replace function public.schedule_next_cleaning_job(
  p_source_job_id uuid,
  p_schedule      timestamptz,
  p_time_zone     text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id     constant uuid := '10000000-0000-0000-0000-000000000005';
  v_src              record;
  v_rec              record;
  v_tz               text;
  v_schedule_date    date;
  v_lower_inc        date;
  v_upper_inc        date;
  v_effective_period daterange;
  v_new_id           uuid;
begin
  if not public.has_permission('cleaning_jobs', 'create')
     or not public.has_permission('recurring_cleaning_jobs', 'create')
     or not public.has_permission('recurring_cleaning_jobs', 'update') then
    raise exception 'You do not have permission to schedule recurring cleaning jobs'
      using errcode = '42501';
  end if;

  if p_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;

  if p_schedule < now() then
    raise exception 'The next cleaning date and time cannot be in the past' using errcode = '22023';
  end if;

  v_tz := nullif(trim(coalesce(p_time_zone, '')), '');
  if v_tz is null then
    select nullif(trim(preferred_time_zone), '')
      into v_tz
      from public.profiles
     where id = auth.uid();
  end if;
  v_tz := coalesce(v_tz, 'America/Edmonton');
  if not exists (select 1 from pg_timezone_names where name = v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  select j.*
    into v_src
    from public.cleaning_jobs j
   where j.id = p_source_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  if v_src.cleaning_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs must be rescheduled instead of duplicated'
      using errcode = '22023';
  end if;

  if p_schedule <= v_src.schedule then
    raise exception 'The next cleaning date and time must be after the current cleaning job'
      using errcode = '22023';
  end if;

  select r.*
    into v_rec
    from public.recurring_cleaning_jobs r
   where r.cleaning_job_id = p_source_job_id
     for update of r;
  if not found then
    raise exception 'That cleaning job is not marked as recurring' using errcode = '22023';
  end if;

  if v_rec.next_cleaning_job_id is not null then
    raise exception 'The next cleaning job has already been scheduled' using errcode = '23505';
  end if;

  v_effective_period := v_rec.effective_period;
  if v_rec.effective_period is not null then
    v_schedule_date := (p_schedule at time zone v_tz)::date;
    v_lower_inc := case
      when lower_inf(v_rec.effective_period) then null
      when lower_inc(v_rec.effective_period) then lower(v_rec.effective_period)
      else lower(v_rec.effective_period) + 1
    end;
    v_upper_inc := case
      when upper_inf(v_rec.effective_period) then null
      when upper_inc(v_rec.effective_period) then upper(v_rec.effective_period)
      else upper(v_rec.effective_period) - 1
    end;

    if v_lower_inc is not null and v_schedule_date < v_lower_inc then
      v_lower_inc := v_schedule_date;
    end if;
    if v_upper_inc is not null and v_schedule_date > v_upper_inc then
      v_upper_inc := v_schedule_date;
    end if;

    v_effective_period := case
      when v_lower_inc is null and v_upper_inc is null then null
      when v_lower_inc is not null and v_upper_inc is null then daterange(v_lower_inc, null, '[)')
      when v_lower_inc is null and v_upper_inc is not null then daterange(null, v_upper_inc, '(]')
      else daterange(v_lower_inc, v_upper_inc, '[]')
    end;
  end if;

  insert into public.cleaning_jobs (
    schedule, client_id, property_id, contact_id, hours, cleaners_needed, rate, pets, description
  )
  values (
    p_schedule,
    v_src.client_id,
    v_src.property_id,
    v_src.contact_id,
    v_src.hours,
    1,
    v_src.rate,
    v_src.pets,
    v_src.description
  )
  returning id into v_new_id;

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select v_new_id, t.cleaning_type_id
    from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_source_job_id;

  insert into public.recurring_cleaning_jobs (cleaning_job_id, series_id, recurring_type_id, effective_period)
  values (v_new_id, v_rec.series_id, v_rec.recurring_type_id, v_effective_period);

  update public.recurring_cleaning_jobs
     set next_cleaning_job_id = v_new_id,
         effective_period     = v_effective_period
   where id = v_rec.id;

  return v_new_id;
end;
$$;

create or replace function public.reschedule_cancelled_cleaning_job(
  p_source_job_id uuid,
  p_schedule      timestamptz,
  p_time_zone     text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id     constant uuid := '10000000-0000-0000-0000-000000000005';
  v_src              record;
  v_rec              record;
  v_has_rec          boolean := false;
  v_tz               text;
  v_schedule_date    date;
  v_lower_inc        date;
  v_upper_inc        date;
  v_effective_period daterange;
  v_new_id           uuid;
begin
  if not public.has_permission('cleaning_jobs', 'create')
     or not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to reschedule cleaning jobs'
      using errcode = '42501';
  end if;

  if p_schedule is null then
    raise exception 'The date and time are required' using errcode = '22023';
  end if;

  if p_schedule < now() then
    raise exception 'The rescheduled date and time cannot be in the past' using errcode = '22023';
  end if;

  v_tz := nullif(trim(coalesce(p_time_zone, '')), '');
  if v_tz is null then
    select nullif(trim(preferred_time_zone), '')
      into v_tz
      from public.profiles
     where id = auth.uid();
  end if;
  v_tz := coalesce(v_tz, 'America/Edmonton');
  if not exists (select 1 from pg_timezone_names where name = v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  select j.*
    into v_src
    from public.cleaning_jobs j
   where j.id = p_source_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;

  if v_src.cleaning_status_id <> v_cancelled_id then
    raise exception 'Only cancelled cleaning jobs can be rescheduled' using errcode = '22023';
  end if;

  if v_src.rescheduled_to_job_id is not null then
    raise exception 'This cancelled cleaning job has already been rescheduled' using errcode = '23505';
  end if;

  select r.*
    into v_rec
    from public.recurring_cleaning_jobs r
   where r.cleaning_job_id = p_source_job_id;
  v_has_rec := found;

  if v_has_rec and not public.has_permission('recurring_cleaning_jobs', 'create') then
    raise exception 'You do not have permission to reschedule recurring cleaning jobs'
      using errcode = '42501';
  end if;

  insert into public.cleaning_jobs (
    schedule, client_id, property_id, contact_id, hours, cleaners_needed, rate, pets, description
  )
  values (
    p_schedule,
    v_src.client_id,
    v_src.property_id,
    v_src.contact_id,
    v_src.hours,
    1,
    v_src.rate,
    v_src.pets,
    v_src.description
  )
  returning id into v_new_id;

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select v_new_id, t.cleaning_type_id
    from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_source_job_id;

  if v_has_rec then
    v_effective_period := v_rec.effective_period;
    if v_rec.effective_period is not null then
      v_schedule_date := (p_schedule at time zone v_tz)::date;
      v_lower_inc := case
        when lower_inf(v_rec.effective_period) then null
        when lower_inc(v_rec.effective_period) then lower(v_rec.effective_period)
        else lower(v_rec.effective_period) + 1
      end;
      v_upper_inc := case
        when upper_inf(v_rec.effective_period) then null
        when upper_inc(v_rec.effective_period) then upper(v_rec.effective_period)
        else upper(v_rec.effective_period) - 1
      end;

      if v_lower_inc is not null and v_schedule_date < v_lower_inc then
        v_lower_inc := v_schedule_date;
      end if;
      if v_upper_inc is not null and v_schedule_date > v_upper_inc then
        v_upper_inc := v_schedule_date;
      end if;

      v_effective_period := case
        when v_lower_inc is null and v_upper_inc is null then null
        when v_lower_inc is not null and v_upper_inc is null then daterange(v_lower_inc, null, '[)')
        when v_lower_inc is null and v_upper_inc is not null then daterange(null, v_upper_inc, '(]')
        else daterange(v_lower_inc, v_upper_inc, '[]')
      end;
    end if;

    insert into public.recurring_cleaning_jobs (cleaning_job_id, series_id, recurring_type_id, effective_period)
    values (v_new_id, v_rec.series_id, v_rec.recurring_type_id, v_effective_period);
  end if;

  perform set_config('app.rescheduling_job_id', p_source_job_id::text, true);
  update public.cleaning_jobs
     set rescheduled_to_job_id = v_new_id
   where id = p_source_job_id;
  perform set_config('app.rescheduling_job_id', '', true);

  return v_new_id;
end;
$$;

-- 8. Update get_cleaners_hours and dashboard hours RPCs to use latest new_hours (fallback to hours).
create or replace function public.get_cleaners_hours(
  p_date_from           date,
  p_date_to             date,
  p_time_zone           text   default 'America/Edmonton',
  p_cleaning_status_ids uuid[] default null
)
returns table (
  cleaner_id      uuid,
  hours_by_status jsonb,
  utilization     numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_tz           text := coalesce(p_time_zone, 'America/Edmonton');
  v_from         timestamptz;
  v_to           timestamptz;
begin
  if p_date_from is null or p_date_to is null then
    raise exception 'Date range start and end are required' using errcode = '22004';
  end if;

  if p_date_from > p_date_to then
    raise exception 'date range starts after it ends' using errcode = '22023';
  end if;

  if not public.is_valid_time_zone(v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  v_from := p_date_from::timestamp at time zone v_tz;
  v_to   := (p_date_to + 1)::timestamp at time zone v_tz;

  return query
  with active_hours as (
    select distinct on (ch.cleaner_id)
      ch.cleaner_id,
      ch.hours
    from public.cleaners_hours ch
    where ch.effective_period && daterange(p_date_from, p_date_to, '[]')
    order by
      ch.cleaner_id,
      (ch.effective_period @> p_date_from) desc,
      lower(ch.effective_period) asc nulls first
  ),
  job_hours_by_status as (
    select
      a.cleaner_id,
      s.name as status_name,
      coalesce(trim_scale(sum(coalesce(ext.new_hours, j.hours::numeric))), 0) as hours
    from public.cleaning_job_assignments a
    join public.cleaning_jobs j on j.id = a.cleaning_job_id
    join public.cleaning_statuses s on s.id = j.cleaning_status_id
    left join lateral (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where d.cleaning_job_id = j.id
       order by d.created_at desc, d.id desc
       limit 1
    ) ext on true
    where j.schedule >= v_from
      and j.schedule < v_to
      and s.id <> v_cancelled_id
      and (coalesce(cardinality(p_cleaning_status_ids), 0) = 0
           or j.cleaning_status_id = any (p_cleaning_status_ids))
    group by a.cleaner_id, s.name
  ),
  cleaner_status_totals as (
    select
      c.id as cleaner_id,
      coalesce(
        jsonb_object_agg(s.name, coalesce(jhs.hours, 0)),
        '{}'::jsonb
      ) as hours_by_status,
      coalesce(sum(jhs.hours), 0)::numeric as total_hours
    from public.cleaners c
    join public.cleaning_statuses s on s.id <> v_cancelled_id
    left join job_hours_by_status jhs
      on jhs.cleaner_id = c.id
     and jhs.status_name = s.name
    group by c.id
  )
  select
    cst.cleaner_id,
    cst.hours_by_status,
    case
      when ah.hours is null then null::numeric
      when ah.hours = 0 then case when cst.total_hours > 0 then 100::numeric else 0::numeric end
      else least(
        100::numeric,
        round((cst.total_hours * 100) / ah.hours, 2)
      )
    end as utilization
  from cleaner_status_totals cst
  left join active_hours ah on ah.cleaner_id = cst.cleaner_id
  order by cst.cleaner_id;
end;
$$;

create or replace function public.get_dashboard_booked_hours_vs_capacity(
  p_time_zone text default 'America/Edmonton'
)
returns table (
  day            date,
  booked_hours   numeric,
  capacity_hours numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz           text        := public.dashboard_validate_tz(p_time_zone);
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_today        date        := (now() at time zone v_tz)::date;
  v_from         timestamptz := v_today::timestamp at time zone v_tz;
  v_to           timestamptz := (v_today + 14)::timestamp at time zone v_tz;
begin
  return query
  with days as (
    select g.d::date as day_date
    from generate_series(v_today, v_today + 13, interval '1 day') as g(d)
  ),
  booked as (
    select
      (j.schedule at time zone v_tz)::date as job_day,
      coalesce(sum(coalesce(ext.new_hours, j.hours::numeric) * j.cleaners_needed), 0)::numeric as hrs
    from public.cleaning_jobs j
    left join lateral (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where d.cleaning_job_id = j.id
       order by d.created_at desc, d.id desc
       limit 1
    ) ext on true
    where j.cleaning_status_id <> v_cancelled_id
      and j.schedule >= v_from
      and j.schedule < v_to
    group by 1
  ),
  cap as (
    select
      d.day_date,
      coalesce(round(sum(ch.hours::numeric) / 7.0, 2), 0)::numeric as hrs
    from days d
    left join public.cleaners_hours ch
      on ch.effective_period @> d.day_date
    group by d.day_date
  )
  select
    d.day_date,
    coalesce(b.hrs, 0)::numeric,
    cap.hrs
  from days d
  left join booked b on b.job_day = d.day_date
  join cap on cap.day_date = d.day_date
  order by d.day_date asc;
end;
$$;

create or replace function public.get_dashboard_cleaner_utilization(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  cleaner_id          uuid,
  cleaner_name        text,
  booked_hours        numeric,
  capacity_hours      numeric,
  utilization_percent numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz           text        := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_from         timestamptz := p_date_from::timestamp at time zone v_tz;
  v_to           timestamptz := (p_date_to + 1)::timestamp at time zone v_tz;
begin
  return query
  with days as (
    select g.d::date as day_date
    from generate_series(p_date_from, p_date_to, interval '1 day') as g(d)
  ),
  cap as (
    select
      ch.cleaner_id,
      round(sum(ch.hours::numeric / 7.0), 2) as hrs
    from days d
    join public.cleaners_hours ch on ch.effective_period @> d.day_date
    group by ch.cleaner_id
  ),
  booked as (
    select
      a.cleaner_id,
      coalesce(sum(coalesce(ext.new_hours, j.hours::numeric)), 0)::numeric as hrs
    from public.cleaning_job_assignments a
    join public.cleaning_jobs j on j.id = a.cleaning_job_id
    left join lateral (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where d.cleaning_job_id = j.id
       order by d.created_at desc, d.id desc
       limit 1
    ) ext on true
    where j.cleaning_status_id <> v_cancelled_id
      and j.schedule >= v_from
      and j.schedule < v_to
    group by a.cleaner_id
  )
  select
    c.id,
    concat_ws(' ', c.first_name, c.middle_name, c.last_name),
    coalesce(b.hrs, 0)::numeric as booked_hours,
    cap.hrs as capacity_hours,
    case
      when cap.hrs is null then null::numeric
      when cap.hrs = 0 then case when coalesce(b.hrs, 0) > 0 then 100::numeric else 0::numeric end
      else round((coalesce(b.hrs, 0) * 100.0) / cap.hrs, 1)
    end as utilization_percent
  from public.cleaners c
  left join booked b on b.cleaner_id = c.id
  left join cap on cap.cleaner_id = c.id
  order by utilization_percent desc nulls last, booked_hours desc, c.last_name asc, c.first_name asc;
end;
$$;

-- 9. Update get_cleaning_jobs to return hours, effective_hours, extension_count, and support hours sort.
drop function if exists public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[], text[]);

create function public.get_cleaning_jobs(
  p_cleaner_ids         uuid[]    default null,
  p_company_ids         uuid[]    default null,
  p_client_ids          uuid[]    default null,
  p_cleaning_type_ids   uuid[]    default null,
  p_cleaning_status_ids uuid[]    default null,
  p_feedback_search     text      default null,
  p_ratings             integer[] default null,
  p_date_range          text      default null,
  p_date_from           date      default null,
  p_date_to             date      default null,
  p_time_zone           text      default 'America/Edmonton',
  p_sort_by             text      default 'schedule',
  p_sort_dir            text      default 'desc',
  p_page                integer   default 1,
  p_page_size           integer   default 10,
  p_search              text      default null,
  p_uninvoiced_only     boolean   default false,
  p_recurring_type_ids  uuid[]    default null,
  p_payment_statuses    text[]    default null
)
returns table (
  id                     uuid,
  schedule               timestamptz,
  rate                   numeric,
  pets                   text,
  description            text,
  status_name            text,
  client_id              uuid,
  client_name            text,
  company_id             uuid,
  company_name           text,
  company_color          text,
  status_color           text,
  address                text,
  contact_no             text,
  whatsapp               text,
  messenger_link         text,
  cleaners               jsonb,
  cleaning_types         jsonb,
  feedbacks              jsonb,
  avg_rating             numeric,
  status_id              uuid,
  recurring_type_id      uuid,
  recurring_type_name    text,
  recurring_type_color   text,
  payment_status         text,
  payment_percent        integer,
  payment_invoice_id     uuid,
  payment_invoice_number text,
  payment_invoice_total  numeric,
  payment_paid_amount    numeric,
  cancellation_reason    text,
  rescheduled_to_job_id  uuid,
  hours                  integer,
  effective_hours        numeric,
  extension_count        bigint,
  total_count            bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_size   integer := least(greatest(coalesce(p_page_size, 10), 1), 100);
  v_offset integer := (greatest(coalesce(p_page, 1), 1) - 1) * v_size;
  v_search text := nullif(trim(p_feedback_search), '');
  v_any    text := nullif(trim(p_search), '');
  v_tz     text := coalesce(p_time_zone, 'America/Edmonton');
  v_today  timestamp;
  v_from   timestamptz;
  v_to     timestamptz;
begin
  if p_sort_by is null or p_sort_by not in ('schedule', 'client', 'status', 'cleaning_type', 'recurring_type', 'payment_status', 'rating', 'rate', 'hours') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;
  if p_payment_statuses is not null and exists (
    select 1
      from unnest(p_payment_statuses) as ps
     where ps is null or ps not in ('no_invoice', 'draft', 'awaiting_payment', 'partial', 'paid')
  ) then
    raise exception 'invalid payment status filter' using errcode = '22023';
  end if;

  if not public.is_valid_time_zone(v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  v_today := date_trunc('day', now() at time zone v_tz);
  if p_date_range is not null then
    case p_date_range
      when 'next_month' then
        v_from := (date_trunc('month', v_today) + interval '1 month') at time zone v_tz;
        v_to   := (date_trunc('month', v_today) + interval '2 months') at time zone v_tz;
      when 'current_week' then
        v_from := date_trunc('week', v_today) at time zone v_tz;
        v_to   := (date_trunc('week', v_today) + interval '7 days') at time zone v_tz;
      when 'current_month' then
        v_from := date_trunc('month', v_today) at time zone v_tz;
        v_to   := (date_trunc('month', v_today) + interval '1 month') at time zone v_tz;
      when 'last_3_months' then
        v_from := (v_today - interval '3 months') at time zone v_tz;
        v_to   := (v_today + interval '1 day') at time zone v_tz;
      when 'last_6_months' then
        v_from := (v_today - interval '6 months') at time zone v_tz;
        v_to   := (v_today + interval '1 day') at time zone v_tz;
      when 'custom' then
        if p_date_from is not null and p_date_to is not null and p_date_from > p_date_to then
          raise exception 'date range starts after it ends' using errcode = '22023';
        end if;
        v_from := p_date_from::timestamp at time zone v_tz;
        v_to   := (p_date_to + 1)::timestamp at time zone v_tz;
      else
        raise exception 'invalid date range: %', p_date_range using errcode = '22023';
    end case;
  end if;

  return query
  with ranked as (
    select
      j.id,
      count(*) over () as total_count,
      row_number() over (
        order by
          case when p_sort_by = 'schedule' and p_sort_dir = 'asc'  then j.schedule end asc  nulls last,
          case when p_sort_by = 'schedule' and p_sort_dir = 'desc' then j.schedule end desc nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'asc'  then lower(c.name) end asc  nulls last,
          case when p_sort_by = 'client' and p_sort_dir = 'desc' then lower(c.name) end desc nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'asc'  then s.sort_order end asc  nulls last,
          case when p_sort_by = 'status' and p_sort_dir = 'desc' then s.sort_order end desc nulls last,
          case when p_sort_by = 'cleaning_type' and p_sort_dir = 'asc' then (
            select string_agg(ct.name, ', ' order by ct.name)
            from public.cleaning_job_cleaning_types jct
            join public.cleaning_types ct on ct.id = jct.cleaning_type_id
            where jct.cleaning_job_id = j.id) end asc nulls last,
          case when p_sort_by = 'cleaning_type' and p_sort_dir = 'desc' then (
            select string_agg(ct.name, ', ' order by ct.name)
            from public.cleaning_job_cleaning_types jct
            join public.cleaning_types ct on ct.id = jct.cleaning_type_id
            where jct.cleaning_job_id = j.id) end desc nulls last,
          case when p_sort_by = 'recurring_type' and p_sort_dir = 'asc'  then rt.sort_order end asc  nulls last,
          case when p_sort_by = 'recurring_type' and p_sort_dir = 'desc' then rt.sort_order end desc nulls last,
          case when p_sort_by = 'payment_status' and p_sort_dir = 'asc'  then sort_ps.rank end asc  nulls first,
          case when p_sort_by = 'payment_status' and p_sort_dir = 'desc' then sort_ps.rank end desc nulls last,
          case when p_sort_by = 'hours' and p_sort_dir = 'asc'  then coalesce(sort_hr.new_hours, j.hours::numeric) end asc  nulls last,
          case when p_sort_by = 'hours' and p_sort_dir = 'desc' then coalesce(sort_hr.new_hours, j.hours::numeric) end desc nulls last,
          case when p_sort_by = 'rate' and p_sort_dir = 'asc'  then j.rate end asc  nulls last,
          case when p_sort_by = 'rate' and p_sort_dir = 'desc' then j.rate end desc nulls last,
          case when p_sort_by = 'rating' and p_sort_dir = 'asc' then (
            select avg(f.rating) from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id) end asc nulls last,
          case when p_sort_by = 'rating' and p_sort_dir = 'desc' then (
            select avg(f.rating) from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id) end desc nulls last,
          j.schedule desc,
          j.id
      ) as pos
    from public.cleaning_jobs j
    join public.clients c on c.id = j.client_id
    join public.cleaning_statuses s on s.id = j.cleaning_status_id
    left join public.recurring_cleaning_jobs rj on rj.cleaning_job_id = j.id
    left join public.recurring_types rt on rt.id = rj.recurring_type_id
    left join lateral (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where p_sort_by = 'hours'
         and d.cleaning_job_id = j.id
       order by d.created_at desc, d.id desc
       limit 1
    ) sort_hr on true
    left join lateral (
      select
        case
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 'draft'
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000003'
               or (inv.total > 0 and inv.paid_amount >= inv.total) then 'paid'
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000005'
               or inv.paid_amount > 0 then 'partial'
          else 'awaiting_payment'
        end as status,
        case
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 100
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000003'
               or (inv.total > 0 and inv.paid_amount >= inv.total) then 400
          when inv.invoice_status_id = '20000000-0000-0000-0000-000000000005'
               or (inv.paid_amount > 0 and inv.total > 0)
            then 200 + greatest(1, least(99, round(inv.paid_amount / inv.total * 100)::integer))
          else 200
        end as rank
      from public.invoice_cleaning_jobs icj
      join public.invoices inv on inv.id = icj.invoice_id
      where (p_sort_by = 'payment_status' or coalesce(cardinality(p_payment_statuses), 0) > 0)
        and icj.cleaning_job_id = j.id
        and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
      order by
        case inv.invoice_status_id
          when '20000000-0000-0000-0000-000000000003' then 1
          when '20000000-0000-0000-0000-000000000005' then 2
          when '20000000-0000-0000-0000-000000000002' then 3
          else 4
        end,
        inv.invoice_date desc,
        inv.updated_at desc
      limit 1
    ) sort_ps on true
    where (v_from is null or j.schedule >= v_from)
      and (v_to is null or j.schedule < v_to)
      and (coalesce(cardinality(p_client_ids), 0) = 0 or j.client_id = any (p_client_ids))
      and (coalesce(cardinality(p_company_ids), 0) = 0 or c.company_id = any (p_company_ids))
      and (coalesce(cardinality(p_cleaner_ids), 0) = 0 or exists (
            select 1 from public.cleaning_job_assignments a
            where a.cleaning_job_id = j.id and a.cleaner_id = any (p_cleaner_ids)))
      and (coalesce(cardinality(p_cleaning_status_ids), 0) = 0
           or j.cleaning_status_id = any (p_cleaning_status_ids))
      and (coalesce(cardinality(p_cleaning_type_ids), 0) = 0 or exists (
            select 1 from public.cleaning_job_cleaning_types jct
            where jct.cleaning_job_id = j.id and jct.cleaning_type_id = any (p_cleaning_type_ids)))
      and (coalesce(cardinality(p_recurring_type_ids), 0) = 0
           or rj.recurring_type_id = any (p_recurring_type_ids))
      and (coalesce(cardinality(p_payment_statuses), 0) = 0
           or coalesce(sort_ps.status, 'no_invoice') = any (p_payment_statuses))
      and (not coalesce(p_uninvoiced_only, false) or not exists (
            select 1
              from public.invoice_cleaning_jobs icj
              join public.invoices inv on inv.id = icj.invoice_id
             where icj.cleaning_job_id = j.id
               and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'))
      and (v_any is null or strpos(lower(coalesce(j.pets, '')), lower(v_any)) > 0
           or strpos(lower(coalesce(j.description, '')), lower(v_any)) > 0
           or exists (
             select 1 from public.properties pr
              where pr.id = j.property_id
                and (strpos(lower(pr.address_line_1), lower(v_any)) > 0
                  or strpos(lower(coalesce(pr.address_line_2, '')), lower(v_any)) > 0
                  or strpos(lower(pr.city), lower(v_any)) > 0
                  or strpos(lower(pr.province_state), lower(v_any)) > 0
                  or strpos(lower(pr.postal_code), lower(v_any)) > 0))
           or exists (
             select 1 from public.cleaning_feedbacks f
              where f.cleaning_job_id = j.id
                and strpos(lower(coalesce(f.feedback, '')), lower(v_any)) > 0))
      and (v_search is null or exists (
            select 1 from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id
              and strpos(lower(f.feedback), lower(v_search)) > 0))
      and (coalesce(cardinality(p_ratings), 0) = 0 or exists (
            select 1 from public.cleaning_feedbacks f
            where f.cleaning_job_id = j.id and f.rating = any (p_ratings)))
  )
  select
    j.id,
    j.schedule,
    j.rate,
    j.pets,
    j.description,
    s.name,
    c.id,
    c.name,
    co.id,
    co.name,
    co.color_motif,
    s.color_motif,
    public.get_complete_address_for_property_id(j.property_id),
    nullif(btrim(k.contact_no), ''),
    nullif(btrim(k.whatsapp), ''),
    nullif(btrim(k.messenger_link), ''),
    (select coalesce(jsonb_agg(jsonb_build_object('cleaner_id', g.cleaner_id, 'full_name', g.full_name)
                              order by g.full_name), '[]'::jsonb)
       from public.get_cleaners_for_cleaning_job_id(j.id) g),
    (select coalesce(jsonb_agg(jsonb_build_object('id', ct.id, 'name', ct.name, 'color', ct.color_motif)
                              order by ct.name), '[]'::jsonb)
       from public.cleaning_job_cleaning_types jct
       join public.cleaning_types ct on ct.id = jct.cleaning_type_id
      where jct.cleaning_job_id = j.id),
    (select coalesce(jsonb_agg(jsonb_build_object('rating', f.rating, 'feedback', f.feedback,
                                                  'created_at', f.created_at)
                              order by f.created_at desc, f.id), '[]'::jsonb)
       from public.get_client_feedbacks_for_cleaning_job_id(j.id) f),
    (select round(avg(f.rating), 1) from public.cleaning_feedbacks f
      where f.cleaning_job_id = j.id),
    j.cleaning_status_id,
    rj.recurring_type_id,
    rt.name,
    rt.color_motif,
    case
      when pi.id is null then 'no_invoice'
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000001' then 'draft'
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000003'
           or (pi.total > 0 and pi.paid_amount >= pi.total) then 'paid'
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000005'
           or pi.paid_amount > 0 then 'partial'
      else 'awaiting_payment'
    end as payment_status,
    case
      when pi.id is null or pi.invoice_status_id = '20000000-0000-0000-0000-000000000001' then null
      when pi.invoice_status_id = '20000000-0000-0000-0000-000000000003'
           or (pi.total > 0 and pi.paid_amount >= pi.total) then 100
      when pi.paid_amount > 0 and pi.total > 0
        then greatest(1, least(99, round(pi.paid_amount / pi.total * 100)::integer))
      else 0
    end as payment_percent,
    pi.id as payment_invoice_id,
    pi.invoice_number as payment_invoice_number,
    pi.total as payment_invoice_total,
    pi.paid_amount as payment_paid_amount,
    j.cancellation_reason,
    j.rescheduled_to_job_id,
    j.hours,
    trim_scale(coalesce(hd.latest_new_hours, j.hours::numeric)) as effective_hours,
    coalesce(hd.extension_count, 0::bigint) as extension_count,
    r.total_count
  from ranked r
  join public.cleaning_jobs j on j.id = r.id
  join public.clients c on c.id = j.client_id
  join public.companies co on co.id = c.company_id
  join public.cleaning_statuses s on s.id = j.cleaning_status_id
  left join public.contacts k on k.id = j.contact_id
  left join public.recurring_cleaning_jobs rj on rj.cleaning_job_id = j.id
  left join public.recurring_types rt on rt.id = rj.recurring_type_id
  left join lateral (
    select
      (array_agg(d.new_hours order by d.created_at desc, d.id desc))[1] as latest_new_hours,
      count(*)::bigint as extension_count
    from public.cleaning_jobs_hour_durations d
    where d.cleaning_job_id = j.id
  ) hd on true
  left join lateral (
    select
      inv.id,
      inv.invoice_number,
      inv.invoice_status_id,
      inv.total,
      inv.paid_amount
    from public.invoice_cleaning_jobs icj
    join public.invoices inv on inv.id = icj.invoice_id
    where icj.cleaning_job_id = j.id
      and inv.invoice_status_id <> '20000000-0000-0000-0000-000000000004'
    order by
      case inv.invoice_status_id
        when '20000000-0000-0000-0000-000000000003' then 1
        when '20000000-0000-0000-0000-000000000005' then 2
        when '20000000-0000-0000-0000-000000000002' then 3
        else 4
      end,
      inv.invoice_date desc,
      inv.updated_at desc
    limit 1
  ) pi on true
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;

revoke execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[], text[]) from public, anon;
grant  execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text, boolean, uuid[], text[]) to authenticated;
```

### Step 2: Update seeds and add `30_cleaning_jobs_hour_durations.sql`

1. In `supabase/seeds/13_cleaning_jobs.sql`:
   - Find:
     ```sql
     insert into public.cleaning_jobs (id, schedule, client_id, property_id, cleaning_status_id, est_hours, cleaners_needed, rate, pets, description, created_at)
     select v.id::uuid, v.schedule::timestamp at time zone 'America/Edmonton', v.client_id::uuid, v.property_id::uuid, cs.id,
            v.est_hours::integer, v.cleaners_needed::integer, v.rate::numeric, nullif(v.pets, ''), v.description,
     ```
   - Replace with:
     ```sql
     insert into public.cleaning_jobs (id, schedule, client_id, property_id, cleaning_status_id, hours, cleaners_needed, rate, pets, description, created_at)
     select v.id::uuid, v.schedule::timestamp at time zone 'America/Edmonton', v.client_id::uuid, v.property_id::uuid, cs.id,
            v.hours::integer, v.cleaners_needed::integer, v.rate::numeric, nullif(v.pets, ''), v.description,
     ```
   - Find:
     ```sql
     ) as v(id, schedule, client_id, property_id, status, est_hours, cleaners_needed, rate, pets, description)
     ```
   - Replace with:
     ```sql
     ) as v(id, schedule, client_id, property_id, status, hours, cleaners_needed, rate, pets, description)
     ```

2. In `supabase/seeds/27_cleaning_job_updates.sql`:
   - Find:
     ```sql
         select j.id, j.cleaning_status_id, j.created_at, j.schedule, j.est_hours
     ```
   - Replace with:
     ```sql
         select j.id, j.cleaning_status_id, j.created_at, j.schedule, j.hours
     ```
   - Find:
     ```sql
             v_job.id, c_in_progress, c_done, c_admin, v_job.schedule + make_interval(hours => v_job.est_hours)
     ```
   - Replace with:
     ```sql
             v_job.id, c_in_progress, c_done, c_admin, v_job.schedule + make_interval(hours => v_job.hours)
     ```

3. In `supabase/seeds/29_cancelled_cleaning_jobs.sql`:
   - Find:
     ```sql
       insert into public.cleaning_jobs (
         id, schedule, client_id, property_id, contact_id, cleaning_status_id,
         est_hours, cleaners_needed, rate, pets, description, created_at
       )
     ```
   - Replace with:
     ```sql
       insert into public.cleaning_jobs (
         id, schedule, client_id, property_id, contact_id, cleaning_status_id,
         hours, cleaners_needed, rate, pets, description, created_at
       )
     ```

4. Create `supabase/seeds/30_cleaning_jobs_hour_durations.sql` with the following full contents:

```sql
-- Local development seed: sample hour extension on an In Progress job.
-- NEVER run against a hosted project.
-- Needs 01_users.sql and 13_cleaning_jobs.sql. Safe to run more than once.

insert into public.cleaning_jobs_hour_durations (
  id, cleaning_job_id, new_hours, reason, changed_by, created_at
)
values (
  'e5000000-0000-0000-0000-000000000001',
  'e3000000-0000-0000-0000-000000000071',
  5.50,
  'Heavy buildup (kitchen / bathrooms / appliances)',
  '11111111-1111-1111-1111-111111111111',
  '2026-12-26 15:30'::timestamp at time zone 'America/Edmonton'
)
on conflict (id) do nothing;
```

5. In `supabase/config.jsonc`:
   - Find:
     ```jsonc
             "./seeds/28_invoices_updates.sql",
             "./seeds/29_cancelled_cleaning_jobs.sql"
           ]
     ```
   - Replace with:
     ```jsonc
             "./seeds/28_invoices_updates.sql",
             "./seeds/29_cancelled_cleaning_jobs.sql",
             "./seeds/30_cleaning_jobs_hour_durations.sql"
           ]
     ```

### Step 3: Update existing pgTAP tests for `est_hours` -> `hours`

1. In `supabase/tests/database/update_cleaning_job.test.sql`:
   - Find:
     ```sql
       '22023', 'Estimated hours must be a whole number from 1 to 24', 'hours above 24 are refused'
     ```
   - Replace with:
     ```sql
       '22023', 'Hours must be a whole number from 1 to 24', 'hours above 24 are refused'
     ```
2. Across all 27 files under `supabase/tests/database/` containing `est_hours`, replace identifier/key `est_hours` with `hours`:

```bash
node -e '
const fs = require("fs");
const path = require("path");
const dir = "supabase/tests/database";
for (const file of fs.readdirSync(dir)) {
  if (!file.endsWith(".test.sql")) continue;
  const full = path.join(dir, file);
  const src = fs.readFileSync(full, "utf8");
  if (src.includes("est_hours")) {
    fs.writeFileSync(full, src.replaceAll("est_hours", "hours"));
  }
}
'
rg -n "est_hours" supabase/tests/database/ || echo "CLEAN"
```

**Expect:** Prints `CLEAN` (zero matches in `supabase/tests/database/`).

### Step 4: Add pgTAP test `supabase/tests/database/cleaning_job_hour_extensions.test.sql`

Create `supabase/tests/database/cleaning_job_hour_extensions.test.sql` with the following full contents:

```sql
-- pgTAP: cleaning_jobs.hours lock rules, cleaning_jobs_hour_durations, extend_cleaning_job_hours,
-- get_cleaning_jobs hours columns/sort, and capacity/dashboard utilization with extended hours.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('dddddddd-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sam@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000003' where id = 'dddddddd-0000-0000-0000-00000000000d';

-- Isolated future week 2098-05-04 (Mon) .. 2098-05-10 (Sun).
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000088', 'Hours Ext Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000088', 'c0000000-0000-0000-0000-000000000088', 'Hours Ext Client');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000088', 'd1000000-0000-0000-0000-000000000088', 'Kim', 'Ext', '780-555-0188');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000088', 'Ext Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000088', 'd1000000-0000-0000-0000-000000000088', 'c5000000-0000-0000-0000-000000000088', '88 Ext Rd', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaning_types (id, name) values ('c7000000-0000-0000-0000-000000000088', 'Ext Clean Type');
insert into public.cleaners (id, first_name, last_name) values ('e1000000-0000-0000-0000-000000000088', 'Mia', 'Ext');
insert into public.cleaners_hours (cleaner_id, hours, effective_period) values
  ('e1000000-0000-0000-0000-000000000088', 20, daterange('2098-05-01', null, '[)'));

insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, cleaning_status_id, hours, cleaners_needed, rate) values
  ('f0000000-0000-0000-0000-000000000081', '2098-05-06 15:00:00+00', 'd1000000-0000-0000-0000-000000000088', 'c6000000-0000-0000-0000-000000000088', 'd2000000-0000-0000-0000-000000000088', '10000000-0000-0000-0000-000000000001', 4, 1, 140),
  ('f0000000-0000-0000-0000-000000000082', '2098-05-07 15:00:00+00', 'd1000000-0000-0000-0000-000000000088', 'c6000000-0000-0000-0000-000000000088', 'd2000000-0000-0000-0000-000000000088', '10000000-0000-0000-0000-000000000002', 4, 1, 140),
  ('f0000000-0000-0000-0000-000000000083', '2098-05-08 15:00:00+00', 'd1000000-0000-0000-0000-000000000088', 'c6000000-0000-0000-0000-000000000088', 'd2000000-0000-0000-0000-000000000088', '10000000-0000-0000-0000-000000000003', 4, 1, 140),
  ('f0000000-0000-0000-0000-000000000084', '2098-05-09 15:00:00+00', 'd1000000-0000-0000-0000-000000000088', 'c6000000-0000-0000-0000-000000000088', 'd2000000-0000-0000-0000-000000000088', '10000000-0000-0000-0000-000000000004', 4, 1, 140);

insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id) values
  ('f0000000-0000-0000-0000-000000000083', 'e1000000-0000-0000-0000-000000000088');
insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id) values
  ('f0000000-0000-0000-0000-000000000081', 'c7000000-0000-0000-0000-000000000088'),
  ('f0000000-0000-0000-0000-000000000082', 'c7000000-0000-0000-0000-000000000088'),
  ('f0000000-0000-0000-0000-000000000083', 'c7000000-0000-0000-0000-000000000088'),
  ('f0000000-0000-0000-0000-000000000084', 'c7000000-0000-0000-0000-000000000088');

-- 1-2: RLS enabled; anon denied.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.cleaning_jobs_hour_durations'::regclass),
  'cleaning_jobs_hour_durations has RLS enabled'
);
set local role anon;
select throws_ok(
  $$select count(*) from public.cleaning_jobs_hour_durations$$,
  '42501', null, 'anon is denied select on cleaning_jobs_hour_durations'
);
reset role;

-- 3-4: Alice (User) cannot call extend_cleaning_job_hours or insert directly.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 1, 'Extra work')$$,
  '42501', null, 'User cannot extend cleaning job hours'
);
select throws_ok(
  $$insert into public.cleaning_jobs_hour_durations (cleaning_job_id, new_hours, reason)
    values ('f0000000-0000-0000-0000-000000000083', 5, 'Bypass')$$,
  '42501', null, 'User cannot insert into cleaning_jobs_hour_durations'
);
reset role;

-- 5-10: Carol (Admin) can edit hours on Booked/Confirmed, cannot edit hours on In Progress/Done.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

select lives_ok(
  $$update public.cleaning_jobs set hours = 5 where id = 'f0000000-0000-0000-0000-000000000081'$$,
  'Booked job hours can be modified'
);
select lives_ok(
  $$update public.cleaning_jobs set hours = 6 where id = 'f0000000-0000-0000-0000-000000000082'$$,
  'Confirmed job hours can be modified'
);
select throws_ok(
  $$update public.cleaning_jobs set hours = 6 where id = 'f0000000-0000-0000-0000-000000000083'$$,
  '23001', null, 'direct update of hours on In Progress job is refused by trigger'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000083', jsonb_build_object(
      'schedule', '2098-05-08T15:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000003',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000088'),
      'hours', 6, 'rate', 140,
      'contact_id', 'd2000000-0000-0000-0000-000000000088',
      'property_id', 'c6000000-0000-0000-0000-000000000088'))$$,
  '22023', 'Hours can only be modified while the cleaning job is Booked or Confirmed',
  'update_cleaning_job refuses changing hours on In Progress job'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000084', jsonb_build_object(
      'schedule', '2098-05-09T15:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000004',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000088'),
      'hours', 6, 'rate', 140,
      'contact_id', 'd2000000-0000-0000-0000-000000000088',
      'property_id', 'c6000000-0000-0000-0000-000000000088'))$$,
  '22023', 'Hours can only be modified while the cleaning job is Booked or Confirmed',
  'update_cleaning_job refuses changing hours on Done job'
);
select lives_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000083', jsonb_build_object(
      'schedule', '2098-05-08T15:00:00Z',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000003',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000088'),
      'hours', 4, 'rate', 140, 'notes', 'Updated note',
      'contact_id', 'd2000000-0000-0000-0000-000000000088',
      'property_id', 'c6000000-0000-0000-0000-000000000088'))$$,
  'update_cleaning_job allows saving other fields on In Progress job when hours stay unchanged'
);

-- 11-16: extend_cleaning_job_hours validations and append-only protections.
select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000081', 1, 'Early')$$,
  '22023', 'Hours can only be extended while the cleaning job is In Progress',
  'Booked job cannot be extended'
);
select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000084', 1, 'Late')$$,
  '22023', 'Hours can only be extended while the cleaning job is In Progress',
  'Done job cannot be extended'
);
select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 0, 'Zero')$$,
  '22023', null, 'zero extension hours refused'
);
select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 1, '   ')$$,
  '22023', 'A reason is required', 'blank reason refused'
);
select throws_ok(
  $$insert into public.cleaning_jobs_hour_durations (cleaning_job_id, new_hours, reason)
    values ('f0000000-0000-0000-0000-000000000083', 4, 'Not greater')$$,
  '23514', null, 'direct insert must increase current assigned hours'
);

-- 16-20: sequential extensions on In Progress job (4 -> 5.5 -> 7), CAS mismatch, and append-only check.
select lives_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 1.5, 'Heavy buildup', 4)$$,
  'first extension 4 -> 5.5 succeeds'
);
select throws_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 1, 'Stale CAS', 4)$$,
  '40001', null, 'stale expected hours raises 40001'
);
select lives_ok(
  $$select public.extend_cleaning_job_hours('f0000000-0000-0000-0000-000000000083', 1.5, 'Extra room', 5.5)$$,
  'second extension 5.5 -> 7 succeeds'
);
select is(
  (select count(*)::bigint from public.cleaning_jobs_hour_durations
    where cleaning_job_id = 'f0000000-0000-0000-0000-000000000083'
      and changed_by = 'cccccccc-0000-0000-0000-00000000000c'),
  2::bigint,
  'both extension rows record Carol as changed_by'
);
select throws_ok(
  $$delete from public.cleaning_jobs_hour_durations where cleaning_job_id = 'f0000000-0000-0000-0000-000000000083'$$,
  '42501', null, 'Admin cannot delete cleaning_jobs_hour_durations'
);

-- 21-24: get_cleaning_jobs, get_cleaners_hours, and dashboard utilization reflect extended hours; User can read durations.
select results_eq(
  $$select hours, effective_hours, extension_count
      from public.get_cleaning_jobs(p_client_ids => array['d1000000-0000-0000-0000-000000000088']::uuid[], p_sort_by => 'hours', p_sort_dir => 'desc')
     where id = 'f0000000-0000-0000-0000-000000000083'$$,
  $$values (4, 7::numeric, 2::bigint)$$,
  'get_cleaning_jobs returns original hours (4), effective_hours (7), and extension_count (2)'
);
select is(
  (select (hours_by_status->>'In Progress')::numeric
     from public.get_cleaners_hours('2098-05-04', '2098-05-10', 'UTC')
    where cleaner_id = 'e1000000-0000-0000-0000-000000000088'),
  7::numeric,
  'get_cleaners_hours uses latest extended hours (7)'
);
select is(
  (select booked_hours
     from public.get_dashboard_cleaner_utilization('2098-05-04', '2098-05-10', 'UTC')
    where cleaner_id = 'e1000000-0000-0000-0000-000000000088'),
  7::numeric,
  'get_dashboard_cleaner_utilization uses latest extended hours (7)'
);

-- Alice (User) can read extension history.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select is(
  (select count(*)::bigint from public.cleaning_jobs_hour_durations
    where cleaning_job_id = 'f0000000-0000-0000-0000-000000000083'),
  2::bigint,
  'User can read cleaning_jobs_hour_durations'
);

reset role;
select * from finish();
rollback;
```

### Step 5: Reset DB, regenerate types, and run pgTAP suite (Phase 1 Gate)

```bash
pnpm db:reset && pnpm test:db
```

**Expect:**
- `pnpm db:reset` exits 0 and regenerates `src/types/database.types.ts` (containing `cleaning_jobs_hour_durations`, `extend_cleaning_job_hours`, `hours` on `cleaning_jobs`, and `effective_hours` / `extension_count` on `get_cleaning_jobs`).
- `pnpm test:db` exits 0 with `Result: PASS` across all pgTAP test files (including `rbac.test.sql` and `cleaning_job_hour_extensions.test.sql`).

---

## Phase 2: Frontend `est_hours` -> `hours`, Edit lock, List `Hours` column, Extend modal, and Show history

### Step 6: Update `src/types/db.ts` and add pure helpers + API/hooks

1. In `src/types/db.ts`:
   - Find:
     ```ts
     export type CleaningJob = Tables<'cleaning_jobs'>
     ```
   - Replace with:
     ```ts
     export type CleaningJob = Tables<'cleaning_jobs'>
     export type CleaningJobHourDuration = Tables<'cleaning_jobs_hour_durations'>
     ```

2. Create `src/features/cleaning-jobs/utils/hoursFormat.ts`:

```ts
export const CUSTOM_REASON_VALUE = '__custom__'

export const EXTENSION_HOUR_SUGGESTIONS: readonly number[] = [0.5, 1, 1.5, 2, 3, 4]

export const EXTENSION_REASON_OPTIONS: readonly { value: string; label: string }[] = [
  {
    value: 'Property larger / dirtier than estimated',
    label: 'Property larger / dirtier than estimated',
  },
  {
    value: 'Client requested additional areas or tasks',
    label: 'Client requested additional areas or tasks',
  },
  {
    value: 'Heavy buildup (kitchen / bathrooms / appliances)',
    label: 'Heavy buildup (kitchen / bathrooms / appliances)',
  },
  {
    value: 'Pet hair / odor extra treatment',
    label: 'Pet hair / odor extra treatment',
  },
  {
    value: 'Post-renovation / construction dust',
    label: 'Post-renovation / construction dust',
  },
  {
    value: 'Access or parking delay',
    label: 'Access or parking delay',
  },
  {
    value: CUSTOM_REASON_VALUE,
    label: 'Custom',
  },
]

/** Formats numeric hours without trailing zeroes, e.g. `1 hr`, `4 hrs`, `5.5 hrs`. */
export function formatHours(value: number): string {
  const normalized = Number.isInteger(value) ? value : Number(value.toFixed(2))
  return `${String(normalized)} ${normalized === 1 ? 'hr' : 'hrs'}`
}

/** Formats a quick-pick increment button label, e.g. `+0.5 hr`, `+1 hr`, `+2 hrs`. */
export function formatExtendDelta(delta: number): string {
  return `+${formatHours(delta)}`
}
```

3. Create `src/features/cleaning-jobs/utils/hoursFormat.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  CUSTOM_REASON_VALUE,
  EXTENSION_HOUR_SUGGESTIONS,
  EXTENSION_REASON_OPTIONS,
  formatExtendDelta,
  formatHours,
} from '@/features/cleaning-jobs/utils/hoursFormat'

describe('formatHours', () => {
  it('uses singular hr for 1 and plural hrs for other values', () => {
    expect(formatHours(1)).toBe('1 hr')
    expect(formatHours(0.5)).toBe('0.5 hrs')
    expect(formatHours(4)).toBe('4 hrs')
    expect(formatHours(5.5)).toBe('5.5 hrs')
    expect(formatHours(5.25)).toBe('5.25 hrs')
    expect(formatHours(5.0)).toBe('5 hrs')
  })

  it('formats extend deltas with a leading plus sign', () => {
    expect(formatExtendDelta(0.5)).toBe('+0.5 hrs')
    expect(formatExtendDelta(1)).toBe('+1 hr')
    expect(formatExtendDelta(2)).toBe('+2 hrs')
  })

  it('includes suggested hours and preset reasons ending with Custom', () => {
    expect(EXTENSION_HOUR_SUGGESTIONS.length).toBeGreaterThanOrEqual(4)
    expect(EXTENSION_REASON_OPTIONS.at(-1)?.value).toBe(CUSTOM_REASON_VALUE)
  })
})
```

4. In `src/features/cleaning-jobs/utils/cleaningJobKeys.ts`:
   - Find:
     ```ts
       feedbacks: (cleaningJobId: string | undefined) =>
         [...cleaningJobKeys.all, 'feedbacks', cleaningJobId] as const,
     }
     ```
   - Replace with:
     ```ts
       feedbacks: (cleaningJobId: string | undefined) =>
         [...cleaningJobKeys.all, 'feedbacks', cleaningJobId] as const,
       hourDurations: (cleaningJobId: string | undefined) =>
         [...cleaningJobKeys.all, 'hour-durations', cleaningJobId] as const,
     }
     ```

5. In `src/features/cleaning-jobs/utils/cleaningJobStatusRules.ts`:
   - Find:
     ```ts
     export function canTransitionToCancelled(
       currentStatusId: string | null | undefined,
       currentStatusName?: string | null,
     ): boolean {
       if (
         currentStatusId === BOOKED_CLEANING_STATUS_ID ||
         currentStatusId === CONFIRMED_CLEANING_STATUS_ID ||
         currentStatusId === IN_PROGRESS_CLEANING_STATUS_ID
       ) {
         return true
       }
       return (
         currentStatusName === 'Booked' ||
         currentStatusName === 'Confirmed' ||
         currentStatusName === 'In Progress'
       )
     }
     ```
   - Replace with:
     ```ts
     export function canTransitionToCancelled(
       currentStatusId: string | null | undefined,
       currentStatusName?: string | null,
     ): boolean {
       if (
         currentStatusId === BOOKED_CLEANING_STATUS_ID ||
         currentStatusId === CONFIRMED_CLEANING_STATUS_ID ||
         currentStatusId === IN_PROGRESS_CLEANING_STATUS_ID
       ) {
         return true
       }
       return (
         currentStatusName === 'Booked' ||
         currentStatusName === 'Confirmed' ||
         currentStatusName === 'In Progress'
       )
     }

     /** True when `cleaning_jobs.hours` may still be edited directly (Booked or Confirmed only). */
     export function isHoursEditableStatus(
       statusId: string | null | undefined,
       statusName?: string | null,
     ): boolean {
       if (statusId === BOOKED_CLEANING_STATUS_ID || statusId === CONFIRMED_CLEANING_STATUS_ID) {
         return true
       }
       return statusName === 'Booked' || statusName === 'Confirmed'
     }

     /** True when a job is currently In Progress and eligible for hour extensions. */
     export function isJobInProgress(job: JobStatusLike | null | undefined): boolean {
       if (!job) return false
       return (
         job.cleaning_status_id === IN_PROGRESS_CLEANING_STATUS_ID ||
         job.status_id === IN_PROGRESS_CLEANING_STATUS_ID ||
         job.status_name === 'In Progress'
       )
     }
     ```

6. In `src/features/cleaning-jobs/utils/cleaningJobStatusRules.test.ts`:
   - Find:
     ```ts
     import {
       canTransitionToCancelled,
       isJobCancelled,
     } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
     ```
   - Replace with:
     ```ts
     import {
       canTransitionToCancelled,
       isHoursEditableStatus,
       isJobCancelled,
       isJobInProgress,
     } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
     ```
   - Find:
     ```ts
         expect(canTransitionToCancelled(null, null)).toBe(false)
       })
     })
     ```
   - Replace with:
     ```ts
         expect(canTransitionToCancelled(null, null)).toBe(false)
       })
     })

     describe('isHoursEditableStatus', () => {
       it('allows Booked and Confirmed only', () => {
         expect(isHoursEditableStatus(BOOKED_CLEANING_STATUS_ID)).toBe(true)
         expect(isHoursEditableStatus(CONFIRMED_CLEANING_STATUS_ID)).toBe(true)
         expect(isHoursEditableStatus(undefined, 'Booked')).toBe(true)
         expect(isHoursEditableStatus(undefined, 'Confirmed')).toBe(true)
         expect(isHoursEditableStatus(IN_PROGRESS_CLEANING_STATUS_ID, 'In Progress')).toBe(false)
         expect(isHoursEditableStatus(DONE_CLEANING_STATUS_ID, 'Done')).toBe(false)
         expect(isHoursEditableStatus(CANCELLED_CLEANING_STATUS_ID, 'Cancelled')).toBe(false)
         expect(isHoursEditableStatus(null, null)).toBe(false)
       })
     })

     describe('isJobInProgress', () => {
       it('detects In Progress only', () => {
         expect(isJobInProgress({ cleaning_status_id: IN_PROGRESS_CLEANING_STATUS_ID })).toBe(true)
         expect(isJobInProgress({ status_id: IN_PROGRESS_CLEANING_STATUS_ID })).toBe(true)
         expect(isJobInProgress({ status_name: 'In Progress' })).toBe(true)
         expect(isJobInProgress({ status_name: 'Booked' })).toBe(false)
         expect(isJobInProgress({ status_name: 'Done' })).toBe(false)
         expect(isJobInProgress(null)).toBe(false)
       })
     })
     ```

7. In `src/features/cleaning-jobs/utils/cleaningJobQuery.ts`:
   - Find:
     ```ts
       | 'rating'
       | 'rate'
     ```
   - Replace with:
     ```ts
       | 'rating'
       | 'hours'
       | 'rate'
     ```

8. In `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.ts`:
   - Find:
     ```ts
       'rating',
       'rate',
     ]
     ```
   - Replace with:
     ```ts
       'rating',
       'hours',
       'rate',
     ]
     ```

9. In `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.test.ts`:
   - Find:
     ```ts
         const paymentStatus = parse('sort=payment_status&dir=asc')
         expect(paymentStatus.sortBy).toBe('payment_status')
         expect(paymentStatus.sortDir).toBe('asc')
         expect(serializeQuery(paymentStatus).toString()).toBe('sort=payment_status&dir=asc')
       })
     ```
   - Replace with:
     ```ts
         const paymentStatus = parse('sort=payment_status&dir=asc')
         expect(paymentStatus.sortBy).toBe('payment_status')
         expect(paymentStatus.sortDir).toBe('asc')
         expect(serializeQuery(paymentStatus).toString()).toBe('sort=payment_status&dir=asc')

         const hours = parse('sort=hours&dir=asc')
         expect(hours.sortBy).toBe('hours')
         expect(hours.sortDir).toBe('asc')
         expect(serializeQuery(hours).toString()).toBe('sort=hours&dir=asc')
       })
     ```

10. In `src/features/cleaning-jobs/utils/columnOrder.ts`:
    - Find:
      ```ts
        'rating',
        'rate',
        'payment_status',
      ```
    - Replace with:
      ```ts
        'rating',
        'hours',
        'rate',
        'payment_status',
      ```

11. In `src/features/cleaning-jobs/utils/columnOrder.test.ts`:
    - Find:
      ```ts
          expect(DEFAULT_COLUMN_ORDER).toContain('recurring_type')
          expect(DEFAULT_COLUMN_ORDER).toContain('payment_status')
      ```
    - Replace with:
      ```ts
          expect(DEFAULT_COLUMN_ORDER).toContain('recurring_type')
          expect(DEFAULT_COLUMN_ORDER).toContain('hours')
          expect(DEFAULT_COLUMN_ORDER).toContain('payment_status')
      ```

12. Create `src/features/cleaning-jobs/api/fetchCleaningJobHourDurations.ts`:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { CleaningJobHourDuration } from '@/types/db'

/**
 * Fetches chronological hour extension records for one cleaning job (`created_at asc, id asc`).
 */
export async function fetchCleaningJobHourDurations(
  client: AppSupabaseClient,
  cleaningJobId: string,
): Promise<CleaningJobHourDuration[]> {
  const { data, error } = await client
    .from('cleaning_jobs_hour_durations')
    .select('id, cleaning_job_id, new_hours, reason, changed_by, created_at')
    .eq('cleaning_job_id', cleaningJobId)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw new Error(error.message)
  return data
}
```

13. Create `src/features/cleaning-jobs/api/fetchCleaningJobHourDurations.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchCleaningJobHourDurations } from '@/features/cleaning-jobs/api/fetchCleaningJobHourDurations'
import type { AppSupabaseClient } from '@/shared/supabase'

function clientReturning(result: { data: unknown; error: unknown }) {
  const orderId = vi.fn(() => Promise.resolve(result))
  const orderCreated = vi.fn(() => ({ order: orderId }))
  const eq = vi.fn(() => ({ order: orderCreated }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return { client: { from } as unknown as AppSupabaseClient, from, select, eq, orderCreated, orderId }
}

describe('fetchCleaningJobHourDurations', () => {
  it('queries cleaning_jobs_hour_durations ordered chronologically', async () => {
    const rows = [
      {
        id: 'd1',
        cleaning_job_id: 'j1',
        new_hours: 5.5,
        reason: 'Heavy buildup',
        changed_by: 'u1',
        created_at: '2026-12-26T15:00:00Z',
      },
    ]
    const { client, from, select, eq, orderCreated, orderId } = clientReturning({
      data: rows,
      error: null,
    })

    await expect(fetchCleaningJobHourDurations(client, 'j1')).resolves.toEqual(rows)
    expect(from).toHaveBeenCalledWith('cleaning_jobs_hour_durations')
    expect(select).toHaveBeenCalledWith(
      'id, cleaning_job_id, new_hours, reason, changed_by, created_at',
    )
    expect(eq).toHaveBeenCalledWith('cleaning_job_id', 'j1')
    expect(orderCreated).toHaveBeenCalledWith('created_at', { ascending: true })
    expect(orderId).toHaveBeenCalledWith('id', { ascending: true })
  })

  it('throws the database error message on failure', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'denied' } })
    await expect(fetchCleaningJobHourDurations(client, 'j1')).rejects.toThrow('denied')
  })
})
```

14. Create `src/features/cleaning-jobs/api/extendCleaningJobHours.ts`:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

export interface ExtendCleaningJobHoursInput {
  jobId: string
  extendBy: number
  reason: string
  expectedHours?: number
}

/**
 * Calls `extend_cleaning_job_hours` to append a new row in `cleaning_jobs_hour_durations`
 * while the job is In Progress. Returns the created duration record id.
 */
export async function extendCleaningJobHours(
  client: AppSupabaseClient,
  { jobId, extendBy, reason, expectedHours }: ExtendCleaningJobHoursInput,
): Promise<string> {
  const { data, error } = await client.rpc('extend_cleaning_job_hours', {
    p_job_id: jobId,
    p_extend_by: extendBy,
    p_reason: reason,
    ...(expectedHours !== undefined ? { p_expected_hours: expectedHours } : {}),
  })
  if (error) throw new Error(error.message)
  return data
}
```

15. Create `src/features/cleaning-jobs/api/extendCleaningJobHours.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { extendCleaningJobHours } from '@/features/cleaning-jobs/api/extendCleaningJobHours'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('extendCleaningJobHours', () => {
  it('calls extend_cleaning_job_hours with expectedHours and returns the new id', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'ext-1', error: null })
    const id = await extendCleaningJobHours({ rpc } as unknown as AppSupabaseClient, {
      jobId: 'j1',
      extendBy: 1.5,
      reason: 'Heavy buildup',
      expectedHours: 4,
    })

    expect(id).toBe('ext-1')
    expect(rpc).toHaveBeenCalledWith('extend_cleaning_job_hours', {
      p_job_id: 'j1',
      p_extend_by: 1.5,
      p_reason: 'Heavy buildup',
      p_expected_hours: 4,
    })
  })

  it('throws the database error message when refused', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'Hours can only be extended while the cleaning job is In Progress' },
    })

    await expect(
      extendCleaningJobHours({ rpc } as unknown as AppSupabaseClient, {
        jobId: 'j1',
        extendBy: 1,
        reason: 'Extra room',
      }),
    ).rejects.toThrow('Hours can only be extended while the cleaning job is In Progress')
  })
})
```

16. Create `src/features/cleaning-jobs/hooks/useCleaningJobHourDurations.ts`:

```ts
import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchCleaningJobHourDurations } from '@/features/cleaning-jobs/api/fetchCleaningJobHourDurations'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/**
 * Loads `cleaning_jobs_hour_durations` for one cleaning job under `cleaningJobKeys.hourDurations`.
 */
export function useCleaningJobHourDurations(cleaningJobId: string | undefined, enabled = true) {
  const active = Boolean(enabled && cleaningJobId)
  return useQuery({
    queryKey: cleaningJobKeys.hourDurations(cleaningJobId),
    queryFn:
      active && cleaningJobId
        ? () => fetchCleaningJobHourDurations(supabase, cleaningJobId)
        : skipToken,
    staleTime: STALE_TIME_MS,
  })
}
```

17. Create `src/features/cleaning-jobs/hooks/useCleaningJobHourDurations.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchCleaningJobHourDurations } from '@/features/cleaning-jobs/api/fetchCleaningJobHourDurations'
import { useCleaningJobHourDurations } from '@/features/cleaning-jobs/hooks/useCleaningJobHourDurations'

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/cleaning-jobs/api/fetchCleaningJobHourDurations', () => ({
  fetchCleaningJobHourDurations: vi.fn(),
}))

function wrapperFor(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

beforeEach(() => {
  vi.mocked(fetchCleaningJobHourDurations).mockReset()
})

describe('useCleaningJobHourDurations', () => {
  it('loads hour extension history when enabled with a job id', async () => {
    const rows = [
      {
        id: 'd1',
        cleaning_job_id: 'j1',
        new_hours: 5.5,
        reason: 'Heavy buildup',
        changed_by: null,
        created_at: '2026-12-26T15:00:00Z',
      },
    ]
    vi.mocked(fetchCleaningJobHourDurations).mockResolvedValue(rows)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    const { result } = renderHook(() => useCleaningJobHourDurations('j1', true), {
      wrapper: wrapperFor(queryClient),
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(result.current.data).toEqual(rows)
    expect(fetchCleaningJobHourDurations).toHaveBeenCalledWith({}, 'j1')
  })

  it('does not fetch when job id is missing or disabled', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    renderHook(() => useCleaningJobHourDurations(undefined, true), {
      wrapper: wrapperFor(queryClient),
    })
    renderHook(() => useCleaningJobHourDurations('j1', false), {
      wrapper: wrapperFor(queryClient),
    })
    expect(fetchCleaningJobHourDurations).not.toHaveBeenCalled()
  })
})
```

18. Create `src/features/cleaning-jobs/hooks/useExtendCleaningJobHours.ts`:

```ts
import { useInvalidate } from '@refinedev/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  extendCleaningJobHours,
  type ExtendCleaningJobHoursInput,
} from '@/features/cleaning-jobs/api/extendCleaningJobHours'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/**
 * Extends an In Progress cleaning job's hours and invalidates cleaning job queries and Refine details.
 */
export function useExtendCleaningJobHours() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (input: ExtendCleaningJobHoursInput) => extendCleaningJobHours(supabase, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
    },
  })
}
```

19. Create `src/features/cleaning-jobs/hooks/useExtendCleaningJobHours.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { extendCleaningJobHours } from '@/features/cleaning-jobs/api/extendCleaningJobHours'
import { useExtendCleaningJobHours } from '@/features/cleaning-jobs/hooks/useExtendCleaningJobHours'

const invalidate = vi.fn().mockResolvedValue(undefined)

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@refinedev/core', () => ({ useInvalidate: () => invalidate }))
vi.mock('@/features/cleaning-jobs/api/extendCleaningJobHours', () => ({
  extendCleaningJobHours: vi.fn(),
}))

beforeEach(() => {
  invalidate.mockClear()
  vi.mocked(extendCleaningJobHours).mockReset()
})

describe('useExtendCleaningJobHours', () => {
  it('calls extendCleaningJobHours and invalidates cleaning job caches on success', async () => {
    vi.mocked(extendCleaningJobHours).mockResolvedValue('ext-1')
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )

    const { result } = renderHook(() => useExtendCleaningJobHours(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({
        jobId: 'j1',
        extendBy: 2,
        reason: 'Heavy buildup',
        expectedHours: 4,
      })
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(extendCleaningJobHours).toHaveBeenCalledWith(
      {},
      { jobId: 'j1', extendBy: 2, reason: 'Heavy buildup', expectedHours: 4 },
    )
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
    expect(invalidate).toHaveBeenCalledWith({
      resource: 'cleaning_jobs',
      invalidates: ['list', 'detail'],
    })
  })
})
```

### Step 7: Rename `est_hours` -> `hours` in existing form/payload/client utils and their tests

1. In `src/features/cleaning-jobs/utils/createJobForm.ts`:
   - Find:
     ```ts
       est_hours?: number
     ```
   - Replace with:
     ```ts
       hours?: number
     ```

2. In `src/features/cleaning-jobs/utils/createJobPayload.ts`:
   - Find:
     ```ts
       est_hours: number
     ```
   - Replace with:
     ```ts
       hours: number
     ```
   - Find:
     ```ts
         est_hours: need(values.est_hours, 'estimated hours'),
     ```
   - Replace with:
     ```ts
         hours: need(values.hours, 'hours'),
     ```

3. In `src/features/cleaning-jobs/utils/editJobForm.ts`:
   - Find:
     ```ts
       est_hours?: number
     ```
   - Replace with:
     ```ts
       hours?: number
     ```
   - Find:
     ```ts
         est_hours: job.est_hours,
     ```
   - Replace with:
     ```ts
         hours: job.hours,
     ```

4. In `src/features/cleaning-jobs/utils/editJobPayload.ts`:
   - Find:
     ```ts
       est_hours: number
     ```
   - Replace with:
     ```ts
       hours: number
     ```
   - Find:
     ```ts
         est_hours: need(values.est_hours, 'estimated hours'),
     ```
   - Replace with:
     ```ts
         hours: need(values.hours, 'hours'),
     ```

5. In `src/features/clients/api/fetchClientJobs.ts`:
   - Find:
     ```ts
     const CLIENT_JOBS_SELECT =
       'id, schedule, rate, est_hours, description, property_id, ' +
     ```
   - Replace with:
     ```ts
     const CLIENT_JOBS_SELECT =
       'id, schedule, rate, hours, description, property_id, ' +
     ```
   - Find:
     ```ts
       est_hours: number
     ```
   - Replace with:
     ```ts
       hours: number
     ```

6. Update the corresponding test files (`est_hours` -> `hours`):
   - `src/features/cleaning-jobs/api/createCleaningJob.test.ts` (line 11: `est_hours: 3` -> `hours: 3`)
   - `src/features/cleaning-jobs/api/updateCleaningJob.test.ts` (line 11: `est_hours: 4` -> `hours: 4`)
   - `src/features/cleaning-jobs/hooks/useCreateCleaningJob.test.tsx` (line 18: `est_hours: 3` -> `hours: 3`)
   - `src/features/cleaning-jobs/utils/createJobPayload.test.ts` (lines 45, 67: `est_hours: 3` -> `hours: 3`)
   - `src/features/cleaning-jobs/utils/editJobForm.test.ts` (lines 15, 41: `est_hours: 4` -> `hours: 4`)
   - `src/features/cleaning-jobs/utils/editJobPayload.test.ts` (lines 11, 32: `est_hours: 4` -> `hours: 4`)
   - `src/features/clients/api/fetchClientJobs.test.ts` (line 20: `'id, schedule, rate, est_hours, description, property_id, '` -> `'id, schedule, rate, hours, description, property_id, '`)
   - `src/features/clients/pages/ClientShow.test.tsx` (line 128: `est_hours: 3` -> `hours: 3`)

### Step 8: Add `HourExtensionHistory`, `ExtendHoursModal`, and update `JobDetailFields`

1. Create `src/features/cleaning-jobs/components/HourExtensionHistory.tsx`:

```tsx
import { Flex, Spin, Tag, Typography } from 'antd'
import { formatHours } from '@/features/cleaning-jobs/utils/hoursFormat'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import type { CleaningJobHourDuration } from '@/types/db'

interface Props {
  originalHours: number | undefined
  extensions: readonly CleaningJobHourDuration[]
  timeZone: string
  loading?: boolean
  emptyText?: string
}

interface ExtensionTimelineItem {
  id: string
  previousHours: number
  newHours: number
  delta: number
  reason: string
  createdAt: string
}

function buildTimelineItems(
  originalHours: number,
  extensions: readonly CleaningJobHourDuration[],
): ExtensionTimelineItem[] {
  return extensions
    .map((entry, index) => {
      const previousHours = index === 0 ? originalHours : (extensions[index - 1]?.new_hours ?? originalHours)
      const delta = Number((entry.new_hours - previousHours).toFixed(2))
      return {
        id: entry.id,
        previousHours,
        newHours: entry.new_hours,
        delta,
        reason: entry.reason,
        createdAt: entry.created_at,
      }
    })
    .reverse()
}

/**
 * Displays the chronological extension history (rendered newest-first) for a cleaning job,
 * shared by ExtendHoursModal and CleaningJobShow.
 */
export function HourExtensionHistory({
  originalHours,
  extensions,
  timeZone,
  loading = false,
  emptyText = 'No hour extensions',
}: Props) {
  if (loading) {
    return <Spin size="small" />
  }

  if (extensions.length === 0 || originalHours === undefined) {
    return <Typography.Text type="secondary">{emptyText}</Typography.Text>
  }

  const items = buildTimelineItems(originalHours, extensions)

  return (
    <Flex vertical gap={8}>
      {items.map((item) => (
        <div
          key={item.id}
          style={{
            padding: '8px 10px',
            borderRadius: 6,
            border: '1px solid var(--ant-color-border-secondary, #f0f0f0)',
          }}
        >
          <Flex justify="space-between" align="center" wrap gap={6}>
            <Flex align="center" gap={6} wrap>
              <Typography.Text strong>
                {`${formatHours(item.previousHours)} → ${formatHours(item.newHours)}`}
              </Typography.Text>
              <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                {`+${formatHours(item.delta)}`}
              </Tag>
            </Flex>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {formatSchedule(item.createdAt, timeZone)}
            </Typography.Text>
          </Flex>
          <Typography.Paragraph style={{ marginTop: 4, marginBottom: 0 }}>
            {item.reason}
          </Typography.Paragraph>
        </div>
      ))}
    </Flex>
  )
}
```

2. Create `src/features/cleaning-jobs/components/HourExtensionHistory.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HourExtensionHistory } from '@/features/cleaning-jobs/components/HourExtensionHistory'

describe('HourExtensionHistory', () => {
  it('shows emptyText when there are no extensions', () => {
    render(<HourExtensionHistory originalHours={4} extensions={[]} timeZone="UTC" />)
    expect(screen.getByText('No hour extensions')).toBeInTheDocument()
  })

  it('shows each extension newest-first with previous -> new hours, delta, reason, and timestamp', () => {
    render(
      <HourExtensionHistory
        originalHours={4}
        extensions={[
          {
            id: 'e1',
            cleaning_job_id: 'j1',
            new_hours: 5.5,
            reason: 'Heavy buildup',
            changed_by: null,
            created_at: '2026-12-26T15:00:00Z',
          },
          {
            id: 'e2',
            cleaning_job_id: 'j1',
            new_hours: 7,
            reason: 'Extra bathroom requested',
            changed_by: null,
            created_at: '2026-12-26T16:30:00Z',
          },
        ]}
        timeZone="UTC"
      />,
    )

    expect(screen.getByText('5.5 hrs → 7 hrs')).toBeInTheDocument()
    expect(screen.getAllByText('+1.5 hrs')).toHaveLength(2)
    expect(screen.getByText('Extra bathroom requested')).toBeInTheDocument()
    expect(screen.getByText('4 hrs → 5.5 hrs')).toBeInTheDocument()
    expect(screen.getByText('Heavy buildup')).toBeInTheDocument()
    expect(screen.getByText('Sat 26 Dec 2026, 3:00 PM')).toBeInTheDocument()
    expect(screen.getByText('Sat 26 Dec 2026, 4:30 PM')).toBeInTheDocument()
  })
})
```

3. Create `src/features/cleaning-jobs/components/ExtendHoursModal.tsx`:

```tsx
import { useState } from 'react'
import { Alert, App, Button, Divider, Flex, Form, Input, InputNumber, Modal, Select, Space, Typography } from 'antd'
import { HourExtensionHistory } from '@/features/cleaning-jobs/components/HourExtensionHistory'
import { useCleaningJobHourDurations } from '@/features/cleaning-jobs/hooks/useCleaningJobHourDurations'
import { useExtendCleaningJobHours } from '@/features/cleaning-jobs/hooks/useExtendCleaningJobHours'
import {
  CUSTOM_REASON_VALUE,
  EXTENSION_HOUR_SUGGESTIONS,
  EXTENSION_REASON_OPTIONS,
  formatExtendDelta,
  formatHours,
} from '@/features/cleaning-jobs/utils/hoursFormat'
import { formatSchedule } from '@/shared/time-zone/timeZone'

export interface ExtendHoursTargetJob {
  id: string
  clientName: string
  schedule: string
  originalHours: number
  currentHours: number
}

interface Props {
  job: ExtendHoursTargetJob | null
  timeZone: string
  onClose: () => void
}

interface FormValues {
  extendBy?: number | null
  reasonPreset?: string
  customReason?: string
}

/**
 * Modal shown for an In Progress job so operations can view current/original hours,
 * extend by suggested or arbitrary hours with a preset or custom reason, and inspect history.
 */
export function ExtendHoursModal({ job, ...props }: Props) {
  if (!job) return null
  return <ExtendHoursModalContent key={job.id} job={job} {...props} />
}

interface ContentProps extends Omit<Props, 'job'> {
  job: ExtendHoursTargetJob
}

function ExtendHoursModalContent({ job, timeZone, onClose }: ContentProps) {
  const [form] = Form.useForm<FormValues>()
  const { message } = App.useApp()
  const { mutateAsync, isPending } = useExtendCleaningJobHours()
  const durationsQuery = useCleaningJobHourDurations(job.id, true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const durations = durationsQuery.data ?? []
  const latestDuration = durations.at(-1)
  const currentAssignedHours = latestDuration ? latestDuration.new_hours : job.currentHours
  const watchedExtendBy = Form.useWatch('extendBy', form)
  const watchedReasonPreset = Form.useWatch('reasonPreset', form)
  const isCustomReason = watchedReasonPreset === CUSTOM_REASON_VALUE
  const previewTotal =
    typeof watchedExtendBy === 'number' && Number.isFinite(watchedExtendBy) && watchedExtendBy > 0
      ? Number((currentAssignedHours + watchedExtendBy).toFixed(2))
      : null

  async function handleFinish(values: FormValues) {
    if (isPending || typeof values.extendBy !== 'number') return
    const resolvedReason =
      values.reasonPreset === CUSTOM_REASON_VALUE
        ? (values.customReason?.trim() ?? '')
        : (values.reasonPreset ?? '')
    if (!resolvedReason) return

    setErrorMessage(null)
    try {
      await mutateAsync({
        jobId: job.id,
        extendBy: values.extendBy,
        reason: resolvedReason,
        expectedHours: currentAssignedHours,
      })
      void message.success('Cleaning hours extended')
      onClose()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to extend cleaning hours')
    }
  }

  return (
    <Modal
      open
      title={`Extend hours for ${job.clientName}`}
      okText="Extend hours"
      okButtonProps={{ loading: isPending }}
      cancelButtonProps={{ disabled: isPending }}
      onCancel={onClose}
      onOk={() => {
        form.submit()
      }}
      destroyOnHidden
      width={560}
    >
      <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
        Scheduled: {formatSchedule(job.schedule, timeZone)}
      </Typography.Paragraph>

      <Flex
        justify="space-between"
        wrap
        gap={12}
        style={{
          padding: '10px 14px',
          marginBottom: 16,
          borderRadius: 8,
          background: 'var(--ant-color-fill-alter, #fafafa)',
          border: '1px solid var(--ant-color-border-secondary, #f0f0f0)',
        }}
      >
        <Flex vertical gap={2}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Original hours
          </Typography.Text>
          <Typography.Text strong>{formatHours(job.originalHours)}</Typography.Text>
        </Flex>
        <Flex vertical gap={2}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Current assigned hours
          </Typography.Text>
          <Typography.Text strong>{formatHours(currentAssignedHours)}</Typography.Text>
        </Flex>
        <Flex vertical gap={2}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            New total
          </Typography.Text>
          <Typography.Text strong type={previewTotal !== null ? 'success' : 'secondary'}>
            {previewTotal !== null ? formatHours(previewTotal) : '-'}
          </Typography.Text>
        </Flex>
      </Flex>

      <Form<FormValues>
        form={form}
        layout="vertical"
        onFinish={(values) => {
          void handleFinish(values)
        }}
      >
        <Form.Item label="Quick suggestions" style={{ marginBottom: 8 }}>
          <Space wrap size={[6, 6]}>
            {EXTENSION_HOUR_SUGGESTIONS.map((delta) => (
              <Button
                key={delta}
                size="small"
                type={watchedExtendBy === delta ? 'primary' : 'default'}
                onClick={() => {
                  form.setFieldValue('extendBy', delta)
                }}
              >
                {formatExtendDelta(delta)}
              </Button>
            ))}
          </Space>
        </Form.Item>

        <Form.Item
          label="Extend by (hours)"
          name="extendBy"
          rules={[
            {
              required: true,
              type: 'number',
              min: 0.25,
              max: 24,
              message: 'Enter hours to add from 0.25 to 24',
            },
          ]}
        >
          <InputNumber
            min={0.25}
            max={24}
            step={0.5}
            precision={2}
            placeholder="e.g. 1.5"
            style={{ width: '100%' }}
          />
        </Form.Item>

        <Form.Item
          label="Reason"
          name="reasonPreset"
          rules={[{ required: true, message: 'Select a reason' }]}
        >
          <Select
            placeholder="Choose why hours are being extended"
            options={[...EXTENSION_REASON_OPTIONS]}
            onChange={(value: string) => {
              if (value !== CUSTOM_REASON_VALUE) {
                form.setFieldValue('customReason', undefined)
              }
            }}
          />
        </Form.Item>

        {isCustomReason ? (
          <Form.Item
            label="Custom reason"
            name="customReason"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Enter a custom reason',
              },
            ]}
          >
            <Input.TextArea
              rows={3}
              maxLength={500}
              showCount
              placeholder="Describe why extra hours are needed"
            />
          </Form.Item>
        ) : null}

        {errorMessage ? (
          <Alert type="error" showIcon message={errorMessage} style={{ marginBottom: 12 }} />
        ) : null}
      </Form>

      <Divider orientation="left" orientationMargin={0} style={{ marginBlock: '12px 8px' }}>
        Extension history
      </Divider>
      {durationsQuery.error ? (
        <Alert type="error" showIcon message={durationsQuery.error.message} />
      ) : (
        <HourExtensionHistory
          originalHours={job.originalHours}
          extensions={durations}
          loading={durationsQuery.isLoading}
          timeZone={timeZone}
          emptyText="No previous extensions"
        />
      )}
    </Modal>
  )
}
```

4. Create `src/features/cleaning-jobs/components/ExtendHoursModal.test.tsx`:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ExtendHoursModal } from '@/features/cleaning-jobs/components/ExtendHoursModal'

const mutateAsync = vi.fn()
const useCleaningJobHourDurations = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/cleaning-jobs/hooks/useExtendCleaningJobHours', () => ({
  useExtendCleaningJobHours: () => ({ mutateAsync, isPending: false }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useCleaningJobHourDurations', () => ({
  useCleaningJobHourDurations: (...args: unknown[]) =>
    useCleaningJobHourDurations(...args) as unknown,
}))

const JOB = {
  id: 'j1',
  clientName: 'Xavier Ashby',
  schedule: '2026-12-26T13:00:00Z',
  originalHours: 4,
  currentHours: 5.5,
}

beforeEach(() => {
  mutateAsync.mockReset().mockResolvedValue('ext-2')
  useCleaningJobHourDurations.mockReturnValue({
    data: [
      {
        id: 'ext-1',
        cleaning_job_id: 'j1',
        new_hours: 5.5,
        reason: 'Heavy buildup (kitchen / bathrooms / appliances)',
        changed_by: null,
        created_at: '2026-12-26T15:00:00Z',
      },
    ],
    isLoading: false,
    error: null,
  })
})

describe('ExtendHoursModal', () => {
  it('displays original hours, current hours, extension history, and submits a suggested extension + preset reason', async () => {
    const user = userEvent.setup({ delay: null })
    const onClose = vi.fn()

    render(
      <App>
        <ExtendHoursModal job={JOB} timeZone="UTC" onClose={onClose} />
      </App>,
    )

    expect(screen.getByText('Extend hours for Xavier Ashby')).toBeInTheDocument()
    expect(screen.getByText('4 hrs')).toBeInTheDocument()
    expect(screen.getByText('5.5 hrs')).toBeInTheDocument()
    expect(screen.getByText('4 hrs → 5.5 hrs')).toBeInTheDocument()
    expect(screen.getByText('Heavy buildup (kitchen / bathrooms / appliances)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '+1.5 hrs' }))
    expect(screen.getByText('7 hrs')).toBeInTheDocument()

    await user.click(screen.getByLabelText('Reason'))
    await user.click(await screen.findByTitle('Client requested additional areas or tasks'))
    expect(screen.queryByLabelText('Custom reason')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Extend hours' }))

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        jobId: 'j1',
        extendBy: 1.5,
        reason: 'Client requested additional areas or tasks',
        expectedHours: 5.5,
      })
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('shows the custom reason textbox when Custom is selected and submits arbitrary hours', async () => {
    const user = userEvent.setup({ delay: null })
    const onClose = vi.fn()

    render(
      <App>
        <ExtendHoursModal job={JOB} timeZone="UTC" onClose={onClose} />
      </App>,
    )

    await user.type(screen.getByLabelText('Extend by (hours)'), '2.25')
    await user.click(screen.getByLabelText('Reason'))
    await user.click(await screen.findByTitle('Custom'))

    const customBox = await screen.findByLabelText('Custom reason')
    await user.type(customBox, 'Basement flood cleanup')
    await user.click(screen.getByRole('button', { name: 'Extend hours' }))

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        jobId: 'j1',
        extendBy: 2.25,
        reason: 'Basement flood cleanup',
        expectedHours: 5.5,
      })
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
```

5. Update `src/features/cleaning-jobs/components/JobDetailFields.tsx` (replace entire file):

```tsx
import { Col, Form, InputNumber } from 'antd'
import { FIELD_COL, MAX_HOURS, MAX_RATE } from '@/features/cleaning-jobs/utils/createJobForm'
import { formatHours } from '@/features/cleaning-jobs/utils/hoursFormat'

interface Props {
  /** True once the job is In Progress or onwards; hours can no longer be edited here. */
  hoursLocked?: boolean
  /** Latest extended hours from `cleaning_jobs_hour_durations`, if any. */
  extendedHours?: number
  /** Original designated hours (`cleaning_jobs.hours`) shown in the hint when extended. */
  originalHours?: number
}

/** "Job details" hours and rate: two columns, meant to sit inside the page's `Row`. */
export function JobDetailFields({
  hoursLocked = false,
  extendedHours,
  originalHours,
}: Props) {
  const showExtended =
    hoursLocked &&
    extendedHours !== undefined &&
    originalHours !== undefined &&
    extendedHours !== originalHours

  return (
    <>
      <Col {...FIELD_COL}>
        {showExtended ? (
          <>
            <Form.Item name="hours" hidden>
              <InputNumber />
            </Form.Item>
            <Form.Item
              label="Hours"
              extra={`Extended from ${formatHours(originalHours)}. Locked once In Progress.`}
            >
              <InputNumber value={extendedHours} disabled style={{ width: '100%' }} />
            </Form.Item>
          </>
        ) : (
          <Form.Item
            label="Hours"
            name="hours"
            extra={
              hoursLocked
                ? 'Locked once In Progress. Extend In Progress jobs from the Cleaning Jobs list or view page.'
                : `Whole hours, from 1 to ${String(MAX_HOURS)}.`
            }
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
            <InputNumber
              min={1}
              max={MAX_HOURS}
              precision={0}
              disabled={hoursLocked}
              style={{ width: '100%' }}
            />
          </Form.Item>
        )}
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
    </>
  )
}
```

6. Update `src/features/cleaning-jobs/components/JobDetailFields.test.tsx` (replace entire file):

```tsx
import { render, screen } from '@testing-library/react'
import { Form, Row } from 'antd'
import { describe, expect, it } from 'vitest'
import { JobDetailFields } from '@/features/cleaning-jobs/components/JobDetailFields'

describe('JobDetailFields', () => {
  it('shows the hours and rate fields with the hours hint', () => {
    render(
      <Form>
        <Row>
          <JobDetailFields />
        </Row>
      </Form>,
    )
    expect(screen.getByText('Hours')).toBeInTheDocument()
    expect(screen.getByLabelText('Hours')).toBeEnabled()
    expect(screen.getByText('Rate (CAD)')).toBeInTheDocument()
    expect(screen.getByText('Whole hours, from 1 to 24.')).toBeInTheDocument()
  })

  it('disables Hours and explains why when hoursLocked is true', () => {
    render(
      <Form>
        <Row>
          <JobDetailFields hoursLocked />
        </Row>
      </Form>,
    )
    expect(screen.getByLabelText('Hours')).toBeDisabled()
    expect(
      screen.getByText(
        'Locked once In Progress. Extend In Progress jobs from the Cleaning Jobs list or view page.',
      ),
    ).toBeInTheDocument()
  })

  it('displays extendedHours when locked and extended, while preserving original hours in the hidden field', () => {
    render(
      <Form initialValues={{ hours: 4 }}>
        <Row>
          <JobDetailFields hoursLocked extendedHours={5.5} originalHours={4} />
        </Row>
      </Form>,
    )
    expect(screen.getByLabelText('Hours')).toBeDisabled()
    expect(screen.getByLabelText('Hours')).toHaveValue('5.5')
    expect(screen.getByText('Extended from 4 hrs. Locked once In Progress.')).toBeInTheDocument()
  })
})
```

### Step 9: Update `CleaningJobCreate` tests, `CleaningJobEdit` + tests, `CleaningJobList` + tests, and `CleaningJobShow` + tests

1. In `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`:
   - Find:
     ```ts
           'Estimated hours',
     ```
   - Replace with:
     ```ts
           'Hours',
     ```

2. In `src/features/cleaning-jobs/pages/CleaningJobCreate.save.test.tsx`:
   - Replace all `'Estimated hours'` -> `'Hours'` (lines 169, 180, 287) and all `est_hours: 3` -> `hours: 3` (lines 188, 365, 421).

3. In `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx`:
   - Find:
     ```ts
     import {
       canTransitionToCancelled,
       isJobCancelled,
     } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
     ```
   - Replace with:
     ```ts
     import {
       canTransitionToCancelled,
       isHoursEditableStatus,
       isJobCancelled,
     } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
     ```
   - Find:
     ```ts
     import { useSaveReady } from '@/features/cleaning-jobs/hooks/useSaveReady'
     ```
   - Replace with:
     ```ts
     import { useCleaningJobHourDurations } from '@/features/cleaning-jobs/hooks/useCleaningJobHourDurations'
     import { useSaveReady } from '@/features/cleaning-jobs/hooks/useSaveReady'
     ```
   - Find:
     ```ts
       const { result: job, query } = useOne<EditJobRow>({
         resource: 'cleaning_jobs',
         id,
         meta: { select: EDIT_JOB_SELECT },
         queryOptions: { enabled: id !== undefined },
       })
     ```
   - Replace with:
     ```ts
       const { result: job, query } = useOne<EditJobRow>({
         resource: 'cleaning_jobs',
         id,
         meta: { select: EDIT_JOB_SELECT },
         queryOptions: { enabled: id !== undefined },
       })
       const hourDurations = useCleaningJobHourDurations(id)
       const latestDuration = (hourDurations.data ?? []).at(-1)
     ```
   - Find:
     ```ts
       const isCancelled = isJobCancelled({ cleaning_status_id: job?.cleaning_status_id })
       const formValues = Form.useWatch([], form)
     ```
   - Replace with:
     ```ts
       const isCancelled = isJobCancelled({ cleaning_status_id: job?.cleaning_status_id })
       const isHoursLocked = Boolean(job && !isHoursEditableStatus(job.cleaning_status_id))
       const formValues = Form.useWatch([], form)
     ```
   - Find:
     ```tsx
                   <JobDetailFields />
     ```
   - Replace with:
     ```tsx
                   <JobDetailFields
                     hoursLocked={isHoursLocked}
                     extendedHours={latestDuration?.new_hours}
                     originalHours={job?.hours}
                   />
     ```

4. In `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`:
   - Find (line 9):
     ```ts
     import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'
     import { CANCELLED_CLEANING_STATUS_ID } from '@/shared/status-stepper/lifecycleStatus'
     ```
   - Replace with:
     ```ts
     import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'
     import {
       BOOKED_CLEANING_STATUS_ID,
       CANCELLED_CLEANING_STATUS_ID,
       CONFIRMED_CLEANING_STATUS_ID,
       IN_PROGRESS_CLEANING_STATUS_ID,
     } from '@/shared/status-stepper/lifecycleStatus'
     ```
   - Find (lines 28–31):
     ```ts
     vi.mock('@/features/cleaning-jobs/hooks/useCleanersHours', () => ({
       useCleanersHours: () => ({ data: undefined, isLoading: false }),
     }))
     ```
   - Replace with:
     ```ts
     const useCleaningJobHourDurationsMock = vi.fn()

     vi.mock('@/features/cleaning-jobs/hooks/useCleanersHours', () => ({
       useCleanersHours: () => ({ data: undefined, isLoading: false }),
     }))
     vi.mock('@/features/cleaning-jobs/hooks/useCleaningJobHourDurations', () => ({
       useCleaningJobHourDurations: (...args: unknown[]) =>
         useCleaningJobHourDurationsMock(...args) as unknown,
     }))
     ```
   - Find (lines 123–125):
     ```ts
       cleaning_status_id: 's1',
       est_hours: 4,
       cleaners_needed: 1,
     ```
   - Replace with:
     ```ts
       cleaning_status_id: BOOKED_CLEANING_STATUS_ID,
       hours: 4,
       cleaners_needed: 1,
     ```
   - Find (lines 138–143):
     ```ts
     const OPTIONS: Record<string, { label: string; value: string }[]> = {
       cleaning_statuses: [
         { label: 'Booked', value: 's1' },
         { label: 'Done', value: DONE_CLEANING_STATUS_ID },
       ],
     ```
   - Replace with:
     ```ts
     const OPTIONS: Record<string, { label: string; value: string }[]> = {
       cleaning_statuses: [
         { label: 'Booked', value: BOOKED_CLEANING_STATUS_ID },
         { label: 'Confirmed', value: CONFIRMED_CLEANING_STATUS_ID },
         { label: 'In Progress', value: IN_PROGRESS_CLEANING_STATUS_ID },
         { label: 'Done', value: DONE_CLEANING_STATUS_ID },
       ],
     ```
   - Find (in `beforeEach`, around line 161):
     ```ts
       zone.loaded = true
       useOne.mockReturnValue({ result: job, query: { isLoading: false } })
     ```
   - Replace with:
     ```ts
       zone.loaded = true
       useCleaningJobHourDurationsMock
         .mockReset()
         .mockReturnValue({ data: [], isLoading: false, error: null })
       useOne.mockReturnValue({ result: job, query: { isLoading: false } })
     ```
   - Find (lines 247–253):
     ```ts
         expect(updateCleaningJob).toHaveBeenCalledWith({}, 'j1', {
           schedule: '2026-02-01T15:30:00.000Z',
           cleaning_status_id: 's1',
           cleaning_type_ids: ['t1'],
           est_hours: 4,
           rate: 75.5,
     ```
   - Replace with:
     ```ts
         expect(updateCleaningJob).toHaveBeenCalledWith({}, 'j1', {
           schedule: '2026-02-01T15:30:00.000Z',
           cleaning_status_id: BOOKED_CLEANING_STATUS_ID,
           cleaning_type_ids: ['t1'],
           hours: 4,
           rate: 75.5,
     ```
   - Find (at end of `describe('CleaningJobEdit', ...)`):
     ```ts
         const cancelledOption = await screen.findByTitle('Cancelled')
         expect(cancelledOption).toHaveClass('ant-select-item-option-disabled')
       })
     })
     ```
   - Replace with:
     ```ts
         const cancelledOption = await screen.findByTitle('Cancelled')
         expect(cancelledOption).toHaveClass('ant-select-item-option-disabled')
       })

       it('allows editing Hours for Booked and Confirmed, and locks Hours for In Progress and Done', async () => {
         useOne.mockReturnValue({
           result: { ...job, cleaning_status_id: CONFIRMED_CLEANING_STATUS_ID },
           query: { isLoading: false },
         })
         const { unmount } = render(<CleaningJobEdit />)
         await waitForSaveEnabled()
         expect(screen.getByLabelText('Hours')).toBeEnabled()
         unmount()

         useOne.mockReturnValue({
           result: { ...job, cleaning_status_id: IN_PROGRESS_CLEANING_STATUS_ID },
           query: { isLoading: false },
         })
         const second = render(<CleaningJobEdit />)
         await waitForSaveEnabled()
         expect(screen.getByLabelText('Hours')).toBeDisabled()
         second.unmount()

         useOne.mockReturnValue({
           result: { ...job, cleaning_status_id: DONE_CLEANING_STATUS_ID },
           query: { isLoading: false },
         })
         render(<CleaningJobEdit />)
         await waitForSaveEnabled()
         expect(screen.getByLabelText('Hours')).toBeDisabled()
       })

       it('displays the latest extended hours when locked and still sends original hours on save', async () => {
         useOne.mockReturnValue({
           result: { ...job, cleaning_status_id: IN_PROGRESS_CLEANING_STATUS_ID },
           query: { isLoading: false },
         })
         useCleaningJobHourDurationsMock.mockReturnValue({
           data: [
             {
               id: 'ext-1',
               cleaning_job_id: 'j1',
               new_hours: 5.5,
               reason: 'Heavy buildup',
               changed_by: null,
               created_at: '2026-12-26T15:00:00Z',
             },
           ],
           isLoading: false,
           error: null,
         })
         render(<CleaningJobEdit />)
         await waitForSaveEnabled()
         expect(screen.getByLabelText('Hours')).toBeDisabled()
         expect(screen.getByLabelText('Hours')).toHaveValue('5.5')

         await user.click(screen.getByRole('button', { name: 'Save' }))
         await vi.waitFor(() => {
           expect(updateCleaningJob).toHaveBeenCalledWith(
             {},
             'j1',
             expect.objectContaining({ hours: 4 }),
           )
         })
       })
     })
     ```

5. In `src/features/cleaning-jobs/pages/CleaningJobList.tsx`:
   - Find:
     ```ts
     import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'
     import { isJobCancelled } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
     ```
   - Replace with:
     ```ts
     import { ExtendHoursModal } from '@/features/cleaning-jobs/components/ExtendHoursModal'
     import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'
     import {
       isJobCancelled,
       isJobInProgress,
     } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
     import { formatHours } from '@/features/cleaning-jobs/utils/hoursFormat'
     ```
   - Find:
     ```ts
       'rating',
       'rate',
     ]
     ```
   - Replace with:
     ```ts
       'rating',
       'hours',
       'rate',
     ]
     ```
   - Find:
     ```ts
       const [rescheduleJob, setRescheduleJob] = useState<CleaningJobListRow | null>(null)
     ```
   - Replace with:
     ```ts
       const [rescheduleJob, setRescheduleJob] = useState<CleaningJobListRow | null>(null)
       const [extendHoursJob, setExtendHoursJob] = useState<CleaningJobListRow | null>(null)
     ```
   - Find:
     ```ts
       // Only a user who may create invoices gets the Invoice action on a Done job.
       const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
     ```
   - Replace with:
     ```ts
       // Only a user who may create invoices gets the Invoice action on a Done job.
       const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
       // Only a user who may create hour extensions can click In Progress hours to extend.
       const { data: canExtendHours } = useCan({
         resource: 'cleaning_jobs_hour_durations',
         action: 'create',
       })
     ```
   - Find:
     ```tsx
           rate: (
             <Table.Column<CleaningJobListRow>
               key="rate"
     ```
   - Replace with:
     ```tsx
           hours: (
             <Table.Column<CleaningJobListRow>
               key="hours"
               title="Hours"
               sorter
               sortOrder={sortOrderFor('hours')}
               {...headerCell('hours')}
               render={(_, record) => {
                 const hasExtension =
                   record.extension_count > 0 && record.effective_hours !== record.hours
                 const label = (
                   <Flex vertical gap={0}>
                     <span>{formatHours(record.effective_hours)}</span>
                     {hasExtension ? (
                       <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                         {`(orig. ${formatHours(record.hours)})`}
                       </Typography.Text>
                     ) : null}
                   </Flex>
                 )
                 if (canExtendHours?.can === true && isJobInProgress(record)) {
                   return (
                     <Tooltip title="Click to extend hours">
                       <Button
                         type="link"
                         size="small"
                         aria-label={`Extend hours for ${record.client_name}`}
                         style={{ padding: 0, height: 'auto', textAlign: 'left' }}
                         onClick={() => {
                           setExtendHoursJob(record)
                         }}
                       >
                         {label}
                       </Button>
                     </Tooltip>
                   )
                 }
                 return label
               }}
             />
           ),
           rate: (
             <Table.Column<CleaningJobListRow>
               key="rate"
     ```
   - Find (in `columns` `useMemo` dependency array):
     ```ts
         canEdit?.can,
         cleanerChoices,
     ```
   - Replace with:
     ```ts
         canEdit?.can,
         canExtendHours?.can,
         cleanerChoices,
     ```
   - Find (near bottom of `CleaningJobList.tsx`):
     ```tsx
           <ExistingInvoicesModal {...invoiceCheck.modalProps} />
           <PostDoneChecksModal {...postDoneModalProps} />
         </List>
     ```
   - Replace with:
     ```tsx
           <ExtendHoursModal
             job={
               extendHoursJob
                 ? {
                     id: extendHoursJob.id,
                     clientName: extendHoursJob.client_name,
                     schedule: extendHoursJob.schedule,
                     originalHours: extendHoursJob.hours,
                     currentHours: extendHoursJob.effective_hours,
                   }
                 : null
             }
             timeZone={timeZone}
             onClose={() => {
               setExtendHoursJob(null)
             }}
           />
           <ExistingInvoicesModal {...invoiceCheck.modalProps} />
           <PostDoneChecksModal {...postDoneModalProps} />
         </List>
     ```

6. In `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`:
   - Find:
     ```ts
     vi.mock('@/features/cleaning-jobs/hooks/useRescheduleCleaningJob', () => ({
       useRescheduleCleaningJob: () => ({ mutateAsync: vi.fn(), isPending: false }),
     }))
     ```
   - Replace with:
     ```ts
     vi.mock('@/features/cleaning-jobs/hooks/useRescheduleCleaningJob', () => ({
       useRescheduleCleaningJob: () => ({ mutateAsync: vi.fn(), isPending: false }),
     }))
     vi.mock('@/features/cleaning-jobs/hooks/useExtendCleaningJobHours', () => ({
       useExtendCleaningJobHours: () => ({ mutateAsync: vi.fn(), isPending: false }),
     }))
     vi.mock('@/features/cleaning-jobs/hooks/useCleaningJobHourDurations', () => ({
       useCleaningJobHourDurations: () => ({ data: [], isLoading: false, error: null }),
     }))
     ```
   - Find (in `job()` fixture helper):
     ```ts
         cancellation_reason: null,
         rescheduled_to_job_id: null,
         total_count: 1,
     ```
   - Replace with:
     ```ts
         cancellation_reason: null,
         rescheduled_to_job_id: null,
         hours: 4,
         effective_hours: 4,
         extension_count: 0,
         total_count: 1,
     ```
   - Find (in `'shows every column, in order'`):
     ```ts
           'Rating',
           'Rate (CAD)',
           'Payment Status',
     ```
   - Replace with:
     ```ts
           'Rating',
           'Hours',
           'Rate (CAD)',
           'Payment Status',
     ```
   - Find (at end of `CleaningJobList.test.tsx`):
     ```ts
         expect(statusMock.mutate).toHaveBeenCalledWith(
           {
             jobId: 'j-conf',
             expectedStatusId: '10000000-0000-0000-0000-000000000002',
             newStatusId: '10000000-0000-0000-0000-000000000005',
             cancellationReason: 'Client out of town',
           },
           expect.any(Object),
         )
       })
     })
     ```
   - Replace with:
     ```ts
         expect(statusMock.mutate).toHaveBeenCalledWith(
           {
             jobId: 'j-conf',
             expectedStatusId: '10000000-0000-0000-0000-000000000002',
             newStatusId: '10000000-0000-0000-0000-000000000005',
             cancellationReason: 'Client out of town',
           },
           expect.any(Object),
         )
       })
     })

     describe('CleaningJobList hours column', () => {
       it('displays effective and original hours, and only lets authorized users click In Progress hours', async () => {
         statusMock.canEdit = true
         useCleaningJobs.mockReturnValue({
           data: {
             rows: [
               job({
                 id: 'j-booked',
                 client_name: 'Booked Client',
                 status_id: '10000000-0000-0000-0000-000000000001',
                 status_name: 'Booked',
                 hours: 4,
                 effective_hours: 4,
                 extension_count: 0,
               }),
               job({
                 id: 'j-prog',
                 client_name: 'Progress Client',
                 status_id: '10000000-0000-0000-0000-000000000003',
                 status_name: 'In Progress',
                 hours: 4,
                 effective_hours: 5.5,
                 extension_count: 1,
               }),
             ],
             total: 2,
           },
           isFetching: false,
           error: null,
         })
         const { unmount } = renderList()

         expect(screen.getByText('4 hrs')).toBeInTheDocument()
         expect(screen.getByText('5.5 hrs')).toBeInTheDocument()
         expect(screen.getByText('(orig. 4 hrs)')).toBeInTheDocument()
         expect(screen.queryByRole('button', { name: 'Extend hours for Booked Client' })).toBeNull()

         await user.click(screen.getByRole('button', { name: 'Extend hours for Progress Client' }))
         expect(await screen.findByRole('dialog')).toBeInTheDocument()
         expect(screen.getByText('Extend hours for Progress Client')).toBeInTheDocument()
         unmount()

         statusMock.canEdit = false
         renderList()
         expect(screen.queryByRole('button', { name: 'Extend hours for Progress Client' })).toBeNull()
       })

       it('sorts by Hours when clicking the Hours header', async () => {
         renderList()
         await user.click(screen.getByRole('columnheader', { name: 'Hours' }))
         expect(lastQuery()).toMatchObject({ sortBy: 'hours', sortDir: 'asc', page: 1 })
       })
     })
     ```

7. In `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`:
   - Find:
     ```ts
     import { EditJobRecurringModal } from '@/features/cleaning-jobs/components/EditJobRecurringModal'
     import { JobFeedbackSection } from '@/features/cleaning-jobs/components/JobFeedbackSection'
     import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'
     import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'
     import { isJobCancelled } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
     ```
   - Replace with:
     ```ts
     import { EditJobRecurringModal } from '@/features/cleaning-jobs/components/EditJobRecurringModal'
     import { ExtendHoursModal } from '@/features/cleaning-jobs/components/ExtendHoursModal'
     import { HourExtensionHistory } from '@/features/cleaning-jobs/components/HourExtensionHistory'
     import { JobFeedbackSection } from '@/features/cleaning-jobs/components/JobFeedbackSection'
     import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'
     import { useCleaningJobHourDurations } from '@/features/cleaning-jobs/hooks/useCleaningJobHourDurations'
     import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'
     import {
       isJobCancelled,
       isJobInProgress,
     } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
     import { formatHours } from '@/features/cleaning-jobs/utils/hoursFormat'
     ```
   - Find:
     ```ts
       const { data: canEditJob } = useCan({ resource: 'cleaning_jobs', action: 'edit' })
       const invoiceCheck = useInvoiceCreationCheck()
     ```
   - Replace with:
     ```ts
       const { data: canEditJob } = useCan({ resource: 'cleaning_jobs', action: 'edit' })
       const { data: canExtendHours } = useCan({
         resource: 'cleaning_jobs_hour_durations',
         action: 'create',
       })
       const invoiceCheck = useInvoiceCreationCheck()
     ```
   - Find:
     ```ts
       const address = useCompleteAddress(job?.property_id)
       const [linkedInvoices, setLinkedInvoices] = useState<ExistingJobInvoice[]>([])
       const [recurringModalOpen, setRecurringModalOpen] = useState(false)
       const [rescheduleOpen, setRescheduleOpen] = useState(false)
     ```
   - Replace with:
     ```ts
       const address = useCompleteAddress(job?.property_id)
       const hourDurations = useCleaningJobHourDurations(id)
       const [linkedInvoices, setLinkedInvoices] = useState<ExistingJobInvoice[]>([])
       const [recurringModalOpen, setRecurringModalOpen] = useState(false)
       const [rescheduleOpen, setRescheduleOpen] = useState(false)
       const [extendHoursOpen, setExtendHoursOpen] = useState(false)
     ```
   - Find:
     ```ts
       const isCancelled = isJobCancelled({
         cleaning_status_id: job?.cleaning_status_id,
         status_name: job?.cleaning_statuses?.name,
       })
     ```
   - Replace with:
     ```ts
       const isCancelled = isJobCancelled({
         cleaning_status_id: job?.cleaning_status_id,
         status_name: job?.cleaning_statuses?.name,
       })
       const isInProgress = isJobInProgress({
         cleaning_status_id: job?.cleaning_status_id,
         status_name: job?.cleaning_statuses?.name,
       })
       const durations = hourDurations.data ?? []
       const latestDuration = durations.at(-1)
       const effectiveHours = latestDuration ? latestDuration.new_hours : job?.hours
       const hasExtensions = Boolean(job && latestDuration && latestDuration.new_hours !== job.hours)
     ```
   - Find:
     ```tsx
                         <Metric label="Rate" value={job ? CAD.format(job.rate) : '-'} />
                         <Divider type="vertical" style={{ height: 26, margin: 0 }} />
                         <Metric
                           label="Est. hours"
                           value={
                             job ? `${String(job.est_hours)} ${job.est_hours === 1 ? 'hr' : 'hrs'}` : '-'
                           }
                         />
     ```
   - Replace with:
     ```tsx
                         <Metric label="Rate" value={job ? CAD.format(job.rate) : '-'} />
                         <Divider type="vertical" style={{ height: 26, margin: 0 }} />
                         <Flex align="flex-end" gap={8}>
                           <Metric
                             label="Hours"
                             value={
                               job && effectiveHours !== undefined ? formatHours(effectiveHours) : '-'
                             }
                           />
                           {hasExtensions && job ? (
                             <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                               {`(orig. ${formatHours(job.hours)})`}
                             </Typography.Text>
                           ) : null}
                           {isInProgress && canExtendHours?.can === true && job ? (
                             <Button
                               type="link"
                               size="small"
                               style={{ paddingInline: 4, height: 'auto' }}
                               onClick={() => {
                                 setExtendHoursOpen(true)
                               }}
                             >
                               Extend
                             </Button>
                           ) : null}
                         </Flex>
     ```
   - Find:
     ```tsx
                       <Card
                         size="small"
                         styles={SIDE_CARD_STYLES}
                         title={<SectionTitle>Feedback</SectionTitle>}
                       >
     ```
   - Replace with:
     ```tsx
                       <Card
                         size="small"
                         styles={SIDE_CARD_STYLES}
                         title={<SectionTitle>Hour extensions</SectionTitle>}
                       >
                         {hourDurations.error ? (
                           <Alert type="error" showIcon message={hourDurations.error.message} />
                         ) : (
                           <HourExtensionHistory
                             originalHours={job?.hours}
                             extensions={durations}
                             loading={hourDurations.isLoading}
                             timeZone={timeZone}
                           />
                         )}
                       </Card>

                       <Card
                         size="small"
                         styles={SIDE_CARD_STYLES}
                         title={<SectionTitle>Feedback</SectionTitle>}
                       >
     ```
   - Find:
     ```tsx
           <ExistingInvoicesModal {...invoiceCheck.modalProps} />
         </Show>
     ```
   - Replace with:
     ```tsx
           <ExtendHoursModal
             job={
               extendHoursOpen && job && effectiveHours !== undefined
                 ? {
                     id: job.id,
                     clientName: job.clients?.name ?? '',
                     schedule: job.schedule,
                     originalHours: job.hours,
                     currentHours: effectiveHours,
                   }
                 : null
             }
             timeZone={timeZone}
             onClose={() => {
               setExtendHoursOpen(false)
             }}
           />
           <ExistingInvoicesModal {...invoiceCheck.modalProps} />
         </Show>
     ```

8. In `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`:
   - Find:
     ```ts
     const canMock = vi.hoisted(() => ({
       canCreateInvoice: false,
       canCreateJob: false,
       canEditJob: false,
     }))
     ```
   - Replace with:
     ```ts
     const canMock = vi.hoisted(() => ({
       canCreateInvoice: false,
       canCreateJob: false,
       canEditJob: false,
       canExtendHours: false,
     }))
     ```
   - Find:
     ```ts
       useCan: ({ resource, action }: { resource: string; action: string }) => ({
         data: {
           can:
             resource === 'invoices'
               ? canMock.canCreateInvoice
               : action === 'edit'
                 ? canMock.canEditJob
                 : canMock.canCreateJob,
         },
       }),
     ```
   - Replace with:
     ```ts
       useCan: ({ resource, action }: { resource: string; action: string }) => ({
         data: {
           can:
             resource === 'invoices'
               ? canMock.canCreateInvoice
               : resource === 'cleaning_jobs_hour_durations'
                 ? canMock.canExtendHours
                 : action === 'edit'
                   ? canMock.canEditJob
                   : canMock.canCreateJob,
         },
       }),
     ```
   - Find:
     ```ts
     const useCleaningJobUpdatesMock = vi.fn()
     const useInvoicesUpdatesMock = vi.fn()
     ```
   - Replace with:
     ```ts
     const useCleaningJobUpdatesMock = vi.fn()
     const useInvoicesUpdatesMock = vi.fn()
     const useCleaningJobHourDurationsMock = vi.fn()

     vi.mock('@/features/cleaning-jobs/hooks/useCleaningJobHourDurations', () => ({
       useCleaningJobHourDurations: (...args: unknown[]) =>
         useCleaningJobHourDurationsMock(...args) as unknown,
     }))
     vi.mock('@/features/cleaning-jobs/hooks/useExtendCleaningJobHours', () => ({
       useExtendCleaningJobHours: () => ({ mutateAsync: vi.fn(), isPending: false }),
     }))
     ```
   - Find (in `showJob()`):
     ```ts
         rate: 75.5,
         est_hours: 3,
     ```
   - Replace with:
     ```ts
         rate: 75.5,
         hours: 3,
     ```
   - Find (in `beforeEach`):
     ```ts
       canMock.canCreateInvoice = false
       canMock.canCreateJob = false
       canMock.canEditJob = false
     ```
   - Replace with:
     ```ts
       canMock.canCreateInvoice = false
       canMock.canCreateJob = false
       canMock.canEditJob = false
       canMock.canExtendHours = false
       useCleaningJobHourDurationsMock
         .mockReset()
         .mockReturnValue({ data: [], isLoading: false, error: null })
     ```
   - Find (at end of `CleaningJobShow.test.tsx`):
     ```ts
         expect(screen.queryByRole('button', { name: 'Reschedule' })).not.toBeInTheDocument()
       })
     })
     ```
   - Replace with:
     ```ts
         expect(screen.queryByRole('button', { name: 'Reschedule' })).not.toBeInTheDocument()
       })

       it('shows hour extension history and Extend action on In Progress jobs when authorized', async () => {
         canMock.canExtendHours = true
         useOneMock.mockReturnValue({
           result: {
             ...showJob(),
             cleaning_status_id: '10000000-0000-0000-0000-000000000003',
             cleaning_statuses: { name: 'In Progress', color_motif: 'gold' },
           },
           query: { isLoading: false },
         })
         useCleaningJobHourDurationsMock.mockReturnValue({
           data: [
             {
               id: 'ext-1',
               cleaning_job_id: JOB_ID,
               new_hours: 4.5,
               reason: 'Heavy buildup',
               changed_by: null,
               created_at: '2026-12-01T11:00:00+00:00',
             },
           ],
           isLoading: false,
           error: null,
         })

         renderShow()

         expect(screen.getByText('4.5 hrs')).toBeInTheDocument()
         expect(screen.getByText('(orig. 3 hrs)')).toBeInTheDocument()
         expect(screen.getByText('Hour extensions')).toBeInTheDocument()
         expect(screen.getByText('3 hrs → 4.5 hrs')).toBeInTheDocument()
         expect(screen.getByText('+1.5 hrs')).toBeInTheDocument()
         expect(screen.getByText('Heavy buildup')).toBeInTheDocument()

         await userEvent.click(screen.getByRole('button', { name: 'Extend' }))
         expect(await screen.findByRole('dialog')).toBeInTheDocument()
         expect(screen.getByText('Extend hours for Xavier Ashby')).toBeInTheDocument()
       })
     })
     ```

### Step 10: Run Phase 2 Gate (lint, typecheck, format:check, Vitest without env)

```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
```

**Expect:** Zero ESLint errors, zero TypeScript errors, all Vitest suites pass with empty Supabase env vars.

---

## Phase 3: E2E, docs, and architecture decision record

### Step 11: Update E2E specs, demo script, and docs-site

1. In `e2e/cleaning-jobs.spec.ts`:
   - Find (line 171):
     ```ts
         await expect(page.getByLabel('Estimated hours')).toHaveValue('8')
     ```
   - Replace with:
     ```ts
         await expect(page.getByLabel('Hours')).toHaveValue('8')
     ```
   - Find (lines 186–195 of `e2e/cleaning-jobs.spec.ts`):
     ```ts
         await page.getByLabel('Notes').fill(ORIGINAL_NOTES)
         await saveButton.click()
         await expect(page.getByText('Cleaning job saved')).toBeVisible()
       })
     })
     ```
   - Replace with:
     ```ts
         await page.getByLabel('Notes').fill(ORIGINAL_NOTES)
         await saveButton.click()
         await expect(page.getByText('Cleaning job saved')).toBeVisible()
       })

       test('locks Hours once In Progress and displays seeded hour extension history on View', async ({
         page,
       }) => {
         await page.goto('/cleaning-jobs')
         await expect(page.getByRole('columnheader', { name: 'Hours', exact: true })).toBeVisible()

         await page.goto('/cleaning-jobs/edit/e3000000-0000-0000-0000-000000000073')
         await expect(page.getByLabel('Hours')).toHaveValue('5')
         await expect(page.getByLabel('Hours')).toBeDisabled()

         await page.goto('/cleaning-jobs/edit/e3000000-0000-0000-0000-000000000071')
         await expect(page.getByLabel('Hours')).toHaveValue('5.5')
         await expect(page.getByLabel('Hours')).toBeDisabled()

         await page.goto('/cleaning-jobs/show/e3000000-0000-0000-0000-000000000071')
         await expect(page.getByText('5.5 hrs')).toBeVisible()
         await expect(page.getByText('(orig. 4 hrs)')).toBeVisible()
         await expect(page.getByText('Hour extensions')).toBeVisible()
         await expect(
           page.getByText('Heavy buildup (kitchen / bathrooms / appliances)'),
         ).toBeVisible()
       })
     })
     ```

2. In `e2e/demo/user-journey.demo.ts`:
   - Find (line 131):
     ```ts
         await humanType(page, page.getByLabel('Estimated hours', { exact: true }), '4')
     ```
   - Replace with:
     ```ts
         await humanType(page, page.getByLabel('Hours', { exact: true }), '4')
     ```

3. In `docs-site/src/content/docs/cleaning-jobs/create-and-edit-jobs.md`:
   - Find (line 31):
     ```markdown
     - **Estimated hours** _(required)_ and **Rate (CAD)** _(required)_.
     ```
   - Replace with:
     ```markdown
     - **Hours** _(required)_ and **Rate (CAD)** _(required)_.
     ```
   - Find (line 42):
     ```markdown
     - You can update the schedule, **Status**, cleaning types, recurring cadence/dates, contact, property, estimated hours, rate, pets, notes, and cleaners.
     ```
   - Replace with:
     ```markdown
     - You can update the schedule, **Status**, cleaning types, recurring cadence/dates, contact, property, hours (editable only while **Booked** or **Confirmed**; locked once **In Progress** and onwards), rate, pets, notes, and cleaners.
     - **Extending hours while In Progress:** On the Cleaning Jobs list or View Cleaning Job page, click the hours of an **In Progress** job to record an hour extension with a preset or custom reason.
     ```

### Step 12: Document architecture decision and update `AGENTS.md`

1. Create `docs/architecture/0032-Cleaning-Job-Hours-And-Extensions.md` with the following full contents:

```markdown
# 0032 Cleaning job hours and hour extensions

- Ticket: T3C-B135 (backend), T3C-F136 (frontend), T3C-S137 (seed)
- Plan: `.agents/plans/T3C-B135-F136-S137-Cleaning-Hour-Extension.md`
- Date: 2026-12-30
- Status: implemented
- Builds on: [0003 Cleaning job data model](0003-Cleaning-Job-Data-Model.md), [0019 Compare-and-set updates](0019-Compare-And-Set-Updates.md), [0028 Cancelled cleaning job status and reschedule](0028-Cancelled-Cleaning-Job-And-Reschedule.md)

## Decision

- **`cleaning_jobs.hours` (formerly `est_hours`):** Represents the original designated hours of cleaning. It remains an integer (`1` to `24` in Create/Edit) and can only be edited while the job's status is `Booked` or `Confirmed`. Once the job reaches `In Progress`, `Done`, or `Cancelled`, `cleaning_jobs.hours` is locked by both UI (`JobDetailFields` disabled) and database (`update_cleaning_job` + `cleaning_jobs_enforce_hours_lock` trigger).
- **Append-only `cleaning_jobs_hour_durations` (`0107`):** Stores `(id, cleaning_job_id, new_hours, reason, changed_by, created_at)`. Only `Admin` and `Super Admin` have `create` permission via `app_permissions`; all roles have `read`. Direct `UPDATE` and `DELETE` are revoked. A `BEFORE INSERT` trigger ensures the parent job is currently `In Progress` and `new_hours` strictly exceeds the current assigned hours.
- **`extend_cleaning_job_hours` RPC (`0107`):** Security-invoker RPC taking `(p_job_id, p_extend_by, p_reason, p_expected_hours)` with row-level `FOR UPDATE` locking and compare-and-set conflict detection (`40001`). Computes `new_hours = current_hours + p_extend_by` and inserts into `cleaning_jobs_hour_durations`.
- **Effective hours across queries & UI:** `get_cleaning_jobs` returns `hours`, `effective_hours` (latest `new_hours` or `hours`), and `extension_count`, and supports sorting by `hours`. `get_cleaners_hours` and dashboard capacity/utilization RPCs sum `coalesce(latest.new_hours, j.hours::numeric)`. Duplicating (`schedule_next_cleaning_job`) and rescheduling (`reschedule_cancelled_cleaning_job`) copy the original `hours`.
- **UI:** `CleaningJobList` displays the `Hours` column; clicking it on an `In Progress` job (when authorized) opens `ExtendHoursModal` with suggested increments, an arbitrary hours input, preset reasons + `Custom` textbox, and extension history. `CleaningJobShow` displays `Hours` (plus original hours when extended) and the `Hour extensions` history card.
```

2. In `AGENTS.md`:
   - Find (Layout section, `supabase/seeds/`):
     ```markdown
                                    25_cleaners_hours, 26_recurring_cleaning_jobs, plus invoice_assets/ (seeded into Storage bucket
     ```
   - Replace with:
     ```markdown
                                    25_cleaners_hours, 26_recurring_cleaning_jobs, 30_cleaning_jobs_hour_durations, plus invoice_assets/ (seeded into Storage bucket
     ```
   - Find (Architecture decisions section):
     ```markdown
     - Permissions source of truth: [0030 App permissions as source of truth](docs/architecture/0030-App-Permissions-Source-Of-Truth.md).
     ```
   - Replace with:
     ```markdown
     - Permissions source of truth: [0030 App permissions as source of truth](docs/architecture/0030-App-Permissions-Source-Of-Truth.md).
     - Cleaning job hours & extensions: [0032 Cleaning job hours and extensions](docs/architecture/0032-Cleaning-Job-Hours-And-Extensions.md).
     ```

### Step 13: Full Gate

Run Prettier check on touched files, docs build, and the full gate:

```bash
pnpm exec prettier --check src/ docs/ e2e/ && pnpm docs:build && pnpm test:all
```

**Expect:** Prettier passes (run `pnpm exec prettier --write` only on files touched in this plan if needed), `docs:build` succeeds, and `pnpm test:all` (lint, typecheck, vitest, pgTAP, Deno fn tests, Playwright e2e) passes with exit code 0.

---

## Rollback

- Database: never edit an applied migration; add a new migration `0108_revert_cleaning_job_hours_and_extensions.sql` that drops `extend_cleaning_job_hours`, drops `cleaning_jobs_hour_durations` (and its `app_permissions` rows), drops `cleaning_jobs_enforce_hours_lock`, renames `cleaning_jobs.hours` back to `est_hours`, restores the prior definitions of `create_cleaning_job`, `update_cleaning_job`, `schedule_next_cleaning_job`, `reschedule_cancelled_cleaning_job`, `get_cleaners_hours`, `get_dashboard_booked_hours_vs_capacity`, `get_dashboard_cleaner_utilization`, and `get_cleaning_jobs`, then runs `pnpm db:reset`.
- Code/docs: revert the commits below and remove `supabase/seeds/30_cleaning_jobs_hour_durations.sql`.

## Conventional commits

Branch: `feat/T3C-B135-F136-S137-Cleaning-Hour-Extension` from `main`.

1. `feat(db): rename est_hours to hours and add cleaning_jobs_hour_durations` (`supabase/migrations/0107_cleaning_job_hours_and_extensions.sql`, `supabase/seeds/13_cleaning_jobs.sql`, `supabase/seeds/27_cleaning_job_updates.sql`, `supabase/seeds/29_cancelled_cleaning_jobs.sql`, `supabase/seeds/30_cleaning_jobs_hour_durations.sql`, `supabase/config.jsonc`, `src/types/database.types.ts`). Footer `Refs: T3C-B135, T3C-S137`.
2. `test(db): update est_hours tests and cover hour extensions` (all modified `supabase/tests/database/*.test.sql` and `supabase/tests/database/cleaning_job_hour_extensions.test.sql`). Footer `Refs: T3C-B135, T3C-S137`.
3. `feat(web): support hours lock, list column, extend modal, and extension history` (`src/types/db.ts`, `src/features/cleaning-jobs/**`, `src/features/clients/**`). Footer `Refs: T3C-F136`.
4. `test(e2e): cover cleaning job hours lock and hour extensions` (`e2e/cleaning-jobs.spec.ts`, `e2e/demo/user-journey.demo.ts`). Footer `Refs: T3C-F136, T3C-S137`.
5. `docs(plans): document cleaning job hours and hour extensions` (`.agents/plans/T3C-B135-F136-S137-Cleaning-Hour-Extension.md`, `docs/architecture/0032-Cleaning-Job-Hours-And-Extensions.md`, `docs-site/src/content/docs/cleaning-jobs/create-and-edit-jobs.md`, `AGENTS.md`). Footer `Refs: T3C-B135, T3C-F136, T3C-S137`.

PR title: `feat(web,db): add cleaning job hour extensions`
