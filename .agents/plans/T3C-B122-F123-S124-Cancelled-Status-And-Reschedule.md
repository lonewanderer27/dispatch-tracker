# T3C-B122-F123-S124 Cancelled cleaning job status, immutability, reschedule, and seed data

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Note any pre-existing uncommitted/untracked files in `git status --short` (`deno.lock`, `.agents/plans/T3C-B32-Logs-Table.md`, `.agents/plans/T3C-B56-Logs-Seed.md`, `.agents/plans/T3C-F110-Audit-Logs.md`, `.agents/plans/T3C-NNN-Clients-And-Company-Cleaners-Created-At.md`, `.agents/plans/T3C-NNN-View-Client.md`, `.claude/`) and never stage or overwrite them. Every new file below is given in full and every edit as an exact find and replace: copy them byte for byte.

## Why

- **T3C-B122 (Backend):** Add a `Cancelled` cleaning status (`10000000-0000-0000-0000-000000000005`), add `cancellation_reason` (optional, max 500 chars) and `rescheduled_to_job_id` on `cleaning_jobs`, restrict cancelling to `Booked`, `Confirmed`, or `In Progress` jobs, lock cancelled jobs and their child records against modifications or deletions, exclude cancelled jobs from cleaner capacity hours, and provide `reschedule_cancelled_cleaning_job` to create a single new `Booked` duplicate job with cleaners unassigned.
- **T3C-F123 (Frontend):** Display `Cancelled` (and its optional reason) in the Cleaning Jobs list, filter bar, Show/Edit banners, and `StatusStepper` (showing completed steps up to cancellation plus a `Cancelled` error step only when cancelled), prompt with a `CancelJobModal` confirmation (with optional `cancellation_reason`) whenever cancelling from List or Edit, disable editing on cancelled jobs across List, Show, and Edit, restrict the `Cancelled` status option to `Booked`, `Confirmed`, and `In Progress` jobs, and add a **Reschedule** modal and flow that creates the replacement `Booked` job.
- **T3C-S124 (Seed):** Seed sample `Cancelled` cleaning jobs (with `cancellation_reason`, one un-rescheduled and one rescheduled to a replacement `Booked` job) in local development data so the Cleaning Jobs list and filters showcase `Cancelled` rows out of the box.

## Facts (verified 2026-12-27)

1. Branch `main` is at `61daff7`. The latest migration in `supabase/migrations/` is `0100_invoices_updates_and_partially_paid.sql`. Next free migration number is **`0101`**.
2. Latest architecture doc in `docs/architecture/` is `0027-Cleaning-Job-And-Invoice-Status-Updates.md`. Next free number is **`0028`**.
3. `supabase/seeds/04_cleaning_statuses.sql:5-10` seeds 4 statuses: `Booked` (`...0001`, `blue`, `1`), `Confirmed` (`...0002`, `cyan`, `2`), `In Progress` (`...0003`, `orange`, `3`), `Done` (`...0004`, `green`, `4`).
4. `supabase/tests/database/get_cleaning_jobs_status_sort.test.sql:39` inserts a custom status named `'Cancelled'` (`c7000000-0000-0000-0000-000000000001`), which would collide with `cleaning_statuses_name_key` (`unique (name)`).
5. `supabase/tests/database/color_motifs.test.sql:95-99` asserts exact rows for `cleaning_statuses where id::text like '10000000-%'`.
6. `supabase/migrations/0087_get_cleaners_hours.sql:54-95` (`get_cleaners_hours`) cross-joins all `public.cleaning_statuses` rows and sums `est_hours` across all statuses unless filtered, and `supabase/tests/database/get_cleaners_hours.test.sql:139-145,158-160,196-205` asserts exact 4-key JSONB objects `{"Booked", "Confirmed", "In Progress", "Done"}`.
7. `supabase/migrations/0058_set_cleaning_job_status.sql:219-248` defines `set_cleaning_job_status(uuid, uuid, uuid)`.
8. `supabase/migrations/0059_set_cleaning_job_cleaners.sql:6-80` defines `set_cleaning_job_cleaners(uuid, uuid[], uuid[])`.
9. `supabase/migrations/0061_set_cleaning_job_cleaning_types.sql:214-258` defines `set_cleaning_job_cleaning_types(uuid, uuid[], uuid[])`.
10. `supabase/migrations/0094_recurring_job_validations.sql:316-584` defines `update_cleaning_job(uuid, jsonb)` and `set_cleaning_job_recurring_settings(uuid, uuid, text, text)`.
11. `supabase/migrations/0095_extend_effective_period_on_schedule.sql:7-144` defines `schedule_next_cleaning_job(uuid, timestamptz, text)`.
12. `supabase/migrations/0100_invoices_updates_and_partially_paid.sql:661-990` defines `get_cleaning_jobs(...)`.
13. `src/features/cleaning-jobs/utils/jobSaveError.ts:32-42` passes `error.message` directly to the UI only for SQLSTATE `'22023'`, `'23505'`, and `'23503'` (when not matching internal Postgres wording); `'restrict_violation'` (`23001`) falls back to `'The job could not be saved. Try again.'`.
14. `src/shared/status-stepper/lifecycleStatus.ts:9-13,26-34,173-314` defines `BOOKED_CLEANING_STATUS_ID`, `CONFIRMED_CLEANING_STATUS_ID`, `IN_PROGRESS_CLEANING_STATUS_ID`, `DONE_CLEANING_STATUS_ID`, `LifecycleStepKey`, and `buildJobLifecycleSteps`.
15. `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, `CleaningJobShow.tsx`, `CleaningJobEdit.tsx`, `CleaningJobStatusSelect.tsx`, `FeedbackModal.tsx`, and `JobFeedbackSection.tsx` implement the Cleaning Jobs UI. `e2e/cleaning-jobs.spec.ts:119-133` tests `sorts by Status in life-cycle order and back` against the 4 seeded statuses (expecting `Done` first when descending).
16. `supabase/config.jsonc:88-115` lists `seed.sql_paths` ending with `"./seeds/28_invoices_updates.sql"`.
17. `supabase/seeds/13_cleaning_jobs.sql` seeds 44 jobs (`e3000000-...`); `.agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs:119` and `refresh-seed-dates.test.mjs:26` assert 44 rows in `13_cleaning_jobs.sql`.
18. `supabase/tests/database/seed_cleaning_jobs.test.sql:7,47` asserts 44 jobs (`e3000000%`), `seed_cleaning_job_areas_items.test.sql:8` asserts 195 job areas (`e3000000%`), and 6 pgTAP tests (`get_cleaning_jobs_date_range.test.sql`, `get_cleaning_jobs_status.test.sql`, `get_cleaning_jobs.test.sql`, `get_cleaning_jobs_status_sort.test.sql`, `properties.test.sql`, `remove_cleaner_company_keeps_jobs.test.sql`) delete `e3000000%` rows from `public.cleaning_jobs` inside rollback transactions.

## Decisions already made (do not reopen)

- **Option B for Reschedule (immutable `Cancelled` job + new duplicate `Booked` job):**
  - `Cancelled` (`10000000-0000-0000-0000-000000000005`, `color_motif = 'red'`, `sort_order = 5`) is terminal and permanently locked.
  - **Reschedule** calls `reschedule_cancelled_cleaning_job(p_source_job_id, p_schedule, p_time_zone)` to create a new `Booked` cleaning job copying `client_id`, `property_id`, `contact_id`, `est_hours`, `rate`, `pets`, `description`, `cleaning_job_cleaning_types`, and (if recurring) `recurring_cleaning_jobs` (`series_id`, `recurring_type_id`, and extended `effective_period` on the new row only), with cleaners unassigned (`cleaners_needed = 1`).
- **One-time reschedule & cancellation reason:**
  - `public.cleaning_jobs.cancellation_reason` (`text null`, max 500 chars, trimmed to `null` when blank) records why a job was cancelled (matching `invoices.void_reason` in `0078_invoices_billing.sql`). It can only be set at the time a job moves into `Cancelled`, is frozen afterwards, and is **not** copied to the new replacement job on reschedule.
  - `public.cleaning_jobs.rescheduled_to_job_id` (`uuid null references public.cleaning_jobs (id) on delete set null`, unique partial index where not null) records the replacement job ID on the cancelled source row.
  - A cancelled job can be rescheduled at most once (`rescheduled_to_job_id is null`); attempting a second reschedule raises `23505`.
  - The database trigger `cleaning_jobs_enforce_cancelled_rules` allows updating a `Cancelled` job **only** to set `rescheduled_to_job_id` from `NULL` to non-null when transaction-local `app.rescheduling_job_id` matches `old.id::text` and all other columns remain unchanged.
- **Cancel confirmation modal (`CancelJobModal`):**
  - Transitioning a job to `Cancelled` from either `CleaningJobStatusSelect` (List) or `CleaningJobEdit` opens `CancelJobModal` (modeled after `VoidInvoiceModal.tsx`) warning that cancelling is permanent and offering an optional `Reason` input (max 500 chars) before calling `set_cleaning_job_status` / `update_cleaning_job`.
- **Allowed transitions into `Cancelled`:**
  - Only `Booked` (`...0001`), `Confirmed` (`...0002`), and `In Progress` (`...0003`) jobs may transition to `Cancelled` (`...0005`). `Done` jobs cannot be moved to `Cancelled`. New jobs cannot be inserted directly as `Cancelled`.
- **Full immutability on `Cancelled` jobs:**
  - Triggers block `UPDATE`/`DELETE` on cancelled `cleaning_jobs` and `INSERT`/`UPDATE`/`DELETE` on child tables (`cleaning_job_assignments`, `cleaning_job_cleaning_types`, `cleaning_job_areas`, `cleaning_job_items`, `cleaning_feedbacks`, `recurring_cleaning_jobs`), plus `INSERT`/`UPDATE` on `invoice_cleaning_jobs`.
  - All cleaning job mutation RPCs (`set_cleaning_job_status`, `update_cleaning_job`, `set_cleaning_job_cleaners`, `set_cleaning_job_cleaning_types`, `set_cleaning_job_recurring_settings`, `schedule_next_cleaning_job`) also reject cancelled jobs explicitly with plain-English `22023` errors so UI error banners/toasts display clear messages.
- **Cleaner capacity hours (`get_cleaners_hours`):**
  - Exclude `'10000000-0000-0000-0000-000000000005'` (`Cancelled`) so cancelled jobs never count toward cleaner utilization and `hours_by_status` keeps its `{ Booked, Confirmed, In Progress, Done }` keys.
- **Reschedule schedule validation:**
  - `reschedule_cancelled_cleaning_job` rejects `p_schedule is null` or `p_schedule < now()`, and allows rescheduling to an earlier future date than the original cancelled `schedule`.
- **StatusStepper & UI locking:**
  - The `Cancelled` step only appears in `StatusStepper` (`buildJobLifecycleSteps`) when the cleaning job has been cancelled; for all non-cancelled jobs (`Booked`, `Confirmed`, `In Progress`, `Done`), it is completely hidden.
  - When a job is `Cancelled`, `buildJobLifecycleSteps` displays the steps reached prior to cancellation (`finish`, with timestamps from `cleaning_job_updates`) followed by a `Cancelled` step (`error`, with the cancellation date), omitting `Done` and invoice payment steps.
  - Cancelled jobs disable inline editing in `CleaningJobList`, hide `Edit`/`Set recurring`/`Duplicate recurring clean`/`Add feedback` in `CleaningJobShow`, disable the form and Save button in `CleaningJobEdit`, and show **Reschedule** (or **View rescheduled job** once `rescheduled_to_job_id` is set).
- **Seed data (`T3C-S124`):**
  - Keep `supabase/seeds/13_cleaning_jobs.sql`'s 44 rows untouched so `refresh-seed-dates.mjs` and its tests stay intact.
  - Add an idempotent `supabase/seeds/29_cancelled_cleaning_jobs.sql` (registered at the end of `supabase/config.jsonc` `seed.sql_paths`) that seeds 2 `Cancelled` jobs (`e3000000-...0901`, `e3000000-...0902`) plus 1 replacement `Booked` job (`e3000000-...0903` linked via `...0902.rescheduled_to_job_id`), populates their `cleaning_job_cleaning_types`, `cleaning_job_areas`, and `cleaning_job_updates` rows before cancelling, and updates `seed_cleaning_jobs.test.sql` (`44 -> 47`), `seed_cleaning_job_areas_items.test.sql` (`195 -> 207`), `e2e/cleaning-jobs.spec.ts` (`lifeCycle` descending top status -> `'Cancelled'`, plus a `Cancelled` filter check), and the 6 pgTAP `e3000000%` cleanup blocks.

### Open questions (do not block)

- None.

## Out of scope

- Allowing `Done` jobs to be cancelled, or voiding linked invoices during cancellation.
- Storing cancellation reason on `cleaning_job_updates` (stored on `cleaning_jobs.cancellation_reason`).
- Protecting `public.cleaning_statuses` rows from edit/delete on the Cleaning Statuses admin screen (`src/features/cleaning-statuses/`).
- Modifying `13_cleaning_jobs.sql` row count or `.agents/skills/refresh-seed-dates/`.

---

## Steps

Working directory for every command: the repo root (`dispatch-tracker`).

### Phase 1: Database migration, seed, pgTAP tests, and generated types

#### Step 0. Branch and baseline check

```bash
git status --short && git switch -c feat/T3C-B122-F123-S124-Cancelled-Status-And-Reschedule main && pnpm db:start && ls supabase/migrations/ | tail -n 3 && ls docs/architecture/ | tail -n 3
```

**Gate:** `git branch --show-current`
**Expect:** `feat/T3C-B122-F123-S124-Cancelled-Status-And-Reschedule`, `0100_invoices_updates_and_partially_paid.sql` is last in `supabase/migrations/`, and `0027-Cleaning-Job-And-Invoice-Status-Updates.md` is last in `docs/architecture/`. If `git status --short` shows unexpected changes outside the pre-existing files listed at the top, **stop and report**.

#### Step 1. Update `supabase/seeds/04_cleaning_statuses.sql`

Edit `supabase/seeds/04_cleaning_statuses.sql`:

Find:
```sql
insert into public.cleaning_statuses (id, name, color_motif, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'Booked', 'blue', 1),
  ('10000000-0000-0000-0000-000000000002', 'Confirmed', 'cyan', 2),
  ('10000000-0000-0000-0000-000000000003', 'In Progress', 'orange', 3),
  ('10000000-0000-0000-0000-000000000004', 'Done', 'green', 4)
on conflict (id) do update set color_motif = excluded.color_motif, sort_order = excluded.sort_order;
```

Replace with:
```sql
insert into public.cleaning_statuses (id, name, color_motif, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'Booked', 'blue', 1),
  ('10000000-0000-0000-0000-000000000002', 'Confirmed', 'cyan', 2),
  ('10000000-0000-0000-0000-000000000003', 'In Progress', 'orange', 3),
  ('10000000-0000-0000-0000-000000000004', 'Done', 'green', 4),
  ('10000000-0000-0000-0000-000000000005', 'Cancelled', 'red', 5)
on conflict (id) do update
  set name        = excluded.name,
      color_motif = excluded.color_motif,
      sort_order  = excluded.sort_order;
```

#### Step 2. Create `supabase/migrations/0101_cancelled_cleaning_status_and_reschedule.sql`

Create `supabase/migrations/0101_cancelled_cleaning_status_and_reschedule.sql` with exactly this content:

```sql
-- 0101_cancelled_cleaning_status_and_reschedule: add Cancelled cleaning status (...0005),
-- enforce transition and immutability rules across cleaning_jobs, child tables, and RPCs,
-- exclude Cancelled from get_cleaners_hours, add rescheduled_to_job_id, and add
-- reschedule_cancelled_cleaning_job (T3C-B122).

-- 1. Reference status row (runs on both local and hosted databases).
insert into public.cleaning_statuses (id, name, color_motif, sort_order) values
  ('10000000-0000-0000-0000-000000000005', 'Cancelled', 'red', 5)
on conflict (id) do update
  set name        = excluded.name,
      color_motif = excluded.color_motif,
      sort_order  = excluded.sort_order;

-- 2. Traceability and cancellation reason columns on cleaning_jobs.
alter table public.cleaning_jobs
  add column cancellation_reason   text null check (cancellation_reason is null or char_length(cancellation_reason) <= 500),
  add column rescheduled_to_job_id uuid null references public.cleaning_jobs (id) on delete set null,
  add constraint cleaning_jobs_rescheduled_to_not_self
    check (rescheduled_to_job_id is null or rescheduled_to_job_id <> id);

create unique index cleaning_jobs_rescheduled_to_job_id_uidx
  on public.cleaning_jobs (rescheduled_to_job_id)
  where rescheduled_to_job_id is not null;

-- 3. Trigger rules on public.cleaning_jobs:
--    - New jobs cannot start Cancelled, with cancellation_reason, or with rescheduled_to_job_id set.
--    - Cancelled jobs cannot be deleted or modified, except setting rescheduled_to_job_id once
--      from NULL via reschedule_cancelled_cleaning_job (app.rescheduling_job_id).
--    - Only Booked, Confirmed, or In Progress jobs can transition to Cancelled; non-cancelled jobs
--      cannot hold a cancellation_reason.
create function public.cleaning_jobs_enforce_cancelled_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_booked_id    constant uuid := '10000000-0000-0000-0000-000000000001';
  v_confirmed_id constant uuid := '10000000-0000-0000-0000-000000000002';
  v_in_prog_id   constant uuid := '10000000-0000-0000-0000-000000000003';
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
begin
  if tg_op = 'INSERT' then
    if new.cleaning_status_id = v_cancelled_id then
      raise exception 'A new cleaning job cannot be created as Cancelled'
        using errcode = '22023';
    end if;
    if new.cancellation_reason is not null then
      raise exception 'Only cancelled cleaning jobs can have a cancellation reason'
        using errcode = 'restrict_violation';
    end if;
    if new.rescheduled_to_job_id is not null then
      raise exception 'rescheduled_to_job_id cannot be set when creating a cleaning job'
        using errcode = 'restrict_violation';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.cleaning_status_id = v_cancelled_id then
      raise exception 'Cancelled cleaning jobs cannot be deleted'
        using errcode = 'restrict_violation';
    end if;
    return old;
  end if;

  -- UPDATE
  if old.cleaning_status_id = v_cancelled_id then
    if coalesce(current_setting('app.rescheduling_job_id', true), '') = old.id::text
       and old.rescheduled_to_job_id is null
       and new.rescheduled_to_job_id is not null
       and (to_jsonb(new) - 'rescheduled_to_job_id') is not distinct from (to_jsonb(old) - 'rescheduled_to_job_id') then
      return new;
    end if;
    raise exception 'Cancelled cleaning jobs cannot be modified'
      using errcode = 'restrict_violation';
  end if;

  if new.rescheduled_to_job_id is distinct from old.rescheduled_to_job_id then
    raise exception 'Only cancelled cleaning jobs can be rescheduled'
      using errcode = 'restrict_violation';
  end if;

  if new.cleaning_status_id <> v_cancelled_id and new.cancellation_reason is not null then
    raise exception 'Only cancelled cleaning jobs can have a cancellation reason'
      using errcode = 'restrict_violation';
  end if;

  if new.cleaning_status_id = v_cancelled_id
     and old.cleaning_status_id not in (v_booked_id, v_confirmed_id, v_in_prog_id) then
    raise exception 'Only Booked, Confirmed, or In Progress cleaning jobs can be cancelled'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger cleaning_jobs_enforce_cancelled_rules
  before insert or update or delete on public.cleaning_jobs
  for each row execute function public.cleaning_jobs_enforce_cancelled_rules();

-- 4. Block child-table writes on Cancelled cleaning jobs.
create function public.cleaning_job_children_block_cancelled()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_job_id       uuid;
  v_status_id    uuid;
begin
  if tg_op = 'DELETE' then
    v_job_id := old.cleaning_job_id;
  else
    v_job_id := new.cleaning_job_id;
  end if;

  select j.cleaning_status_id
    into v_status_id
    from public.cleaning_jobs j
   where j.id = v_job_id;

  if v_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified'
      using errcode = 'restrict_violation';
  end if;

  if tg_op = 'UPDATE' and new.cleaning_job_id is distinct from old.cleaning_job_id then
    select j.cleaning_status_id
      into v_status_id
      from public.cleaning_jobs j
     where j.id = old.cleaning_job_id;
    if v_status_id = v_cancelled_id then
      raise exception 'Cancelled cleaning jobs cannot be modified'
        using errcode = 'restrict_violation';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger cleaning_job_assignments_block_cancelled
  before insert or update or delete on public.cleaning_job_assignments
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger cleaning_job_cleaning_types_block_cancelled
  before insert or update or delete on public.cleaning_job_cleaning_types
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger cleaning_job_areas_block_cancelled
  before insert or update or delete on public.cleaning_job_areas
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger cleaning_job_items_block_cancelled
  before insert or update or delete on public.cleaning_job_items
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger cleaning_feedbacks_block_cancelled
  before insert or update or delete on public.cleaning_feedbacks
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger recurring_cleaning_jobs_block_cancelled
  before insert or update or delete on public.recurring_cleaning_jobs
  for each row execute function public.cleaning_job_children_block_cancelled();

create trigger invoice_cleaning_jobs_block_cancelled
  before insert or update on public.invoice_cleaning_jobs
  for each row execute function public.cleaning_job_children_block_cancelled();

-- 5. Update existing mutation RPCs with explicit 22023 messages for Cancelled rules.
drop function if exists public.set_cleaning_job_status(uuid, uuid, uuid);

create function public.set_cleaning_job_status(
  p_job_id              uuid,
  p_expected_status_id  uuid,
  p_new_status_id       uuid,
  p_cancellation_reason text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_booked_id         constant uuid := '10000000-0000-0000-0000-000000000001';
  v_confirmed_id      constant uuid := '10000000-0000-0000-0000-000000000002';
  v_in_prog_id        constant uuid := '10000000-0000-0000-0000-000000000003';
  v_cancelled_id      constant uuid := '10000000-0000-0000-0000-000000000005';
  v_current_status_id uuid;
  v_reason            text;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;
  if not exists (select 1 from public.cleaning_statuses where id = p_new_status_id) then
    raise exception 'That status does not exist' using errcode = '23503';
  end if;

  v_reason := nullif(trim(coalesce(p_cancellation_reason, '')), '');
  if char_length(coalesce(v_reason, '')) > 500 then
    raise exception 'Cancellation reason can be at most 500 characters' using errcode = '22023';
  end if;
  if p_new_status_id <> v_cancelled_id and v_reason is not null then
    raise exception 'Only cancelled cleaning jobs can have a cancellation reason' using errcode = '22023';
  end if;

  select j.cleaning_status_id
    into v_current_status_id
    from public.cleaning_jobs j
   where j.id = p_job_id
     for update of j;
  if not found or v_current_status_id is distinct from p_expected_status_id then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  if v_current_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified' using errcode = '22023';
  end if;

  if p_new_status_id = v_cancelled_id
     and v_current_status_id not in (v_booked_id, v_confirmed_id, v_in_prog_id) then
    raise exception 'Only Booked, Confirmed, or In Progress cleaning jobs can be cancelled' using errcode = '22023';
  end if;

  update public.cleaning_jobs
     set cleaning_status_id  = p_new_status_id,
         cancellation_reason = case when p_new_status_id = v_cancelled_id then v_reason else null end
   where id = p_job_id
     and cleaning_status_id = p_expected_status_id;
end;
$$;

revoke execute on function public.set_cleaning_job_status(uuid, uuid, uuid, text) from public, anon;
grant  execute on function public.set_cleaning_job_status(uuid, uuid, uuid, text) to authenticated;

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
  v_status_id         uuid;
  v_schedule          timestamptz;
  v_est_hours         numeric;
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

  select j.client_id, cl.company_id, j.cleaning_status_id
    into v_client_id, v_company_id, v_current_status_id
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
  v_est_hours         := nullif(p_payload ->> 'est_hours', '')::numeric;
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
         est_hours          = v_est_hours::integer,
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

create or replace function public.set_cleaning_job_cleaners(
  p_job_id               uuid,
  p_expected_cleaner_ids uuid[],
  p_cleaner_ids          uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_company_id   uuid;
  v_status_id    uuid;
  v_new_ids      uuid[];
  v_found        integer;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;

  select c.company_id, j.cleaning_status_id
    into v_company_id, v_status_id
    from public.cleaning_jobs j
    join public.clients c on c.id = j.client_id
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
  if v_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified' using errcode = '22023';
  end if;

  if (select coalesce(array_agg(a.cleaner_id order by a.cleaner_id), '{}'::uuid[])
        from public.cleaning_job_assignments a where a.cleaning_job_id = p_job_id)
     is distinct from
     (select coalesce(array_agg(c order by c), '{}'::uuid[])
        from unnest(coalesce(p_expected_cleaner_ids, '{}'::uuid[])) as c) then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;

  select coalesce(array_agg(c), '{}'::uuid[])
    into v_new_ids
    from unnest(coalesce(p_cleaner_ids, '{}'::uuid[])) as c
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
     set cleaners_needed = greatest(1, cardinality(coalesce(p_cleaner_ids, '{}'::uuid[])))
   where id = p_job_id;

  delete from public.cleaning_job_assignments a
   where a.cleaning_job_id = p_job_id
     and not (a.cleaner_id = any(coalesce(p_cleaner_ids, '{}'::uuid[])));
  insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id)
    select p_job_id, cleaner_id from unnest(coalesce(p_cleaner_ids, '{}'::uuid[])) as cleaner_id
    on conflict (cleaning_job_id, cleaner_id) do nothing;
end;
$$;

create or replace function public.set_cleaning_job_cleaning_types(
  p_job_id            uuid,
  p_expected_type_ids uuid[],
  p_type_ids          uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_status_id    uuid;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;
  select j.cleaning_status_id
    into v_status_id
    from public.cleaning_jobs j
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
  if v_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified' using errcode = '22023';
  end if;
  if (select coalesce(array_agg(t.cleaning_type_id order by t.cleaning_type_id), '{}'::uuid[])
        from public.cleaning_job_cleaning_types t where t.cleaning_job_id = p_job_id)
     is distinct from
     (select coalesce(array_agg(c order by c), '{}'::uuid[])
        from unnest(coalesce(p_expected_type_ids, '{}'::uuid[])) as c) then
    raise exception 'That cleaning job was changed by someone else or no longer exists. Reload and try again.'
      using errcode = '40001';
  end if;
  if cardinality(coalesce(p_type_ids, '{}'::uuid[])) = 0 then
    raise exception 'Choose at least one cleaning type' using errcode = '22023';
  end if;
  if (select count(*) from public.cleaning_types where id = any(p_type_ids)) <> cardinality(p_type_ids) then
    raise exception 'A cleaning type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  delete from public.cleaning_job_cleaning_types t
   where t.cleaning_job_id = p_job_id and not (t.cleaning_type_id = any(p_type_ids));
  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
    select p_job_id, type_id from unnest(p_type_ids) as type_id
    on conflict (cleaning_job_id, cleaning_type_id) do nothing;
end;
$$;

create or replace function public.set_cleaning_job_recurring_settings(
  p_job_id            uuid,
  p_recurring_type_id uuid default null,
  p_effective_from    text default null,
  p_effective_to      text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cancelled_id     constant uuid := '10000000-0000-0000-0000-000000000005';
  v_status_id        uuid;
  v_effective_from   date;
  v_effective_to     date;
  v_effective_period daterange;
begin
  if not public.has_permission('cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change cleaning jobs' using errcode = '42501';
  end if;

  select j.cleaning_status_id
    into v_status_id
    from public.cleaning_jobs j
   where j.id = p_job_id
     for update of j;
  if not found then
    raise exception 'That cleaning job no longer exists' using errcode = '23503';
  end if;
  if v_status_id = v_cancelled_id then
    raise exception 'Cancelled cleaning jobs cannot be modified' using errcode = '22023';
  end if;

  v_effective_from := public.parse_iso_date_param(p_effective_from, 'Effective start date');
  v_effective_to   := public.parse_iso_date_param(p_effective_to, 'Effective end date');

  if p_recurring_type_id is null then
    if v_effective_from is not null or v_effective_to is not null then
      raise exception 'Choose a recurring type when setting an effective period' using errcode = '22023';
    end if;
    if exists (select 1 from public.recurring_cleaning_jobs where cleaning_job_id = p_job_id) then
      if not public.has_permission('recurring_cleaning_jobs', 'delete') then
        raise exception 'You do not have permission to remove recurring settings' using errcode = '42501';
      end if;
      delete from public.recurring_cleaning_jobs where cleaning_job_id = p_job_id;
    end if;
    return;
  end if;

  if not public.has_permission('recurring_cleaning_jobs', 'create')
     or not public.has_permission('recurring_cleaning_jobs', 'update') then
    raise exception 'You do not have permission to change recurring settings' using errcode = '42501';
  end if;

  if not exists (select 1 from public.recurring_types where id = p_recurring_type_id) then
    raise exception 'That recurring type is no longer available. Refresh the page and try again.'
      using errcode = '23503';
  end if;

  if v_effective_from is not null and v_effective_to is not null and v_effective_from > v_effective_to then
    raise exception 'Effective end date cannot be before the start date' using errcode = '22023';
  end if;

  v_effective_period := case
    when v_effective_from is null and v_effective_to is null then null
    when v_effective_from is not null and v_effective_to is null then daterange(v_effective_from, null, '[)')
    when v_effective_from is null and v_effective_to is not null then daterange(null, v_effective_to, '(]')
    else daterange(v_effective_from, v_effective_to, '[]')
  end;

  insert into public.recurring_cleaning_jobs (cleaning_job_id, recurring_type_id, effective_period)
  values (p_job_id, p_recurring_type_id, v_effective_period)
  on conflict (cleaning_job_id) do update
    set recurring_type_id = excluded.recurring_type_id,
        effective_period  = excluded.effective_period;
end;
$$;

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
    schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate, pets, description
  )
  values (
    p_schedule,
    v_src.client_id,
    v_src.property_id,
    v_src.contact_id,
    v_src.est_hours,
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

-- 6. New RPC: reschedule a Cancelled cleaning job once into a new Booked job (cleaners unassigned).
create function public.reschedule_cancelled_cleaning_job(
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
    schedule, client_id, property_id, contact_id, est_hours, cleaners_needed, rate, pets, description
  )
  values (
    p_schedule,
    v_src.client_id,
    v_src.property_id,
    v_src.contact_id,
    v_src.est_hours,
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

revoke execute on function public.reschedule_cancelled_cleaning_job(uuid, timestamptz, text) from public, anon;
grant  execute on function public.reschedule_cancelled_cleaning_job(uuid, timestamptz, text) to authenticated;

-- 7. Exclude Cancelled jobs from cleaner capacity hours and utilization.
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
      coalesce(sum(j.est_hours), 0)::integer as hours
    from public.cleaning_job_assignments a
    join public.cleaning_jobs j on j.id = a.cleaning_job_id
    join public.cleaning_statuses s on s.id = j.cleaning_status_id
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
      coalesce(sum(jhs.hours), 0)::integer as total_hours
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
        round((cst.total_hours::numeric * 100) / ah.hours, 2)
      )
    end as utilization
  from cleaner_status_totals cst
  left join active_hours ah on ah.cleaner_id = cst.cleaner_id
  order by cst.cleaner_id;
end;
$$;

-- 8. Return rescheduled_to_job_id in get_cleaning_jobs so the list knows whether a cancelled job was already rescheduled.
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
  if p_sort_by is null or p_sort_by not in ('schedule', 'client', 'status', 'cleaning_type', 'recurring_type', 'payment_status', 'rating', 'rate') then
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

#### Step 3. Update existing pgTAP tests that assert the old 4 statuses

1. Edit `supabase/tests/database/cleaning_statuses.test.sql`:

Find:
```sql
-- Seed (runs after db:reset): exactly the four statuses in order, and no duplicates on re-run.
-- Only check the seeded statuses by their fixed UUIDs (e2e tests may add other statuses).
select results_eq(
  $$select name from public.cleaning_statuses where id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000004') order by sort_order$$,
  $$values ('Booked'), ('Confirmed'), ('In Progress'), ('Done')$$,
  'seed creates the four statuses in life-cycle order'
);

insert into public.cleaning_statuses (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Booked'),
  ('10000000-0000-0000-0000-000000000002', 'Confirmed'),
  ('10000000-0000-0000-0000-000000000003', 'In Progress'),
  ('10000000-0000-0000-0000-000000000004', 'Done')
on conflict do nothing;

-- Only count the four seeded UUIDs (e2e may add other statuses).
select is(
  (select count(*) from public.cleaning_statuses where id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000004')),
  4::bigint,
  'seeding twice creates no duplicate statuses'
);
```

Replace with:
```sql
-- Seed (runs after db:reset): exactly the five statuses in order, and no duplicates on re-run.
-- Only check the seeded statuses by their fixed UUIDs (e2e tests may add other statuses).
select results_eq(
  $$select name from public.cleaning_statuses where id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000005') order by sort_order$$,
  $$values ('Booked'), ('Confirmed'), ('In Progress'), ('Done'), ('Cancelled')$$,
  'seed creates the five statuses in life-cycle order'
);

insert into public.cleaning_statuses (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Booked'),
  ('10000000-0000-0000-0000-000000000002', 'Confirmed'),
  ('10000000-0000-0000-0000-000000000003', 'In Progress'),
  ('10000000-0000-0000-0000-000000000004', 'Done'),
  ('10000000-0000-0000-0000-000000000005', 'Cancelled')
on conflict do nothing;

-- Only count the five seeded UUIDs (e2e may add other statuses).
select is(
  (select count(*) from public.cleaning_statuses where id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000005')),
  5::bigint,
  'seeding twice creates no duplicate statuses'
);
```

2. Edit `supabase/tests/database/color_motifs.test.sql`:

Find:
```sql
select results_eq(
  $$select name, color_motif from public.cleaning_statuses where id::text like '10000000-%' order by id$$,
  $$values ('Booked', 'blue'), ('Confirmed', 'cyan'), ('In Progress', 'orange'), ('Done', 'green')$$,
  'the seeded statuses are coloured by life-cycle stage'
);
```

Replace with:
```sql
select results_eq(
  $$select name, color_motif from public.cleaning_statuses where id::text like '10000000-%' order by id$$,
  $$values ('Booked', 'blue'), ('Confirmed', 'cyan'), ('In Progress', 'orange'), ('Done', 'green'), ('Cancelled', 'red')$$,
  'the seeded statuses are coloured by life-cycle stage'
);
```

3. Edit `supabase/tests/database/get_cleaning_jobs_status_sort.test.sql`:

Find:
```sql
-- plus one status added "by an admin", which keeps the default sort_order 1000:
--   Cancelled   c7000000-0000-0000-0000-000000000001
-- Jobs, newest first:
--   J1 now()         Booked
--   J2 1 day ago     Booked
--   J3 2 days ago    Confirmed
--   J4 3 days ago    In Progress
--   J5 4 days ago    Done
--   J6 5 days ago    Cancelled
insert into public.cleaning_statuses (id, name) values ('c7000000-0000-0000-0000-000000000001', 'Cancelled');
```

Replace with:
```sql
-- plus one status added "by an admin", which keeps the default sort_order 1000:
--   Archived    c7000000-0000-0000-0000-000000000001
-- Jobs, newest first:
--   J1 now()         Booked
--   J2 1 day ago     Booked
--   J3 2 days ago    Confirmed
--   J4 3 days ago    In Progress
--   J5 4 days ago    Done
--   J6 5 days ago    Archived
insert into public.cleaning_statuses (id, name) values ('c7000000-0000-0000-0000-000000000001', 'Archived');
```

4. Edit `supabase/tests/database/get_cleaners_hours.test.sql` to add an assertion that `Cancelled` jobs are excluded from `hours_by_status` and `utilization`:

Find:
```sql
select plan(12);
```

Replace with:
```sql
select plan(13);
```

Find:
```sql
reset role;

select * from finish();
rollback;
```

Replace with:
```sql
reset role;

-- 13: Cancelled jobs do not count toward cleaner utilization or appear in hours_by_status.
insert into public.cleaning_jobs (id, schedule, client_id, property_id, cleaning_status_id, est_hours, cleaners_needed, rate) values
  ('c3000000-0000-0000-0000-000000000098', '2099-01-08 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 10, 1, 100);
insert into public.cleaning_job_assignments (cleaner_id, cleaning_job_id) values
  ('c2000000-0000-0000-0000-000000000091', 'c3000000-0000-0000-0000-000000000098');
update public.cleaning_jobs
   set cleaning_status_id = '10000000-0000-0000-0000-000000000005'
 where id = 'c3000000-0000-0000-0000-000000000098';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select results_eq(
  $$select cleaner_id, hours_by_status, utilization
      from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')
     where cleaner_id = 'c2000000-0000-0000-0000-000000000091'$$,
  $$values
    ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 6, "Confirmed": 4, "In Progress": 0, "Done": 0}'::jsonb, 25.00::numeric)$$,
  'cancelled jobs are excluded from cleaner hours and utilization'
);
reset role;

select * from finish();
rollback;
```

#### Step 4. Create `supabase/tests/database/cancelled_cleaning_job.test.sql`

Create `supabase/tests/database/cancelled_cleaning_job.test.sql` with exactly this content:

```sql
-- pgTAP: Cancelled cleaning status rules, immutability, and reschedule_cancelled_cleaning_job (T3C-B122).
-- Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-00000000000c';

insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Cancel Co');
insert into public.clients (id, company_id, name) values
  ('d1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Cancel Client');
insert into public.contacts (id, client_id, first_name, last_name, contact_no) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'Kim', 'One', '780-555-0101');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Cancel Prop Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Edmonton', 'AB', 'T5J 0N3', 'CA');
insert into public.cleaning_types (id, name) values
  ('c7000000-0000-0000-0000-000000000001', 'Cancel Type A');
insert into public.cleaners (id, first_name, last_name) values
  ('e1000000-0000-0000-0000-00000000000a', 'Amy', 'Cleaner');
insert into public.company_cleaners (cleaner_id, company_id) values
  ('e1000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001');

-- 1. Creating a job directly as Cancelled is refused.
select throws_ok(
  $$insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, cleaning_status_id, est_hours, cleaners_needed, rate)
    values ('f0000000-0000-0000-0000-000000000099', now() + interval '5 days', 'd1000000-0000-0000-0000-000000000001',
            'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
            '10000000-0000-0000-0000-000000000005', 2, 1, 100)$$,
  '22023', null, 'a new job cannot start in Cancelled status'
);

-- Seed 4 jobs:
-- f...01: Booked (with cleaner, type, recurring)
-- f...02: Confirmed
-- f...03: In Progress
-- f...04: Done
insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, cleaning_status_id, est_hours, cleaners_needed, rate, pets, description) values
  ('f0000000-0000-0000-0000-000000000001', now() + interval '7 days', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001', 3, 1, 150, 'One dog', 'Side gate'),
  ('f0000000-0000-0000-0000-000000000002', now() + interval '8 days', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000002', 2, 1, 100, null, null),
  ('f0000000-0000-0000-0000-000000000003', now() + interval '9 days', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000003', 2, 1, 100, null, null),
  ('f0000000-0000-0000-0000-000000000004', now() - interval '2 days', 'd1000000-0000-0000-0000-000000000001',
   'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000004', 2, 1, 100, null, null);

insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id) values
  ('f0000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000002', 'c7000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000003', 'c7000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000004', 'c7000000-0000-0000-0000-000000000001');
insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id) values
  ('f0000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-00000000000a');
insert into public.recurring_cleaning_jobs (cleaning_job_id, series_id, recurring_type_id, effective_period) values
  ('f0000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000002', daterange('2026-01-01', '2026-12-31', '[]'));

-- 2-3. anon & User cannot execute reschedule_cancelled_cleaning_job.
set local role anon;
select throws_ok(
  $$select public.reschedule_cancelled_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '10 days')$$,
  '42501', null, 'anon cannot execute reschedule_cancelled_cleaning_job'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select throws_ok(
  $$select public.reschedule_cancelled_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '10 days')$$,
  '42501', null, 'User cannot execute reschedule_cancelled_cleaning_job'
);
reset role;

-- Carol (Admin) tests transitions, locks, and reschedule.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);

-- 4. Done cannot move to Cancelled.
select throws_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000004',
      '10000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000005')$$,
  '22023', null, 'Done job cannot move to Cancelled'
);

-- 5. Cannot reschedule a non-cancelled job.
select throws_ok(
  $$select public.reschedule_cancelled_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '10 days')$$,
  '22023', null, 'non-cancelled job cannot be rescheduled'
);

-- 6-8. Booked, Confirmed, and In Progress can all move to Cancelled.
select lives_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000005')$$,
  'Booked job can move to Cancelled'
);
select lives_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000002',
      '10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000005',
      '  Client travelling  ')$$,
  'Confirmed job can move to Cancelled with trimmed cancellation_reason'
);
select lives_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000003',
      '10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000005')$$,
  'In Progress job can move to Cancelled'
);

-- 9-16. Cancelled job is locked across RPCs and direct writes.
select throws_ok(
  $$select public.set_cleaning_job_status('f0000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001')$$,
  '22023', null, 'Cancelled job cannot change status'
);
select throws_ok(
  $$select public.update_cleaning_job('f0000000-0000-0000-0000-000000000001', jsonb_build_object(
      'schedule', now() + interval '10 days',
      'cleaning_status_id', '10000000-0000-0000-0000-000000000005',
      'cleaning_type_ids', jsonb_build_array('c7000000-0000-0000-0000-000000000001'),
      'est_hours', 3, 'rate', 150, 'notes', 'changed', 'pets', null,
      'cleaner_ids', jsonb_build_array(),
      'contact_id', 'd2000000-0000-0000-0000-000000000001',
      'property_id', 'c6000000-0000-0000-0000-000000000001'))$$,
  '22023', null, 'Cancelled job cannot be saved via update_cleaning_job'
);
select throws_ok(
  $$select public.set_cleaning_job_cleaners('f0000000-0000-0000-0000-000000000001',
      array['e1000000-0000-0000-0000-00000000000a']::uuid[], '{}'::uuid[])$$,
  '22023', null, 'Cancelled job cleaners cannot be modified'
);
select throws_ok(
  $$select public.set_cleaning_job_cleaning_types('f0000000-0000-0000-0000-000000000001',
      array['c7000000-0000-0000-0000-000000000001']::uuid[],
      array['c7000000-0000-0000-0000-000000000001']::uuid[])$$,
  '22023', null, 'Cancelled job cleaning types cannot be modified'
);
select throws_ok(
  $$select public.set_cleaning_job_recurring_settings('f0000000-0000-0000-0000-000000000001', null)$$,
  '22023', null, 'Cancelled job recurring settings cannot be modified'
);
select throws_ok(
  $$select public.schedule_next_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '14 days')$$,
  '22023', null, 'Cancelled job cannot use schedule_next_cleaning_job'
);
select throws_ok(
  $$insert into public.cleaning_feedbacks (cleaning_job_id, rating, feedback)
    values ('f0000000-0000-0000-0000-000000000001', 5, 'Should fail')$$,
  '23001', null, 'Cancelled job cannot receive feedback'
);
select throws_ok(
  $$delete from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001'$$,
  '23001', null, 'Cancelled job cannot be deleted'
);

-- 17. Direct UPDATE on cancelled job (even trying to set rescheduled_to_job_id manually) is refused.
select throws_ok(
  $$update public.cleaning_jobs set description = 'hacked' where id = 'f0000000-0000-0000-0000-000000000001'$$,
  '23001', null, 'direct update on Cancelled job is refused'
);

-- 18. Past schedule is refused by reschedule_cancelled_cleaning_job.
select throws_ok(
  $$select public.reschedule_cancelled_cleaning_job('f0000000-0000-0000-0000-000000000001', now() - interval '1 hour')$$,
  '22023', null, 'reschedule rejects past date'
);

-- 19-23. Rescheduling an earlier future date (e.g. +3 days < original +7 days) succeeds once, copies fields/types/recurring, clears cleaners, links rescheduled_to_job_id.
select set_config(
  'test.rescheduled_id',
  public.reschedule_cancelled_cleaning_job(
    'f0000000-0000-0000-0000-000000000001',
    now() + interval '3 days',
    'UTC'
  )::text,
  true
);

select is(
  (select cleaning_status_id from public.cleaning_jobs where id = current_setting('test.rescheduled_id')::uuid),
  '10000000-0000-0000-0000-000000000001'::uuid,
  'rescheduled job starts in Booked status'
);
select results_eq(
  $$select client_id, property_id, contact_id, est_hours, cleaners_needed, rate, pets, description
      from public.cleaning_jobs where id = current_setting('test.rescheduled_id')::uuid$$,
  $$values ('d1000000-0000-0000-0000-000000000001'::uuid, 'c6000000-0000-0000-0000-000000000001'::uuid,
            'd2000000-0000-0000-0000-000000000001'::uuid, 3, 1, 150.00::numeric, 'One dog'::text, 'Side gate'::text)$$,
  'rescheduled job copies job details with cleaners_needed = 1'
);
select is(
  (select count(*) from public.cleaning_job_assignments where cleaning_job_id = current_setting('test.rescheduled_id')::uuid),
  0::bigint,
  'rescheduled job leaves cleaners unassigned'
);
select results_eq(
  $$select series_id, recurring_type_id from public.recurring_cleaning_jobs where cleaning_job_id = current_setting('test.rescheduled_id')::uuid$$,
  $$values ('90000000-0000-0000-0000-000000000001'::uuid, '40000000-0000-0000-0000-000000000002'::uuid)$$,
  'rescheduled job preserves recurring series and cadence'
);
select is(
  (select rescheduled_to_job_id from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000001'),
  current_setting('test.rescheduled_id')::uuid,
  'source cancelled job records rescheduled_to_job_id'
);

-- 24. A second reschedule on the same cancelled job is refused.
select throws_ok(
  $$select public.reschedule_cancelled_cleaning_job('f0000000-0000-0000-0000-000000000001', now() + interval '12 days')$$,
  '23505', null, 'cancelled job can only be rescheduled once'
);

-- 25-27. cancellation_reason rules: rejected on non-cancelled INSERT, trimmed when cancelling, null on rescheduled job.
select throws_ok(
  $$insert into public.cleaning_jobs (id, schedule, client_id, property_id, contact_id, cleaning_status_id, est_hours, cleaners_needed, rate, cancellation_reason)
    values ('f0000000-0000-0000-0000-000000000098', now() + interval '6 days', 'd1000000-0000-0000-0000-000000000001',
            'c6000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000001',
            '10000000-0000-0000-0000-000000000001', 2, 1, 100, 'Should fail')$$,
  '22023', null, 'cancellation_reason cannot be set on a non-cancelled job'
);
select is(
  (select cancellation_reason from public.cleaning_jobs where id = 'f0000000-0000-0000-0000-000000000002'),
  'Client travelling',
  'set_cleaning_job_status stores trimmed cancellation_reason when cancelling'
);
select is(
  (select cancellation_reason from public.cleaning_jobs where id = current_setting('test.rescheduled_id')::uuid),
  null::text,
  'rescheduled replacement job clears cancellation_reason'
);

reset role;

select * from finish();
rollback;
```

#### Step 4b. Seed sample `Cancelled` cleaning jobs (`T3C-S124`) and update seed/cleanup pgTAP tests

1. Create `supabase/seeds/29_cancelled_cleaning_jobs.sql` with exactly this content:

```sql
-- Local development seed: sample Cancelled cleaning jobs (one un-rescheduled, one rescheduled to
-- a replacement Booked job) for T3C-S124. NEVER run against a hosted project.
-- Needs 01_users.sql, 03_cleaning_types.sql, 04_cleaning_statuses.sql, 06_areas.sql,
-- 08_clients.sql, 09_contacts.sql, 12_properties.sql, 27_cleaning_job_updates.sql.
-- Safe to run more than once.

do $$
declare
  c_booked      constant uuid := '10000000-0000-0000-0000-000000000001';
  c_confirmed   constant uuid := '10000000-0000-0000-0000-000000000002';
  c_cancelled   constant uuid := '10000000-0000-0000-0000-000000000005';
  c_admin       constant uuid := '11111111-1111-1111-1111-111111111111';
  c_job_1       constant uuid := 'e3000000-0000-0000-0000-000000000901';
  c_job_2       constant uuid := 'e3000000-0000-0000-0000-000000000902';
  c_job_3       constant uuid := 'e3000000-0000-0000-0000-000000000903';
  c_client_4    constant uuid := 'e1000000-0000-0000-0000-000000000004';
  c_client_7    constant uuid := 'e1000000-0000-0000-0000-000000000007';
  c_prop_4      constant uuid := 'e2000000-0000-0000-0000-000000000004';
  c_prop_7      constant uuid := 'e2000000-0000-0000-0000-000000000007';
  v_contact_4   uuid;
  v_contact_7   uuid;
  v_regular_id  uuid;
begin
  select id into v_contact_4 from public.contacts where client_id = c_client_4 order by id limit 1;
  select id into v_contact_7 from public.contacts where client_id = c_client_7 order by id limit 1;
  select id into v_regular_id from public.cleaning_types where name = 'Regular';

  -- Insert jobs initially in Booked status so child records and status history build cleanly.
  insert into public.cleaning_jobs (
    id, schedule, client_id, property_id, contact_id, cleaning_status_id,
    est_hours, cleaners_needed, rate, pets, description, created_at
  )
  values
    (
      c_job_1,
      '2026-12-28 09:00'::timestamp at time zone 'America/Edmonton',
      c_client_4, c_prop_4, v_contact_4, c_booked,
      4, 1, 140.00, null, '4 hr regular clean (client cancelled)',
      '2026-12-21 09:00'::timestamp at time zone 'America/Edmonton'
    ),
    (
      c_job_2,
      '2026-12-25 14:00'::timestamp at time zone 'America/Edmonton',
      c_client_7, c_prop_7, v_contact_7, c_booked,
      5, 1, 175.00, null, '5 hr regular clean (rescheduled to Jan)',
      '2026-12-18 14:00'::timestamp at time zone 'America/Edmonton'
    ),
    (
      c_job_3,
      '2027-01-12 10:00'::timestamp at time zone 'America/Edmonton',
      c_client_7, c_prop_7, v_contact_7, c_booked,
      5, 1, 175.00, null, '5 hr regular clean (rescheduled)',
      '2026-12-24 10:00'::timestamp at time zone 'America/Edmonton'
    )
  on conflict (id) do nothing;

  -- Attach Regular cleaning type and standard Regular areas before cancelling.
  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id)
  select j.id, v_regular_id
    from public.cleaning_jobs j
   where j.id in (c_job_1, c_job_2, c_job_3)
     and j.cleaning_status_id <> c_cancelled
  on conflict (cleaning_job_id, cleaning_type_id) do nothing;

  insert into public.cleaning_job_areas (cleaning_job_id, area_id, priority)
  select j.id, a.id, false
    from public.cleaning_jobs j
    join public.areas a on a.name in ('Kitchen', 'Bathroom', 'Living Area', 'Floor')
   where j.id in (c_job_1, c_job_2, c_job_3)
     and j.cleaning_status_id <> c_cancelled
  on conflict (cleaning_job_id, area_id) do nothing;

  -- Transition job 1 (Booked -> Cancelled) and job 2 (Booked -> Confirmed -> Cancelled) idempotently.
  if exists (select 1 from public.cleaning_jobs where id = c_job_1 and cleaning_status_id = c_booked) then
    update public.cleaning_jobs
       set cleaning_status_id = c_cancelled,
           cancellation_reason = 'Client out of town'
     where id = c_job_1;
  end if;

  if exists (select 1 from public.cleaning_jobs where id = c_job_2 and cleaning_status_id = c_booked) then
    update public.cleaning_jobs set cleaning_status_id = c_confirmed where id = c_job_2;
  end if;

  if exists (select 1 from public.cleaning_jobs where id = c_job_2 and cleaning_status_id = c_confirmed) then
    update public.cleaning_jobs
       set cleaning_status_id = c_cancelled,
           cancellation_reason = 'Requested reschedule to January'
     where id = c_job_2;
  end if;

  -- Link job 2 -> job 3 via rescheduled_to_job_id under the trigger session guard.
  if exists (
    select 1 from public.cleaning_jobs
     where id = c_job_2 and cleaning_status_id = c_cancelled and rescheduled_to_job_id is null
  ) then
    perform set_config('app.rescheduling_job_id', c_job_2::text, true);
    update public.cleaning_jobs
       set rescheduled_to_job_id = c_job_3
     where id = c_job_2;
    perform set_config('app.rescheduling_job_id', '', true);
  end if;

  -- Normalize seeded status history actor and timestamps for realistic stepper dates.
  update public.cleaning_job_updates
     set changed_by = c_admin
   where cleaning_job_id in (c_job_1, c_job_2, c_job_3)
     and changed_by is null;

  update public.cleaning_job_updates
     set created_at = '2026-12-24 11:00'::timestamp at time zone 'America/Edmonton'
   where cleaning_job_id = c_job_1 and new_status_id = c_cancelled;

  update public.cleaning_job_updates
     set created_at = '2026-12-19 10:00'::timestamp at time zone 'America/Edmonton'
   where cleaning_job_id = c_job_2 and new_status_id = c_confirmed;

  update public.cleaning_job_updates
     set created_at = '2026-12-24 09:30'::timestamp at time zone 'America/Edmonton'
   where cleaning_job_id = c_job_2 and new_status_id = c_cancelled;
end;
$$;
```

2. Edit `supabase/config.jsonc`:

Find:
```jsonc
        "./seeds/27_cleaning_job_updates.sql",
        "./seeds/28_invoices_updates.sql"
      ]
```

Replace with:
```jsonc
        "./seeds/27_cleaning_job_updates.sql",
        "./seeds/28_invoices_updates.sql",
        "./seeds/29_cancelled_cleaning_jobs.sql"
      ]
```

3. Edit `supabase/tests/database/seed_cleaning_jobs.test.sql`:

Find:
```sql
select plan(10);

select is(
  (select count(*) from public.cleaning_jobs where id::text like 'e3000000%'),
  44::bigint,
  'the seed has 44 cleaning jobs'
);
```

Replace with:
```sql
select plan(13);

select is(
  (select count(*) from public.cleaning_jobs where id::text like 'e3000000%'),
  47::bigint,
  'the seed has 47 cleaning jobs'
);
```

Find:
```sql
select is(
  (select max(total_count) from public.get_cleaning_jobs(p_page_size => 100, p_time_zone => 'America/Edmonton')),
  44::bigint,
  'get_cleaning_jobs counts every seeded job'
);
```

Replace with:
```sql
select is(
  (select max(total_count) from public.get_cleaning_jobs(p_page_size => 100, p_time_zone => 'America/Edmonton')),
  47::bigint,
  'get_cleaning_jobs counts every seeded job'
);
```

Find:
```sql
select is(
  (select count(*) from public.cleaning_jobs where id::text like 'e3000000%' and pets is not null),
  12::bigint,
  '12 demo jobs have pets'
);

select * from finish();
```

Replace with:
```sql
select is(
  (select count(*) from public.cleaning_jobs where id::text like 'e3000000%' and pets is not null),
  12::bigint,
  '12 demo jobs have pets'
);

select is(
  (select count(*) from public.cleaning_jobs j join public.cleaning_statuses s on s.id = j.cleaning_status_id
     where j.id::text like 'e3000000%' and s.name = 'Cancelled'),
  2::bigint,
  'seed creates 2 Cancelled cleaning jobs'
);

select is(
  (select rescheduled_to_job_id from public.cleaning_jobs where id = 'e3000000-0000-0000-0000-000000000902'),
  'e3000000-0000-0000-0000-000000000903'::uuid,
  'seeded rescheduled Cancelled job links to its Booked replacement'
);

select is(
  (select cancellation_reason from public.cleaning_jobs where id = 'e3000000-0000-0000-0000-000000000901'),
  'Client out of town',
  'seeded Cancelled job includes cancellation_reason'
);

select * from finish();
```

4. Edit `supabase/tests/database/seed_cleaning_job_areas_items.test.sql`:

Find:
```sql
select is(
  (select count(*) from public.cleaning_job_areas where cleaning_job_id::text like 'e3000000%'),
  195::bigint,
  'the seed has 195 job areas (193 from the cleaning types and 2 basements)'
);
```

Replace with:
```sql
select is(
  (select count(*) from public.cleaning_job_areas where cleaning_job_id::text like 'e3000000%'),
  207::bigint,
  'the seed has 207 job areas (205 from the cleaning types and 2 basements)'
);
```

5. Edit each of these 6 pgTAP test files (`supabase/tests/database/get_cleaning_jobs_date_range.test.sql`, `get_cleaning_jobs_status.test.sql`, `get_cleaning_jobs.test.sql`, `get_cleaning_jobs_status_sort.test.sql`, `properties.test.sql`, `remove_cleaner_company_keeps_jobs.test.sql`) so their `e3000000%` cleanup block temporarily disables `cleaning_jobs_enforce_cancelled_rules` when deleting seeded `Cancelled` rows inside the rollback transaction:

Find (in all 6 files):
```sql
alter table public.invoice_cleaning_jobs disable trigger invoice_cleaning_jobs_block_non_draft;
delete from public.invoice_cleaning_jobs where cleaning_job_id::text like 'e3000000%';
alter table public.invoice_cleaning_jobs enable trigger invoice_cleaning_jobs_block_non_draft;
delete from public.cleaning_jobs where id::text like 'e3000000%';
```

Replace with (in all 6 files):
```sql
alter table public.invoice_cleaning_jobs disable trigger invoice_cleaning_jobs_block_non_draft;
delete from public.invoice_cleaning_jobs where cleaning_job_id::text like 'e3000000%';
alter table public.invoice_cleaning_jobs enable trigger invoice_cleaning_jobs_block_non_draft;
alter table public.cleaning_jobs disable trigger cleaning_jobs_enforce_cancelled_rules;
delete from public.cleaning_jobs where id::text like 'e3000000%';
alter table public.cleaning_jobs enable trigger cleaning_jobs_enforce_cancelled_rules;
```

#### Step 5. Reset DB, regenerate TypeScript types, and run pgTAP

```bash
pnpm db:reset && pnpm test:db
```

**Gate:** `pnpm test:db`
**Expect:** All pgTAP tests pass with 0 failures (including `cancelled_cleaning_job.test.sql`, `cleaning_statuses.test.sql`, `color_motifs.test.sql`, `get_cleaners_hours.test.sql`, `get_cleaning_jobs_status_sort.test.sql`, `rbac.test.sql`, `rls.test.sql`), and `src/types/database.types.ts` includes `rescheduled_to_job_id` and `cancellation_reason` on `cleaning_jobs` and `reschedule_cancelled_cleaning_job` in `Functions`.

---

### Phase 2: Shared lifecycle stepper & cleaning-jobs data/helpers

#### Step 6. Update `src/types/db.ts`

Edit `src/types/db.ts` so `CleaningJobListRow` reflects the new `cancellation_reason` and `rescheduled_to_job_id` columns returned by `get_cleaning_jobs`:

Find:
```ts
  | 'payment_invoice_number'
  | 'payment_invoice_total'
  | 'payment_paid_amount'
> & {
```

Replace with:
```ts
  | 'payment_invoice_number'
  | 'payment_invoice_total'
  | 'payment_paid_amount'
  | 'cancellation_reason'
  | 'rescheduled_to_job_id'
> & {
```

Find:
```ts
  payment_invoice_total: number | null
  payment_paid_amount: number | null
  cleaners: { cleaner_id: string; full_name: string }[]
```

Replace with:
```ts
  payment_invoice_total: number | null
  payment_paid_amount: number | null
  cancellation_reason: string | null
  rescheduled_to_job_id: string | null
  cleaners: { cleaner_id: string; full_name: string }[]
```

#### Step 7. Update `src/shared/status-stepper/lifecycleStatus.ts` and `lifecycleStatus.test.ts` + `StatusStepper.test.tsx`

Edit `src/shared/status-stepper/lifecycleStatus.ts`:

Find:
```ts
export const BOOKED_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000001'
export const CONFIRMED_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000002'
export const IN_PROGRESS_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000003'
export const DONE_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000004'
```

Replace with:
```ts
export const BOOKED_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000001'
export const CONFIRMED_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000002'
export const IN_PROGRESS_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000003'
export const DONE_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000004'
export const CANCELLED_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000005'
```

Find:
```ts
export type LifecycleStepKey =
  | 'booked'
  | 'confirmed'
  | 'in_progress'
  | 'done'
  | 'awaiting_payment'
  | 'partially_paid'
  | 'fully_paid'
```

Replace with:
```ts
export type LifecycleStepKey =
  | 'booked'
  | 'confirmed'
  | 'in_progress'
  | 'done'
  | 'cancelled'
  | 'awaiting_payment'
  | 'partially_paid'
  | 'fully_paid'
```

Find:
```ts
export function buildJobLifecycleSteps({
  jobs,
  jobUpdates,
  invoice,
  invoiceUpdates = [],
  timeZone,
}: BuildLifecycleStepsInput): { current: number; steps: LifecycleStepView[] } {
  const jobIndices = jobs
    .map(resolveCleaningStepIndex)
    .filter((index): index is number => index !== null)
  const minJobStep = jobIndices.length > 0 ? Math.min(...jobIndices) : null
  const byJob = latestCleaningTimestampsByJob(jobUpdates)
  const invByStatus = latestInvoiceStatusTimestamps(invoiceUpdates)
```

Replace with:
```ts
function isCancelledJob(job: LifecycleJobSummary): boolean {
  return job.cleaning_status_id === CANCELLED_CLEANING_STATUS_ID || job.status_name === 'Cancelled'
}

export function buildJobLifecycleSteps({
  jobs,
  jobUpdates,
  invoice,
  invoiceUpdates = [],
  timeZone,
}: BuildLifecycleStepsInput): { current: number; steps: LifecycleStepView[] } {
  const byJob = latestCleaningTimestampsByJob(jobUpdates)
  const cancelledJob = jobs.find(isCancelledJob)

  if (cancelledJob) {
    const cancelUpdates = jobUpdates
      .filter(
        (row) =>
          row.cleaning_job_id === cancelledJob.id &&
          row.new_status_id === CANCELLED_CLEANING_STATUS_ID,
      )
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    const latestCancel = cancelUpdates[0]
    const priorFromUpdate = latestCancel?.old_status_id
      ? CLEANING_STEP_IDS.indexOf(
          latestCancel.old_status_id as (typeof CLEANING_STEP_IDS)[number],
        )
      : -1
    const recordedSteps = [...(byJob.get(cancelledJob.id)?.keys() ?? [])]
    const priorStepIndex =
      priorFromUpdate >= 0
        ? priorFromUpdate
        : recordedSteps.length > 0
          ? Math.max(...recordedSteps)
          : 0

    const steps: LifecycleStepView[] = BASE_CLEANING_STEPS.slice(0, priorStepIndex + 1).map(
      (step, index) => {
        const ts = byJob.get(cancelledJob.id)?.get(index)
        return {
          ...step,
          status: 'finish' as const,
          dateText: ts ? formatTimestampDate(ts, timeZone) : undefined,
        }
      },
    )
    steps.push({
      key: 'cancelled',
      title: 'Cancelled',
      status: 'error',
      dateText: latestCancel ? formatTimestampDate(latestCancel.created_at, timeZone) : undefined,
    })
    return { current: steps.length - 1, steps }
  }

  const jobIndices = jobs
    .map(resolveCleaningStepIndex)
    .filter((index): index is number => index !== null)
  const minJobStep = jobIndices.length > 0 ? Math.min(...jobIndices) : null
  const invByStatus = latestInvoiceStatusTimestamps(invoiceUpdates)
```

Edit `src/shared/status-stepper/lifecycleStatus.test.ts` (read lines 200-249 first if needed — anchor at the end of the file):

Find:
```ts
import {
  BOOKED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
  buildJobLifecycleSteps,
  pickActiveInvoice,
  type CleaningJobUpdateRecord,
  type InvoiceUpdateRecord,
} from '@/shared/status-stepper/lifecycleStatus'
```

Replace with:
```ts
import {
  BOOKED_CLEANING_STATUS_ID,
  CANCELLED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
  buildJobLifecycleSteps,
  pickActiveInvoice,
  type CleaningJobUpdateRecord,
  type InvoiceUpdateRecord,
} from '@/shared/status-stepper/lifecycleStatus'
```

Edit `src/shared/status-stepper/lifecycleStatus.test.ts`:

Find:
```ts
    expect(voided.steps[4]).toEqual({
      key: 'awaiting_payment',
      title: 'Awaiting Payment',
      status: 'error',
      dateText: 'Nov 17, 2026 (Voided)',
    })
  })
})
```

Replace with:
```ts
    expect(voided.steps[4]).toEqual({
      key: 'awaiting_payment',
      title: 'Awaiting Payment',
      status: 'error',
      dateText: 'Nov 17, 2026 (Voided)',
    })
  })

  it('shows completed cleaning steps up to cancellation and Cancelled error step', () => {
    const fromBooked = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: CANCELLED_CLEANING_STATUS_ID }],
      jobUpdates: [
        jobUpdate('j1', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z'),
        {
          id: 'j1-cancel',
          cleaning_job_id: 'j1',
          old_status_id: BOOKED_CLEANING_STATUS_ID,
          new_status_id: CANCELLED_CLEANING_STATUS_ID,
          changed_by: 'u1',
          created_at: '2026-12-02T16:00:00Z',
        },
      ],
      timeZone: 'UTC',
    })
    expect(fromBooked.current).toBe(1)
    expect(fromBooked.steps).toEqual([
      { key: 'booked', title: 'Booked', status: 'finish', dateText: 'Dec 1, 2026' },
      { key: 'cancelled', title: 'Cancelled', status: 'error', dateText: 'Dec 2, 2026' },
    ])

    const fromInProgress = buildJobLifecycleSteps({
      jobs: [{ id: 'j2', cleaning_status_id: CANCELLED_CLEANING_STATUS_ID }],
      jobUpdates: [
        jobUpdate('j2', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z'),
        jobUpdate('j2', CONFIRMED_CLEANING_STATUS_ID, '2026-12-02T16:00:00Z'),
        jobUpdate('j2', IN_PROGRESS_CLEANING_STATUS_ID, '2026-12-03T16:00:00Z'),
        {
          id: 'j2-cancel',
          cleaning_job_id: 'j2',
          old_status_id: IN_PROGRESS_CLEANING_STATUS_ID,
          new_status_id: CANCELLED_CLEANING_STATUS_ID,
          changed_by: 'u1',
          created_at: '2026-12-04T16:00:00Z',
        },
      ],
      timeZone: 'UTC',
    })
    expect(fromInProgress.current).toBe(3)
    expect(fromInProgress.steps).toEqual([
      { key: 'booked', title: 'Booked', status: 'finish', dateText: 'Dec 1, 2026' },
      { key: 'confirmed', title: 'Confirmed', status: 'finish', dateText: 'Dec 2, 2026' },
      { key: 'in_progress', title: 'In Progress', status: 'finish', dateText: 'Dec 3, 2026' },
      { key: 'cancelled', title: 'Cancelled', status: 'error', dateText: 'Dec 4, 2026' },
    ])

    const activeJob = buildJobLifecycleSteps({
      jobs: [{ id: 'j3', cleaning_status_id: BOOKED_CLEANING_STATUS_ID }],
      jobUpdates: [jobUpdate('j3', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z')],
      timeZone: 'UTC',
    })
    expect(activeJob.steps.some((step) => step.key === 'cancelled')).toBe(false)
  })
})
```

Edit `src/shared/status-stepper/StatusStepper.test.tsx`:

Find:
```ts
import {
  BOOKED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
} from '@/shared/status-stepper/lifecycleStatus'
```

Replace with:
```ts
import {
  BOOKED_CLEANING_STATUS_ID,
  CANCELLED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
} from '@/shared/status-stepper/lifecycleStatus'
```

Find:
```ts
  it('omits the outer Card wrapper when bare is true', () => {
    const { container } = render(
      <StatusStepper
        bare
        jobs={[{ id: 'j1', cleaning_status_id: BOOKED_CLEANING_STATUS_ID }]}
        jobUpdates={[]}
        invoiceUpdates={[]}
        timeZone="UTC"
      />,
    )

    expect(container.querySelector('.ant-card')).toBeNull()
    expect(screen.getByLabelText('Status progress')).toBeInTheDocument()
    expect(screen.getByText('Booked')).toBeInTheDocument()
    expect(screen.queryByText('Cancelled')).not.toBeInTheDocument()
  })
})
```

Replace with:
```ts
  it('omits the outer Card wrapper when bare is true', () => {
    const { container } = render(
      <StatusStepper
        bare
        jobs={[{ id: 'j1', cleaning_status_id: BOOKED_CLEANING_STATUS_ID }]}
        jobUpdates={[]}
        invoiceUpdates={[]}
        timeZone="UTC"
      />,
    )

    expect(container.querySelector('.ant-card')).toBeNull()
    expect(screen.getByLabelText('Status progress')).toBeInTheDocument()
    expect(screen.getByText('Booked')).toBeInTheDocument()
    expect(screen.queryByText('Cancelled')).not.toBeInTheDocument()
  })

  it('renders Cancelled step without payment steps for a cancelled job', () => {
    render(
      <StatusStepper
        jobs={[{ id: 'j1', cleaning_status_id: CANCELLED_CLEANING_STATUS_ID }]}
        jobUpdates={[
          {
            id: 'u1',
            cleaning_job_id: 'j1',
            old_status_id: null,
            new_status_id: BOOKED_CLEANING_STATUS_ID,
            changed_by: null,
            created_at: '2026-12-01T16:00:00Z',
          },
          {
            id: 'u2',
            cleaning_job_id: 'j1',
            old_status_id: BOOKED_CLEANING_STATUS_ID,
            new_status_id: CANCELLED_CLEANING_STATUS_ID,
            changed_by: null,
            created_at: '2026-12-02T16:00:00Z',
          },
        ]}
        invoiceUpdates={[]}
        timeZone="UTC"
      />,
    )

    expect(screen.getByText('Booked')).toBeInTheDocument()
    expect(screen.getByText('Cancelled')).toBeInTheDocument()
    expect(screen.getByText('Dec 2, 2026')).toBeInTheDocument()
    expect(screen.queryByText('Done')).not.toBeInTheDocument()
    expect(screen.queryByText('Awaiting Payment')).not.toBeInTheDocument()
  })
})
```

#### Step 8. Create `cleaningJobStatusRules`, `rescheduleCleaningJob`, and `useRescheduleCleaningJob` (with tests)

1. Create `src/features/cleaning-jobs/utils/cleaningJobStatusRules.ts`:

```ts
import {
  BOOKED_CLEANING_STATUS_ID,
  CANCELLED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
} from '@/shared/status-stepper/lifecycleStatus'

export interface JobStatusLike {
  cleaning_status_id?: string | null
  status_id?: string | null
  status_name?: string | null
}

/** True when the cleaning job is in the terminal Cancelled status. */
export function isJobCancelled(job: JobStatusLike | null | undefined): boolean {
  if (!job) return false
  return (
    job.cleaning_status_id === CANCELLED_CLEANING_STATUS_ID ||
    job.status_id === CANCELLED_CLEANING_STATUS_ID ||
    job.status_name === 'Cancelled'
  )
}

/** True when a job in the given current status may transition to Cancelled (Booked, Confirmed, or In Progress). */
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

2. Create `src/features/cleaning-jobs/utils/cleaningJobStatusRules.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  canTransitionToCancelled,
  isJobCancelled,
} from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
import {
  BOOKED_CLEANING_STATUS_ID,
  CANCELLED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
} from '@/shared/status-stepper/lifecycleStatus'

describe('isJobCancelled', () => {
  it('detects Cancelled by cleaning_status_id, status_id, or status_name', () => {
    expect(isJobCancelled({ cleaning_status_id: CANCELLED_CLEANING_STATUS_ID })).toBe(true)
    expect(isJobCancelled({ status_id: CANCELLED_CLEANING_STATUS_ID })).toBe(true)
    expect(isJobCancelled({ status_name: 'Cancelled' })).toBe(true)
  })

  it('returns false for non-cancelled or missing jobs', () => {
    expect(isJobCancelled(null)).toBe(false)
    expect(isJobCancelled({ cleaning_status_id: BOOKED_CLEANING_STATUS_ID })).toBe(false)
    expect(isJobCancelled({ status_name: 'Done' })).toBe(false)
  })
})

describe('canTransitionToCancelled', () => {
  it('allows Booked, Confirmed, and In Progress only', () => {
    expect(canTransitionToCancelled(BOOKED_CLEANING_STATUS_ID, 'Booked')).toBe(true)
    expect(canTransitionToCancelled(CONFIRMED_CLEANING_STATUS_ID, 'Confirmed')).toBe(true)
    expect(canTransitionToCancelled(IN_PROGRESS_CLEANING_STATUS_ID, 'In Progress')).toBe(true)
    expect(canTransitionToCancelled(DONE_CLEANING_STATUS_ID, 'Done')).toBe(false)
    expect(canTransitionToCancelled(CANCELLED_CLEANING_STATUS_ID, 'Cancelled')).toBe(false)
    expect(canTransitionToCancelled(null, null)).toBe(false)
  })
})
```

3. Create `src/features/cleaning-jobs/api/rescheduleCleaningJob.ts`:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

export interface RescheduleCleaningJobInput {
  sourceJobId: string
  schedule: string
  timeZone?: string
}

/**
 * Calls reschedule_cancelled_cleaning_job: duplicates a Cancelled cleaning job into a new Booked
 * job at `schedule` with cleaners left unassigned, links `rescheduled_to_job_id`, and returns the
 * new cleaning job id.
 */
export async function rescheduleCleaningJob(
  client: AppSupabaseClient,
  { sourceJobId, schedule, timeZone }: RescheduleCleaningJobInput,
): Promise<string> {
  const { data, error } = await client.rpc('reschedule_cancelled_cleaning_job', {
    p_source_job_id: sourceJobId,
    p_schedule: schedule,
    ...(timeZone ? { p_time_zone: timeZone } : {}),
  })
  if (error) throw new Error(error.message)
  return data
}
```

4. Create `src/features/cleaning-jobs/api/rescheduleCleaningJob.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { rescheduleCleaningJob } from '@/features/cleaning-jobs/api/rescheduleCleaningJob'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('rescheduleCleaningJob', () => {
  it('calls reschedule_cancelled_cleaning_job and returns the new job id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'new-job-id', error: null }) }
    const result = await rescheduleCleaningJob(client as unknown as AppSupabaseClient, {
      sourceJobId: 'old-job-id',
      schedule: '2027-01-10T16:00:00.000Z',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('reschedule_cancelled_cleaning_job', {
      p_source_job_id: 'old-job-id',
      p_schedule: '2027-01-10T16:00:00.000Z',
      p_time_zone: 'America/Edmonton',
    })
    expect(result).toBe('new-job-id')
  })

  it('throws the database message when the RPC fails', async () => {
    const client = {
      rpc: vi
        .fn()
        .mockResolvedValue({ data: null, error: { message: 'already rescheduled' } }),
    }
    await expect(
      rescheduleCleaningJob(client as unknown as AppSupabaseClient, {
        sourceJobId: 'old-job-id',
        schedule: '2027-01-10T16:00:00.000Z',
      }),
    ).rejects.toThrow('already rescheduled')
  })
})
```

5. Create `src/features/cleaning-jobs/hooks/useRescheduleCleaningJob.ts`:

```ts
import { useInvalidate } from '@refinedev/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  rescheduleCleaningJob,
  type RescheduleCleaningJobInput,
} from '@/features/cleaning-jobs/api/rescheduleCleaningJob'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** Reschedules a cancelled cleaning job into a new Booked job and refreshes cleaning job queries. */
export function useRescheduleCleaningJob() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (input: RescheduleCleaningJobInput) => rescheduleCleaningJob(supabase, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
    },
  })
}
```

6. Create `src/features/cleaning-jobs/hooks/useRescheduleCleaningJob.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { act } from 'react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useRescheduleCleaningJob } from '@/features/cleaning-jobs/hooks/useRescheduleCleaningJob'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const invalidateResource = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidateResource,
}))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { wrapper, invalidate }
}

const input = {
  sourceJobId: 'j-cancelled',
  schedule: '2027-01-10T16:00:00.000Z',
  timeZone: 'UTC',
}

describe('useRescheduleCleaningJob', () => {
  beforeEach(() => {
    rpc.mockReset()
    invalidateResource.mockReset()
    invalidateResource.mockResolvedValue(undefined)
  })

  it('calls reschedule_cancelled_cleaning_job and invalidates cleaning job queries', async () => {
    rpc.mockResolvedValue({ data: 'j-new', error: null })
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useRescheduleCleaningJob(), { wrapper })
    let createdId: string | undefined
    await act(async () => {
      createdId = await result.current.mutateAsync(input)
    })
    expect(createdId).toBe('j-new')
    expect(rpc).toHaveBeenCalledWith('reschedule_cancelled_cleaning_job', {
      p_source_job_id: 'j-cancelled',
      p_schedule: '2027-01-10T16:00:00.000Z',
      p_time_zone: 'UTC',
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
    expect(invalidateResource).toHaveBeenCalledWith({
      resource: 'cleaning_jobs',
      invalidates: ['list', 'detail'],
    })
  })

  it('reports errors and skips invalidation when the RPC fails', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'already rescheduled' } })
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useRescheduleCleaningJob(), { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync(input)).rejects.toThrow('already rescheduled')
    })
    await waitFor(() => {
      expect(result.current.error?.message).toBe('already rescheduled')
    })
    expect(invalidate).not.toHaveBeenCalled()
    expect(invalidateResource).not.toHaveBeenCalled()
  })
})
```

#### Step 8b. Update `setCleaningJobStatus.ts`, `setCleaningJobStatus.test.ts`, and `editJobPayload.ts` for `cancellationReason`

1. Edit `src/features/cleaning-jobs/api/setCleaningJobStatus.ts`:

Find:
```ts
export interface SetCleaningJobStatusInput {
  jobId: string
  expectedStatusId: string
  newStatusId: string
}

/**
 * Calls set_cleaning_job_status. Throws the database message when the user may not change the job,
 * or when the job was changed by someone else since it was loaded.
 */
export async function setCleaningJobStatus(
  client: AppSupabaseClient,
  { jobId, expectedStatusId, newStatusId }: SetCleaningJobStatusInput,
): Promise<void> {
  const { error } = await client.rpc('set_cleaning_job_status', {
    p_job_id: jobId,
    p_expected_status_id: expectedStatusId,
    p_new_status_id: newStatusId,
  })
  if (error) throw new Error(error.message)
}
```

Replace with:
```ts
export interface SetCleaningJobStatusInput {
  jobId: string
  expectedStatusId: string
  newStatusId: string
  cancellationReason?: string | null
}

/**
 * Calls set_cleaning_job_status. Throws the database message when the user may not change the job,
 * or when the job was changed by someone else since it was loaded.
 */
export async function setCleaningJobStatus(
  client: AppSupabaseClient,
  { jobId, expectedStatusId, newStatusId, cancellationReason }: SetCleaningJobStatusInput,
): Promise<void> {
  const { error } = await client.rpc('set_cleaning_job_status', {
    p_job_id: jobId,
    p_expected_status_id: expectedStatusId,
    p_new_status_id: newStatusId,
    ...(cancellationReason !== undefined ? { p_cancellation_reason: cancellationReason } : {}),
  })
  if (error) throw new Error(error.message)
}
```

2. Edit `src/features/cleaning-jobs/api/setCleaningJobStatus.test.ts`:

Find:
```ts
    await expect(
      setCleaningJobStatus(client as unknown as AppSupabaseClient, input),
    ).rejects.toThrow('changed by someone else')
  })
})
```

Replace with:
```ts
    await expect(
      setCleaningJobStatus(client as unknown as AppSupabaseClient, input),
    ).rejects.toThrow('changed by someone else')
  })

  it('passes p_cancellation_reason when provided', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await setCleaningJobStatus(client as unknown as AppSupabaseClient, {
      ...input,
      cancellationReason: 'Client out of town',
    })
    expect(client.rpc).toHaveBeenCalledWith('set_cleaning_job_status', {
      p_job_id: 'j1',
      p_expected_status_id: 's1',
      p_new_status_id: 's2',
      p_cancellation_reason: 'Client out of town',
    })
  })
})
```

3. Edit `src/features/cleaning-jobs/utils/editJobPayload.ts`:

Find:
```ts
  recurring_type_id?: string | null
  effective_from?: string | null
  effective_to?: string | null
}
```

Replace with:
```ts
  recurring_type_id?: string | null
  effective_from?: string | null
  effective_to?: string | null
  cancellation_reason?: string | null
}
```

#### Step 9. Update existing `CleaningJobListRow` test fixtures (`CleaningJobList.test.tsx`, `invoiceCreateUrl.test.ts`)

1. Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`:

Find:
```ts
    payment_invoice_total: null,
    payment_paid_amount: null,
    total_count: 1,
```

Replace with:
```ts
    payment_invoice_total: null,
    payment_paid_amount: null,
    cancellation_reason: null,
    rescheduled_to_job_id: null,
    total_count: 1,
```

2. Edit `src/features/cleaning-jobs/utils/invoiceCreateUrl.test.ts`:

Find:
```ts
    payment_invoice_total: null,
    payment_paid_amount: null,
    total_count: 1,
```

Replace with:
```ts
    payment_invoice_total: null,
    payment_paid_amount: null,
    cancellation_reason: null,
    rescheduled_to_job_id: null,
    total_count: 1,
```

**Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/shared/status-stepper/ src/features/cleaning-jobs/utils/ src/features/cleaning-jobs/api/ src/features/cleaning-jobs/hooks/useRescheduleCleaningJob.test.tsx`
**Expect:** All tests pass with no `.env.local` required.

---

### Phase 3: Frontend UI — `RescheduleJobModal`, `CancelJobModal`, `CleaningJobStatusSelect`, `FeedbackModal`/`JobFeedbackSection`, List, Show, and Edit

#### Step 10. Create `src/features/cleaning-jobs/components/RescheduleJobModal.tsx` and `RescheduleJobModal.test.tsx`

1. Create `src/features/cleaning-jobs/components/RescheduleJobModal.tsx`:

```tsx
import { useEffect, useState } from 'react'
import { CalendarOutlined } from '@ant-design/icons'
import { Alert, App, DatePicker, Form, Modal, Typography } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useNavigate } from 'react-router'
import { useRescheduleCleaningJob } from '@/features/cleaning-jobs/hooks/useRescheduleCleaningJob'
import { todayInTimeZone } from '@/shared/date-range/dateRange'
import { isScheduleInPast, wallClockToIso } from '@/shared/recurring-job/suggestNextSchedule'
import { formatSchedule } from '@/shared/time-zone/timeZone'

export interface RescheduleTargetJob {
  id: string
  clientName: string
  schedule: string
}

interface Props {
  job: RescheduleTargetJob | null
  timeZone: string
  onClose: () => void
}

interface FormValues {
  schedule?: Dayjs
}

/**
 * Modal for rescheduling a Cancelled cleaning job into a new Booked job at a chosen future date
 * and time. Leaves cleaners unassigned and opens the newly created job's edit page.
 */
export function RescheduleJobModal({ job, timeZone, onClose }: Props) {
  const [form] = Form.useForm<FormValues>()
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { mutateAsync, isPending } = useRescheduleCleaningJob()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!job) return
    form.resetFields()
    setErrorMessage(null)
  }, [form, job])

  async function handleFinish(values: FormValues) {
    if (!job || !values.schedule || !values.schedule.isValid() || isPending) return
    setErrorMessage(null)
    try {
      const newJobId = await mutateAsync({
        sourceJobId: job.id,
        schedule: wallClockToIso(values.schedule, timeZone),
        timeZone,
      })
      void message.success('Cleaning job rescheduled')
      onClose()
      void navigate(`/cleaning-jobs/edit/${newJobId}`)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to reschedule cleaning job')
    }
  }

  return (
    <Modal
      open={job !== null}
      title="Reschedule cleaning job"
      okText="Reschedule"
      okButtonProps={{
        icon: <CalendarOutlined />,
        loading: isPending,
      }}
      cancelButtonProps={{ disabled: isPending }}
      onCancel={onClose}
      onOk={() => {
        form.submit()
      }}
      destroyOnHidden
    >
      {job ? (
        <Form<FormValues>
          form={form}
          layout="vertical"
          requiredMark={false}
          onFinish={(values) => {
            void handleFinish(values)
          }}
        >
          <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
            Creates a new <strong>Booked</strong> job for <strong>{job.clientName}</strong>{' '}
            (originally {formatSchedule(job.schedule, timeZone)}) with cleaners unassigned.
          </Typography.Paragraph>

          <Form.Item
            label="New date and time"
            name="schedule"
            extra={`Times in ${timeZone}`}
            rules={[
              { required: true, message: 'Choose the new date and time' },
              {
                validator(_, value: Dayjs | null | undefined) {
                  if (!value) return Promise.resolve()
                  if (!value.isValid()) {
                    return Promise.reject(new Error('Enter a valid date and time'))
                  }
                  if (isScheduleInPast(value, timeZone)) {
                    return Promise.reject(
                      new Error('Rescheduled date and time cannot be in the past'),
                    )
                  }
                  return Promise.resolve()
                },
              },
            ]}
          >
            <DatePicker
              showTime={{ minuteStep: 15 }}
              format="ddd D MMM YYYY, h:mm A"
              disabledDate={(current) => current.isBefore(dayjs(todayInTimeZone(timeZone)), 'day')}
              style={{ width: '100%' }}
            />
          </Form.Item>

          {errorMessage ? (
            <Alert type="error" showIcon message={errorMessage} style={{ marginTop: 8 }} />
          ) : null}
        </Form>
      ) : null}
    </Modal>
  )
}
```

2. Create `src/features/cleaning-jobs/components/RescheduleJobModal.test.tsx`:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import dayjs from 'dayjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'

const mutateAsync = vi.fn()
const navigate = vi.fn()

vi.mock('@/features/cleaning-jobs/hooks/useRescheduleCleaningJob', () => ({
  useRescheduleCleaningJob: () => ({ mutateAsync, isPending: false }),
}))
vi.mock('react-router', () => ({
  useNavigate: () => navigate,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    DatePicker: ({
      id,
      value,
      onChange,
    }: {
      id?: string
      value?: dayjs.Dayjs | null
      onChange?: (val: dayjs.Dayjs | null) => void
    }) => (
      <input
        id={id}
        aria-label="New date and time"
        value={value ? value.format('YYYY-MM-DD HH:mm') : ''}
        onChange={(e) => {
          onChange?.(e.target.value ? dayjs(e.target.value) : null)
        }}
      />
    ),
  }
})

describe('RescheduleJobModal', () => {
  beforeEach(() => {
    mutateAsync.mockReset()
    navigate.mockReset()
  })

  it('rejects past dates and submits future dates to create a Booked job', async () => {
    mutateAsync.mockResolvedValue('j-new')
    const onClose = vi.fn()
    const user = userEvent.setup({ delay: null })

    render(
      <App>
        <RescheduleJobModal
          job={{ id: 'j-old', clientName: 'Xavier Ashby', schedule: '2026-12-20T16:00:00Z' }}
          timeZone="UTC"
          onClose={onClose}
        />
      </App>,
    )

    const input = screen.getByLabelText('New date and time')
    await user.type(input, '2020-01-01 10:00')
    await user.click(screen.getByRole('button', { name: /Reschedule/ }))
    expect(
      await screen.findByText('Rescheduled date and time cannot be in the past'),
    ).toBeInTheDocument()
    expect(mutateAsync).not.toHaveBeenCalled()

    await user.clear(input)
    await user.type(input, '2099-02-01 10:00')
    await user.click(screen.getByRole('button', { name: /Reschedule/ }))

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        sourceJobId: 'j-old',
        schedule: '2099-02-01T10:00:00.000Z',
        timeZone: 'UTC',
      })
    })
    expect(onClose).toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith('/cleaning-jobs/edit/j-new')
  })

  it('shows the error banner if the reschedule RPC fails', async () => {
    mutateAsync.mockRejectedValue(new Error('This cancelled cleaning job has already been rescheduled'))
    const user = userEvent.setup({ delay: null })

    render(
      <App>
        <RescheduleJobModal
          job={{ id: 'j-old', clientName: 'Xavier Ashby', schedule: '2026-12-20T16:00:00Z' }}
          timeZone="UTC"
          onClose={vi.fn()}
        />
      </App>,
    )

    await user.type(screen.getByLabelText('New date and time'), '2099-02-01 10:00')
    await user.click(screen.getByRole('button', { name: /Reschedule/ }))

    expect(
      await screen.findByText('This cancelled cleaning job has already been rescheduled'),
    ).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })
})
```

#### Step 10b. Create `src/features/cleaning-jobs/components/CancelJobModal.tsx` and `CancelJobModal.test.tsx`

1. Create `src/features/cleaning-jobs/components/CancelJobModal.tsx`:

```tsx
import { useEffect } from 'react'
import { Form, Input, Modal, Typography } from 'antd'
import { formatSchedule } from '@/shared/time-zone/timeZone'

export interface CancelTargetJob {
  id: string
  clientName: string
  schedule?: string
}

interface Props {
  job: CancelTargetJob | null
  timeZone: string
  submitting?: boolean
  onConfirm: (reason: string | null) => void | Promise<void>
  onClose: () => void
}

interface FormValues {
  reason?: string
}

/**
 * Confirmation modal shown before cancelling a cleaning job. Lets the user enter an optional
 * cancellation reason and explains that cancelled jobs become locked and can be rescheduled once.
 */
export function CancelJobModal({ job, timeZone, submitting = false, onConfirm, onClose }: Props) {
  const [form] = Form.useForm<FormValues>()

  useEffect(() => {
    if (!job) return
    form.resetFields()
  }, [form, job])

  async function handleFinish(values: FormValues) {
    if (!job || submitting) return
    const trimmed = values.reason?.trim()
    await onConfirm(trimmed ? trimmed : null)
  }

  return (
    <Modal
      open={job !== null}
      title={job ? `Cancel ${job.clientName}'s cleaning job?` : 'Cancel cleaning job?'}
      okText="Cancel job"
      okButtonProps={{ danger: true }}
      cancelText="Keep job"
      confirmLoading={submitting}
      destroyOnHidden
      onOk={() => {
        form.submit()
      }}
      onCancel={onClose}
    >
      {job?.schedule ? (
        <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
          Scheduled: {formatSchedule(job.schedule, timeZone)}
        </Typography.Paragraph>
      ) : null}
      <Typography.Paragraph>
        Cancelling cannot be undone. Cancelled cleaning jobs cannot be edited, though they can be
        rescheduled once into a new Booked job.
      </Typography.Paragraph>
      <Form<FormValues> form={form} layout="vertical" onFinish={(values) => void handleFinish(values)}>
        <Form.Item name="reason" label="Cancellation reason">
          <Input.TextArea rows={3} maxLength={500} placeholder="Why it was cancelled (optional)" />
        </Form.Item>
      </Form>
    </Modal>
  )
}
```

2. Create `src/features/cleaning-jobs/components/CancelJobModal.test.tsx`:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CancelJobModal } from '@/features/cleaning-jobs/components/CancelJobModal'

describe('CancelJobModal', () => {
  it('submits trimmed reason on confirm', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup({ delay: null })

    render(
      <CancelJobModal
        job={{ id: 'j1', clientName: 'Xavier Ashby', schedule: '2026-12-28T16:00:00Z' }}
        timeZone="UTC"
        onConfirm={onConfirm}
        onClose={vi.fn()}
      />,
    )

    expect(
      screen.getByRole('dialog', { name: "Cancel Xavier Ashby's cleaning job?" }),
    ).toBeInTheDocument()
    await user.type(screen.getByLabelText('Cancellation reason'), '  Client out of town  ')
    await user.click(screen.getByRole('button', { name: 'Cancel job' }))

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith('Client out of town')
    })
  })

  it('passes null when no reason is entered and calls onClose on Keep job', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined)
    const onClose = vi.fn()
    const user = userEvent.setup({ delay: null })

    render(
      <CancelJobModal
        job={{ id: 'j1', clientName: 'Xavier Ashby' }}
        timeZone="UTC"
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Cancel job' }))
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith(null)
    })

    await user.click(screen.getByRole('button', { name: 'Keep job' }))
    expect(onClose).toHaveBeenCalled()
  })
})
```

#### Step 11. Update `CleaningJobStatusSelect.tsx`, `FeedbackModal.tsx`, and `JobFeedbackSection.tsx`

1. Edit `src/features/cleaning-jobs/components/CleaningJobStatusSelect.tsx` so `Cancelled` is disabled in the popover unless the job is currently `Booked`, `Confirmed`, or `In Progress`, and selecting `Cancelled` opens `CancelJobModal` instead of changing status immediately:

Find:
```tsx
import { useState } from 'react'
import { Flex, message, Popover } from 'antd'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { useSetCleaningJobStatus } from '@/features/cleaning-jobs/hooks/useSetCleaningJobStatus'
import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'
```

Replace with:
```tsx
import { useState } from 'react'
import { Flex, message, Popover, Tooltip } from 'antd'
import { CancelJobModal } from '@/features/cleaning-jobs/components/CancelJobModal'
import { canTransitionToCancelled } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
import { useSetCleaningJobStatus } from '@/features/cleaning-jobs/hooks/useSetCleaningJobStatus'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'
import { CANCELLED_CLEANING_STATUS_ID } from '@/shared/status-stepper/lifecycleStatus'
```

Find:
```tsx
  /** Every status, in life-cycle order. */
  statuses: CleaningStatusChoice[]
  onMarkedDone?: (jobId: string) => void
}
```

Replace with:
```tsx
  /** Every status, in life-cycle order. */
  statuses: CleaningStatusChoice[]
  schedule?: string
  timeZone?: string
  onMarkedDone?: (jobId: string) => void
}
```

Find:
```tsx
  statuses,
  onMarkedDone,
}: Props) {
  const [open, setOpen] = useState(false)
  const { mutate, isPending } = useSetCleaningJobStatus()
```

Replace with:
```tsx
  statuses,
  schedule,
  timeZone = 'UTC',
  onMarkedDone,
}: Props) {
  const [open, setOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const { mutate, isPending } = useSetCleaningJobStatus()
```

Find:
```tsx
  const choose = (newStatusId: string) => {
    setOpen(false)
    if (newStatusId === statusId) return
    mutate(
      { jobId, expectedStatusId: statusId, newStatusId },
      {
        onSuccess: () => {
          if (newStatusId === DONE_CLEANING_STATUS_ID) {
            onMarkedDone?.(jobId)
          }
        },
        onError: (err) => {
          void message.error(err instanceof Error ? err.message : 'Status change failed')
        },
      },
    )
  }

  const content = (
    <Flex vertical gap={6} style={{ minWidth: 150 }}>
      {statuses.map((status) => (
        <button
          key={status.id}
          type="button"
          disabled={isPending}
          aria-label={status.name}
          aria-current={status.id === statusId ? 'true' : undefined}
          onClick={() => {
            choose(status.id)
          }}
          style={{
            background: 'none',
            border: 'none',
            padding: 4,
            textAlign: 'left',
            cursor: 'pointer',
            borderRadius: 4,
            outline: status.id === statusId ? '1px solid #d9d9d9' : 'none',
          }}
        >
          <ColorMotifTag motif={status.color_motif}>{status.name}</ColorMotifTag>
        </button>
      ))}
    </Flex>
  )
```

Replace with:
```tsx
  const allowCancel = canTransitionToCancelled(statusId, statusName)

  const choose = (newStatusId: string) => {
    if (newStatusId === CANCELLED_CLEANING_STATUS_ID && !allowCancel) return
    setOpen(false)
    if (newStatusId === statusId) return
    if (newStatusId === CANCELLED_CLEANING_STATUS_ID) {
      setCancelOpen(true)
      return
    }
    mutate(
      { jobId, expectedStatusId: statusId, newStatusId },
      {
        onSuccess: () => {
          if (newStatusId === DONE_CLEANING_STATUS_ID) {
            onMarkedDone?.(jobId)
          }
        },
        onError: (err) => {
          void message.error(err instanceof Error ? err.message : 'Status change failed')
        },
      },
    )
  }

  const content = (
    <Flex vertical gap={6} style={{ minWidth: 150 }}>
      {statuses.map((status) => {
        const disabled =
          isPending || (status.id === CANCELLED_CLEANING_STATUS_ID && !allowCancel)
        const button = (
          <button
            key={status.id}
            type="button"
            disabled={disabled}
            aria-label={status.name}
            aria-current={status.id === statusId ? 'true' : undefined}
            onClick={() => {
              choose(status.id)
            }}
            style={{
              background: 'none',
              border: 'none',
              padding: 4,
              textAlign: 'left',
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled && !isPending ? 0.45 : 1,
              borderRadius: 4,
              outline: status.id === statusId ? '1px solid #d9d9d9' : 'none',
            }}
          >
            <ColorMotifTag motif={status.color_motif}>{status.name}</ColorMotifTag>
          </button>
        )
        return status.id === CANCELLED_CLEANING_STATUS_ID && !allowCancel ? (
          <Tooltip key={status.id} title="Only Booked, Confirmed, or In Progress jobs can be cancelled">
            {button}
          </Tooltip>
        ) : (
          button
        )
      })}
    </Flex>
  )
```

Find:
```tsx
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="bottomLeft"
      title="Change status"
      content={content}
    >
      <button
        type="button"
        aria-label={`Change status of ${clientName}`}
        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
      >
        <ColorMotifTag motif={statusColor}>{statusName}</ColorMotifTag>
      </button>
    </Popover>
  )
```

Replace with:
```tsx
  return (
    <>
      <Popover
        open={open}
        onOpenChange={setOpen}
        trigger="click"
        placement="bottomLeft"
        title="Change status"
        content={content}
      >
        <button
          type="button"
          aria-label={`Change status of ${clientName}`}
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
        >
          <ColorMotifTag motif={statusColor}>{statusName}</ColorMotifTag>
        </button>
      </Popover>
      <CancelJobModal
        job={cancelOpen ? { id: jobId, clientName, schedule } : null}
        timeZone={timeZone}
        submitting={isPending}
        onConfirm={(reason) => {
          mutate(
            {
              jobId,
              expectedStatusId: statusId,
              newStatusId: CANCELLED_CLEANING_STATUS_ID,
              cancellationReason: reason,
            },
            {
              onSuccess: () => {
                setCancelOpen(false)
              },
              onError: (err) => {
                void message.error(err instanceof Error ? err.message : 'Status change failed')
              },
            },
          )
        }}
        onClose={() => {
          setCancelOpen(false)
        }}
      />
    </>
  )
```

2. Edit `src/features/cleaning-jobs/components/FeedbackModal.tsx` to support `readOnly?: boolean`:

Find:
```tsx
  /** Open straight into the New feedback form. */
  initialMode?: 'view' | 'new'
}
```

Replace with:
```tsx
  /** Open straight into the New feedback form. */
  initialMode?: 'view' | 'new'
  /** Disables creating or editing feedback (used on Cancelled jobs). */
  readOnly?: boolean
}
```

Find:
```tsx
export function FeedbackModal({
  job,
  timeZone,
  onClose,
  initialIndex = 0,
  initialMode = 'view',
}: Props) {
```

Replace with:
```tsx
export function FeedbackModal({
  job,
  timeZone,
  onClose,
  initialIndex = 0,
  initialMode = 'view',
  readOnly = false,
}: Props) {
```

Find:
```tsx
  const noFeedback = !isLoading && !error && feedbacks.length === 0
  const mode: Mode = chosenMode === 'view' && noFeedback && canCreate?.can ? 'new' : chosenMode
```

Replace with:
```tsx
  const allowCreate = canCreate?.can === true && !readOnly
  const allowUpdate = canUpdate?.can === true && !readOnly
  const noFeedback = !isLoading && !error && feedbacks.length === 0
  const mode: Mode = chosenMode === 'view' && noFeedback && allowCreate ? 'new' : chosenMode
```

Find:
```tsx
  ) : (
    <Space>
      {canCreate?.can && <Button onClick={startNew}>New feedback</Button>}
      {current && canUpdate?.can && !error && (
        <Button type="primary" onClick={startEdit}>
          Update
        </Button>
      )}
    </Space>
  )
```

Replace with:
```tsx
  ) : (
    <Space>
      {allowCreate && <Button onClick={startNew}>New feedback</Button>}
      {current && allowUpdate && !error && (
        <Button type="primary" onClick={startEdit}>
          Update
        </Button>
      )}
    </Space>
  )
```

3. Edit `src/features/cleaning-jobs/components/JobFeedbackSection.tsx` to support `readOnly?: boolean`:

Find:
```tsx
interface Props {
  jobId: string | undefined
  clientName: string
  timeZone: string
  hideHeading?: boolean
}

/**
 * The Feedback section of the Show page: the average and count, the newest feedbacks (3, then
 * Show all) and an Add button. Every read and write goes through FeedbackModal, so an item opens the
 * modal at that feedback and Add opens it on the New feedback form.
 */
export function JobFeedbackSection({ jobId, clientName, timeZone, hideHeading = false }: Props) {
  const { data, isLoading, error } = useClientFeedbacks(jobId)
  const { data: canCreate } = useCan({ resource: 'cleaning_feedbacks', action: 'create' })
  const [showAll, setShowAll] = useState(false)
  // `key` makes the modal start fresh each time it is opened.
  const [modal, setModal] = useState<{ index: number; mode: 'view' | 'new'; key: number } | null>(
    null,
  )

  const rows = data ?? []
  const average =
    rows.length === 0 ? 0 : rows.reduce((sum, row) => sum + row.rating, 0) / rows.length
  const visible = showAll ? rows : rows.slice(0, PREVIEW_COUNT)
  const mayAdd = canCreate?.can === true
```

Replace with:
```tsx
interface Props {
  jobId: string | undefined
  clientName: string
  timeZone: string
  hideHeading?: boolean
  readOnly?: boolean
}

/**
 * The Feedback section of the Show page: the average and count, the newest feedbacks (3, then
 * Show all) and an Add button. Every read and write goes through FeedbackModal, so an item opens the
 * modal at that feedback and Add opens it on the New feedback form.
 */
export function JobFeedbackSection({
  jobId,
  clientName,
  timeZone,
  hideHeading = false,
  readOnly = false,
}: Props) {
  const { data, isLoading, error } = useClientFeedbacks(jobId)
  const { data: canCreate } = useCan({ resource: 'cleaning_feedbacks', action: 'create' })
  const [showAll, setShowAll] = useState(false)
  // `key` makes the modal start fresh each time it is opened.
  const [modal, setModal] = useState<{ index: number; mode: 'view' | 'new'; key: number } | null>(
    null,
  )

  const rows = data ?? []
  const average =
    rows.length === 0 ? 0 : rows.reduce((sum, row) => sum + row.rating, 0) / rows.length
  const visible = showAll ? rows : rows.slice(0, PREVIEW_COUNT)
  const mayAdd = canCreate?.can === true && !readOnly
```

Find:
```tsx
      {modal && jobId && (
        <FeedbackModal
          key={modal.key}
          job={{ id: jobId, client_name: clientName }}
          timeZone={timeZone}
          initialIndex={modal.index}
          initialMode={modal.mode}
          onClose={() => {
            setModal(null)
          }}
        />
      )}
```

Replace with:
```tsx
      {modal && jobId && (
        <FeedbackModal
          key={modal.key}
          job={{ id: jobId, client_name: clientName }}
          timeZone={timeZone}
          initialIndex={modal.index}
          initialMode={modal.mode}
          readOnly={readOnly}
          onClose={() => {
            setModal(null)
          }}
        />
      )}
```

#### Step 12. Update `CleaningJobList.tsx`, `CleaningJobShow.tsx`, and `CleaningJobEdit.tsx`

1. Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`:

Find:
```tsx
import { FileTextOutlined, PlusOutlined } from '@ant-design/icons'
```

Replace with:
```tsx
import { CalendarOutlined, FileTextOutlined, PlusOutlined } from '@ant-design/icons'
```

Find:
```tsx
import { FeedbackModal } from '@/features/cleaning-jobs/components/FeedbackModal'
import { NotesModal } from '@/features/cleaning-jobs/components/NotesModal'
```

Replace with:
```tsx
import { FeedbackModal } from '@/features/cleaning-jobs/components/FeedbackModal'
import { NotesModal } from '@/features/cleaning-jobs/components/NotesModal'
import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'
import { isJobCancelled } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
```

Find:
```tsx
  const [feedbackJob, setFeedbackJob] = useState<CleaningJobListRow | null>(null)
  const [notesJob, setNotesJob] = useState<CleaningJobListRow | null>(null)
  const [selectedJobsMap, setSelectedJobsMap] = useState<Record<string, CleaningJobListRow>>({})
  const [invoicesState, setInvoicesState] = useState<{
    key: string
    map: Record<string, ExistingJobInvoice[]>
  }>({ key: '', map: {} })
  const { data, isFetching, error } = useCleaningJobs(query, timeZone, isLoaded)
  // Only a user who may edit jobs gets the status dropdown; everyone else sees the colour tag.
  const { data: canEdit } = useCan({ resource: 'cleaning_jobs', action: 'edit' })
  const { data: canCreateFeedback } = useCan({ resource: 'cleaning_feedbacks', action: 'create' })
  // Only a user who may create invoices gets the Invoice action on a Done job.
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
```

Replace with:
```tsx
  const [feedbackJob, setFeedbackJob] = useState<CleaningJobListRow | null>(null)
  const [notesJob, setNotesJob] = useState<CleaningJobListRow | null>(null)
  const [rescheduleJob, setRescheduleJob] = useState<CleaningJobListRow | null>(null)
  const [selectedJobsMap, setSelectedJobsMap] = useState<Record<string, CleaningJobListRow>>({})
  const [invoicesState, setInvoicesState] = useState<{
    key: string
    map: Record<string, ExistingJobInvoice[]>
  }>({ key: '', map: {} })
  const { data, isFetching, error } = useCleaningJobs(query, timeZone, isLoaded)
  // Only a user who may edit jobs gets the status dropdown; everyone else sees the colour tag.
  const { data: canEdit } = useCan({ resource: 'cleaning_jobs', action: 'edit' })
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
  const { data: canCreateFeedback } = useCan({ resource: 'cleaning_feedbacks', action: 'create' })
  // Only a user who may create invoices gets the Invoice action on a Done job.
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
```

Find:
```tsx
            return canEdit?.can === true ? (
              <CleaningJobAssigneesSelect
```

Replace with:
```tsx
            return canEdit?.can === true && !isJobCancelled(record) ? (
              <CleaningJobAssigneesSelect
```

Find:
```tsx
          render={(_, record) =>
            canEdit?.can === true ? (
              <CleaningJobStatusSelect
                jobId={record.id}
                clientName={record.client_name}
                statusId={record.status_id}
                statusName={record.status_name}
                statusColor={record.status_color}
                statuses={statuses}
                onMarkedDone={(doneJobId) => {
                  void runPostDoneChecks(doneJobId)
                }}
              />
            ) : (
              <ColorMotifTag motif={record.status_color}>{record.status_name}</ColorMotifTag>
            )
          }
```

Replace with:
```tsx
          render={(_, record) =>
            canEdit?.can === true && !isJobCancelled(record) ? (
              <CleaningJobStatusSelect
                jobId={record.id}
                clientName={record.client_name}
                statusId={record.status_id}
                statusName={record.status_name}
                statusColor={record.status_color}
                statuses={statuses}
                schedule={record.schedule}
                timeZone={timeZone}
                onMarkedDone={(doneJobId) => {
                  void runPostDoneChecks(doneJobId)
                }}
              />
            ) : isJobCancelled(record) && record.cancellation_reason ? (
              <Tooltip title={`Reason: ${record.cancellation_reason}`}>
                <span>
                  <ColorMotifTag motif={record.status_color}>{record.status_name}</ColorMotifTag>
                </span>
              </Tooltip>
            ) : (
              <ColorMotifTag motif={record.status_color}>{record.status_name}</ColorMotifTag>
            )
          }
```

Find:
```tsx
            return canEdit?.can === true ? (
              <CleaningJobCleaningTypesSelect
```

Replace with:
```tsx
            return canEdit?.can === true && !isJobCancelled(record) ? (
              <CleaningJobCleaningTypesSelect
```

Find:
```tsx
            if (count === 0) {
              return canCreateFeedback?.can ? (
                <Button
                  type="dashed"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => {
                    setFeedbackJob(record)
                  }}
                >
                  Add feedback
                </Button>
              ) : (
                '-'
              )
            }
```

Replace with:
```tsx
            if (count === 0) {
              return canCreateFeedback?.can && !isJobCancelled(record) ? (
                <Button
                  type="dashed"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => {
                    setFeedbackJob(record)
                  }}
                >
                  Add feedback
                </Button>
              ) : (
                '-'
              )
            }
```

Find:
```tsx
                {record.status_name === DONE_STATUS_NAME && canCreateInvoice?.can === true ? (
                  lockedInvoice ? (
                    <Link
                      to={`/invoices/show/${lockedInvoice.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`View ${lockedInvoice.invoice_number} (${lockedInvoice.status_name})`}
                    >
                      <Button
                        size="small"
                        color={toColorMotif(invoiceStatus(lockedInvoice.status_id)?.motif)}
                        variant="filled"
                        icon={<FileTextOutlined />}
                        aria-label={`View ${lockedInvoice.status_name.toLowerCase()} invoice ${lockedInvoice.invoice_number} for ${record.client_name}`}
                      />
                    </Link>
                  ) : (
                    // A finished job is invoiced instead of edited; check for existing invoices first.
                    <Button
                      size="small"
                      icon={<FileTextOutlined />}
                      title="Create invoice"
                      aria-label={`Create invoice for ${record.client_name}`}
                      loading={invoiceCheck.checkingJobIds.includes(record.id)}
                      disabled={invoiceCheck.isChecking}
                      onClick={() => {
                        void invoiceCheck.checkAndProceed({
                          cleaningJobIds: [record.id],
                          createUrl: invoiceCreateUrl(record, { ...jobPrefillOptions, timeZone }),
                          jobLabels: buildInvoiceJobLabels([record], timeZone),
                        })
                      }}
                    />
                  )
                ) : (
                  <EditButton
                    hideText
                    size="small"
                    resource="cleaning_jobs"
                    recordItemId={record.id}
                  />
                )}
```

Replace with:
```tsx
                {isJobCancelled(record) ? (
                  record.rescheduled_to_job_id ? (
                    <Link
                      to={`/cleaning-jobs/show/${record.rescheduled_to_job_id}`}
                      title="View rescheduled job"
                    >
                      <Button
                        size="small"
                        icon={<CalendarOutlined />}
                        aria-label={`View rescheduled job for ${record.client_name}`}
                      />
                    </Link>
                  ) : canCreateJob?.can === true ? (
                    <Button
                      size="small"
                      icon={<CalendarOutlined />}
                      title="Reschedule"
                      aria-label={`Reschedule ${record.client_name}`}
                      onClick={() => {
                        setRescheduleJob(record)
                      }}
                    />
                  ) : null
                ) : record.status_name === DONE_STATUS_NAME && canCreateInvoice?.can === true ? (
                  lockedInvoice ? (
                    <Link
                      to={`/invoices/show/${lockedInvoice.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`View ${lockedInvoice.invoice_number} (${lockedInvoice.status_name})`}
                    >
                      <Button
                        size="small"
                        color={toColorMotif(invoiceStatus(lockedInvoice.status_id)?.motif)}
                        variant="filled"
                        icon={<FileTextOutlined />}
                        aria-label={`View ${lockedInvoice.status_name.toLowerCase()} invoice ${lockedInvoice.invoice_number} for ${record.client_name}`}
                      />
                    </Link>
                  ) : (
                    // A finished job is invoiced instead of edited; check for existing invoices first.
                    <Button
                      size="small"
                      icon={<FileTextOutlined />}
                      title="Create invoice"
                      aria-label={`Create invoice for ${record.client_name}`}
                      loading={invoiceCheck.checkingJobIds.includes(record.id)}
                      disabled={invoiceCheck.isChecking}
                      onClick={() => {
                        void invoiceCheck.checkAndProceed({
                          cleaningJobIds: [record.id],
                          createUrl: invoiceCreateUrl(record, { ...jobPrefillOptions, timeZone }),
                          jobLabels: buildInvoiceJobLabels([record], timeZone),
                        })
                      }}
                    />
                  )
                ) : (
                  <EditButton
                    hideText
                    size="small"
                    resource="cleaning_jobs"
                    recordItemId={record.id}
                  />
                )}
```

Find:
```tsx
  }, [
    canCreateFeedback?.can,
    canCreateInvoice?.can,
    canEdit?.can,
```

Replace with:
```tsx
  }, [
    canCreateFeedback?.can,
    canCreateInvoice?.can,
    canCreateJob?.can,
    canEdit?.can,
```

Find:
```tsx
      <FeedbackModal
        key={feedbackJob?.id}
        job={feedbackJob}
        timeZone={timeZone}
        onClose={() => {
          setFeedbackJob(null)
        }}
      />
      <NotesModal
        notes={notesJob?.description ?? null}
        clientName={notesJob?.client_name ?? ''}
        onClose={() => {
          setNotesJob(null)
        }}
      />
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
      <PostDoneChecksModal {...postDoneModalProps} />
    </List>
```

Replace with:
```tsx
      <FeedbackModal
        key={feedbackJob?.id}
        job={feedbackJob}
        timeZone={timeZone}
        readOnly={feedbackJob ? isJobCancelled(feedbackJob) : false}
        onClose={() => {
          setFeedbackJob(null)
        }}
      />
      <NotesModal
        notes={notesJob?.description ?? null}
        clientName={notesJob?.client_name ?? ''}
        onClose={() => {
          setNotesJob(null)
        }}
      />
      <RescheduleJobModal
        key={rescheduleJob?.id}
        job={
          rescheduleJob
            ? {
                id: rescheduleJob.id,
                clientName: rescheduleJob.client_name,
                schedule: rescheduleJob.schedule,
              }
            : null
        }
        timeZone={timeZone}
        onClose={() => {
          setRescheduleJob(null)
        }}
      />
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
      <PostDoneChecksModal {...postDoneModalProps} />
    </List>
```

2. Edit `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`:

Find:
```tsx
import { EditOutlined, FileTextOutlined } from '@ant-design/icons'
import { EditButton, Show } from '@refinedev/antd'
import { useCan, useOne } from '@refinedev/core'
import { Button, Card, Col, Divider, Flex, Row, Space, Tag, Typography, theme } from 'antd'
```

Replace with:
```tsx
import { CalendarOutlined, EditOutlined, FileTextOutlined } from '@ant-design/icons'
import { EditButton, Show } from '@refinedev/antd'
import { useCan, useOne } from '@refinedev/core'
import { Alert, Button, Card, Col, Divider, Flex, Row, Space, Tag, Typography, theme } from 'antd'
```

Find:
```tsx
import { EditJobRecurringModal } from '@/features/cleaning-jobs/components/EditJobRecurringModal'
import { JobFeedbackSection } from '@/features/cleaning-jobs/components/JobFeedbackSection'
import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'
import { contactName } from '@/features/cleaning-jobs/utils/createJobForm'
```

Replace with:
```tsx
import { EditJobRecurringModal } from '@/features/cleaning-jobs/components/EditJobRecurringModal'
import { JobFeedbackSection } from '@/features/cleaning-jobs/components/JobFeedbackSection'
import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'
import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'
import { isJobCancelled } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
import { contactName } from '@/features/cleaning-jobs/utils/createJobForm'
```

Find:
```tsx
  const [linkedInvoices, setLinkedInvoices] = useState<ExistingJobInvoice[]>([])
  const [recurringModalOpen, setRecurringModalOpen] = useState(false)
```

Replace with:
```tsx
  const [linkedInvoices, setLinkedInvoices] = useState<ExistingJobInvoice[]>([])
  const [recurringModalOpen, setRecurringModalOpen] = useState(false)
  const [rescheduleOpen, setRescheduleOpen] = useState(false)
```

Find:
```tsx
  const visibleInvoices = id ? linkedInvoices : []
  const activeInvoice = pickActiveInvoice(visibleInvoices)
  const lockedInvoice = visibleInvoices.find((inv) => inv.status_id !== DRAFT_STATUS_ID)
  const canInvoice =
    job?.cleaning_statuses?.name === 'Done' &&
    canCreateInvoice?.can === true &&
    Boolean(job.clients?.company_id)

  return (
    <Show
      resource="cleaning_jobs"
      recordItemId={id}
      canDelete={false}
      isLoading={query.isLoading}
      headerButtons={
        <Space wrap>
          {lockedInvoice ? (
            <Link to={`/invoices/show/${lockedInvoice.id}`}>
              <Button type="primary" icon={<FileTextOutlined />}>
                View invoice
              </Button>
            </Link>
          ) : canInvoice && job.clients ? (
            <Button
              type="primary"
              icon={<FileTextOutlined />}
              loading={invoiceCheck.isChecking}
              onClick={() => {
                if (!job.clients) return
                void invoiceCheck.checkAndProceed({
                  cleaningJobIds: [job.id],
                  createUrl: invoiceCreateUrl(
                    {
                      id: job.id,
                      company_id: job.clients.company_id,
                      client_id: job.client_id,
                      client_name: job.clients.name,
                      address: address.data ?? null,
                      schedule: job.schedule,
                      description: job.description ?? '',
                      rate: job.rate,
                      cleaning_types: job.cleaning_job_cleaning_types.flatMap((row) =>
                        row.cleaning_types ? [row.cleaning_types] : [],
                      ),
                    },
                    { ...jobPrefillOptions, timeZone },
                  ),
                  jobLabels: buildInvoiceJobLabels(
                    [
                      {
                        id: job.id,
                        schedule: job.schedule,
                        rate: job.rate,
                        client_name: job.clients.name,
                      },
                    ],
                    timeZone,
                  ),
                })
              }}
            >
              Create invoice
            </Button>
          ) : null}
          <EditButton resource="cleaning_jobs" recordItemId={id} />
        </Space>
      }
    >
```

Replace with:
```tsx
  const visibleInvoices = id ? linkedInvoices : []
  const activeInvoice = pickActiveInvoice(visibleInvoices)
  const lockedInvoice = visibleInvoices.find((inv) => inv.status_id !== DRAFT_STATUS_ID)
  const isCancelled = isJobCancelled({
    cleaning_status_id: job?.cleaning_status_id,
    status_name: job?.cleaning_statuses?.name,
  })
  const canInvoice =
    !isCancelled &&
    job?.cleaning_statuses?.name === 'Done' &&
    canCreateInvoice?.can === true &&
    Boolean(job.clients?.company_id)

  return (
    <Show
      resource="cleaning_jobs"
      recordItemId={id}
      canDelete={false}
      isLoading={query.isLoading}
      headerButtons={
        <Space wrap>
          {isCancelled ? (
            job?.rescheduled_to_job_id ? (
              <Link to={`/cleaning-jobs/show/${job.rescheduled_to_job_id}`}>
                <Button type="primary" icon={<CalendarOutlined />}>
                  View rescheduled job
                </Button>
              </Link>
            ) : canCreateJob?.can === true && job ? (
              <Button
                type="primary"
                icon={<CalendarOutlined />}
                onClick={() => {
                  setRescheduleOpen(true)
                }}
              >
                Reschedule
              </Button>
            ) : null
          ) : (
            <>
              {lockedInvoice ? (
                <Link to={`/invoices/show/${lockedInvoice.id}`}>
                  <Button type="primary" icon={<FileTextOutlined />}>
                    View invoice
                  </Button>
                </Link>
              ) : canInvoice && job.clients ? (
                <Button
                  type="primary"
                  icon={<FileTextOutlined />}
                  loading={invoiceCheck.isChecking}
                  onClick={() => {
                    if (!job.clients) return
                    void invoiceCheck.checkAndProceed({
                      cleaningJobIds: [job.id],
                      createUrl: invoiceCreateUrl(
                        {
                          id: job.id,
                          company_id: job.clients.company_id,
                          client_id: job.client_id,
                          client_name: job.clients.name,
                          address: address.data ?? null,
                          schedule: job.schedule,
                          description: job.description ?? '',
                          rate: job.rate,
                          cleaning_types: job.cleaning_job_cleaning_types.flatMap((row) =>
                            row.cleaning_types ? [row.cleaning_types] : [],
                          ),
                        },
                        { ...jobPrefillOptions, timeZone },
                      ),
                      jobLabels: buildInvoiceJobLabels(
                        [
                          {
                            id: job.id,
                            schedule: job.schedule,
                            rate: job.rate,
                            client_name: job.clients.name,
                          },
                        ],
                        timeZone,
                      ),
                    })
                  }}
                >
                  Create invoice
                </Button>
              ) : null}
              <EditButton resource="cleaning_jobs" recordItemId={id} />
            </>
          )}
        </Space>
      }
    >
```

Find:
```tsx
        return (
          <Flex vertical gap={12} style={{ maxWidth: 1440 }}>
            <Card styles={CARD_BODY_STYLE}>
```

Replace with:
```tsx
        return (
          <Flex vertical gap={12} style={{ maxWidth: 1440 }}>
            {isCancelled ? (
              <Alert
                type="warning"
                showIcon
                message="This cleaning job was cancelled and cannot be edited."
                description={
                  job?.cancellation_reason ? `Reason: ${job.cancellation_reason}` : undefined
                }
                action={
                  job?.rescheduled_to_job_id ? (
                    <Link to={`/cleaning-jobs/show/${job.rescheduled_to_job_id}`}>
                      <Button size="small" type="link">
                        View rescheduled job
                      </Button>
                    </Link>
                  ) : undefined
                }
              />
            ) : null}
            <Card styles={CARD_BODY_STYLE}>
```

Find:
```tsx
                      {canEditJob?.can === true && job ? (
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          style={{ paddingInline: 4, height: 'auto' }}
                          onClick={() => {
                            setRecurringModalOpen(true)
                          }}
                        >
                          {recurring?.recurring_types ? 'Edit' : 'Set recurring'}
                        </Button>
                      ) : null}
```

Replace with:
```tsx
                      {!isCancelled && canEditJob?.can === true && job ? (
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          style={{ paddingInline: 4, height: 'auto' }}
                          onClick={() => {
                            setRecurringModalOpen(true)
                          }}
                        >
                          {recurring?.recurring_types ? 'Edit' : 'Set recurring'}
                        </Button>
                      ) : null}
```

Find:
```tsx
                  {job && recurring?.recurring_types ? (
                    <Card
                      size="small"
                      styles={SIDE_CARD_STYLES}
                      title={<SectionTitle>Duplicate recurring clean</SectionTitle>}
                    >
```

Replace with:
```tsx
                  {!isCancelled && job && recurring?.recurring_types ? (
                    <Card
                      size="small"
                      styles={SIDE_CARD_STYLES}
                      title={<SectionTitle>Duplicate recurring clean</SectionTitle>}
                    >
```

Find:
```tsx
                    <JobFeedbackSection
                      hideHeading
                      jobId={id}
                      clientName={job?.clients?.name ?? ''}
                      timeZone={timeZone}
                    />
```

Replace with:
```tsx
                    <JobFeedbackSection
                      hideHeading
                      jobId={id}
                      clientName={job?.clients?.name ?? ''}
                      timeZone={timeZone}
                      readOnly={isCancelled}
                    />
```

Find:
```tsx
      {recurringModalOpen && job ? (
        <EditJobRecurringModal
          jobId={job.id}
          currentRecurring={unwrapRecurringJob(job.recurring_cleaning_jobs)}
          onClose={() => {
            setRecurringModalOpen(false)
          }}
        />
      ) : null}
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
    </Show>
```

Replace with:
```tsx
      {recurringModalOpen && job ? (
        <EditJobRecurringModal
          jobId={job.id}
          currentRecurring={unwrapRecurringJob(job.recurring_cleaning_jobs)}
          onClose={() => {
            setRecurringModalOpen(false)
          }}
        />
      ) : null}
      <RescheduleJobModal
        key={rescheduleOpen && job ? job.id : 'closed'}
        job={
          rescheduleOpen && job
            ? {
                id: job.id,
                clientName: job.clients?.name ?? '',
                schedule: job.schedule,
              }
            : null
        }
        timeZone={timeZone}
        onClose={() => {
          setRescheduleOpen(false)
        }}
      />
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
    </Show>
```

3. Edit `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx`:

Find:
```tsx
import { App, Card, Col, Divider, Form, Grid, Input, Row, Select, Typography } from 'antd'
import { useNavigate, useParams } from 'react-router'
import { updateCleaningJob } from '@/features/cleaning-jobs/api/updateCleaningJob'
```

Replace with:
```tsx
import { CalendarOutlined } from '@ant-design/icons'
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Grid,
  Input,
  Row,
  Select,
  Space,
  Typography,
} from 'antd'
import { useNavigate, useParams } from 'react-router'
import { updateCleaningJob } from '@/features/cleaning-jobs/api/updateCleaningJob'
import { CancelJobModal } from '@/features/cleaning-jobs/components/CancelJobModal'
import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'
import {
  canTransitionToCancelled,
  isJobCancelled,
} from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
import { CANCELLED_CLEANING_STATUS_ID } from '@/shared/status-stepper/lifecycleStatus'
```

Find:
```tsx
import { buildUpdateJobPayload } from '@/features/cleaning-jobs/utils/editJobPayload'
```

Replace with:
```tsx
import {
  buildUpdateJobPayload,
  type UpdateCleaningJobPayload,
} from '@/features/cleaning-jobs/utils/editJobPayload'
```

Find:
```tsx
  const [saving, setSaving] = useState(false)
  // True from the moment a save starts until it settles, so two quick clicks run one save.
  const savingRef = useRef(false)
```

Replace with:
```tsx
  const [saving, setSaving] = useState(false)
  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const [pendingCancelPayload, setPendingCancelPayload] = useState<UpdateCleaningJobPayload | null>(
    null,
  )
  // True from the moment a save starts until it settles, so two quick clicks run one save.
  const savingRef = useRef(false)
```

Find:
```tsx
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
      const markedDoneNow =
        job?.cleaning_status_id !== DONE_CLEANING_STATUS_ID &&
        payload.cleaning_status_id === DONE_CLEANING_STATUS_ID
      await updateCleaningJob(supabase, id, payload)
      await queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
      void message.success('Cleaning job saved')
      if (markedDoneNow) {
        await postDoneChecks.runPostDoneChecks(id, {
          onComplete: () => {
            void navigate('/cleaning-jobs')
          },
        })
      } else {
        void navigate('/cleaning-jobs')
      }
    } catch (error) {
      void message.error(jobSaveErrorMessage(error, 'change'))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }
```

Replace with:
```tsx
  async function persistJob(payload: UpdateCleaningJobPayload) {
    if (id === undefined || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      const markedDoneNow =
        job?.cleaning_status_id !== DONE_CLEANING_STATUS_ID &&
        payload.cleaning_status_id === DONE_CLEANING_STATUS_ID
      await updateCleaningJob(supabase, id, payload)
      await queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
      void message.success('Cleaning job saved')
      if (markedDoneNow) {
        await postDoneChecks.runPostDoneChecks(id, {
          onComplete: () => {
            void navigate('/cleaning-jobs')
          },
        })
      } else {
        void navigate('/cleaning-jobs')
      }
    } catch (error) {
      void message.error(jobSaveErrorMessage(error, 'change'))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  // The job is saved with its cleaning types and cleaners by update_cleaning_job.
  async function onFinish(values: EditJobFormValues) {
    if (id === undefined || savingRef.current) return
    let payload: UpdateCleaningJobPayload
    try {
      payload = buildUpdateJobPayload(values, timeZone)
    } catch {
      // The form's own validation should have stopped this; say so rather than do nothing.
      void message.error('Check the form and try again.')
      return
    }
    if (!isCancelled && payload.cleaning_status_id === CANCELLED_CLEANING_STATUS_ID) {
      setPendingCancelPayload(payload)
      return
    }
    await persistJob(payload)
  }
```

Find:
```tsx
  const formValues = Form.useWatch([], form)
  const formReady = useSaveReady(form, formValues)
  const canSave = formReady && filled
```

Replace with:
```tsx
  const isCancelled = isJobCancelled({ cleaning_status_id: job?.cleaning_status_id })
  const formValues = Form.useWatch([], form)
  const formReady = useSaveReady(form, formValues)
  const canSave = formReady && filled && !isCancelled
```

Find:
```tsx
  const { selectProps: statusSelectProps } = useSelect<CleaningStatus>({
    resource: 'cleaning_statuses',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'sort_order', order: 'asc' }],
    pagination: { mode: 'off' },
  })
```

Replace with:
```tsx
  const { selectProps: statusSelectProps } = useSelect<CleaningStatus>({
    resource: 'cleaning_statuses',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'sort_order', order: 'asc' }],
    pagination: { mode: 'off' },
  })
  const allowCancel = canTransitionToCancelled(job?.cleaning_status_id)
  const statusOptions = (statusSelectProps.options ?? []).map((opt) => ({
    ...opt,
    disabled: !isCancelled && opt.value === CANCELLED_CLEANING_STATUS_ID && !allowCancel,
  }))
```

Find:
```tsx
      {canSave ? null : (
        <Typography.Paragraph type="secondary" role="status" aria-live="polite">
          Fill in the required fields to save.
        </Typography.Paragraph>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isTwoCol ? 'minmax(0, 15fr) minmax(0, 9fr)' : 'minmax(0, 1fr)',
          gridTemplateRows: isTwoCol ? 'auto 1fr' : undefined,
          columnGap: 24,
          rowGap: 0,
          alignItems: 'start',
          maxWidth: 1600,
        }}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => void onFinish(values)}
          onValuesChange={(changed: Partial<EditJobFormValues>) => {
            if ('recurring_type_id' in changed && !changed.recurring_type_id) {
              form.setFieldsValue({ effective_from: undefined, effective_to: undefined })
            }
          }}
          style={{ display: 'contents' }}
        >
          <div style={{ gridColumn: 1, gridRow: isTwoCol ? '1 / span 2' : 1 }}>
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
```

Replace with:
```tsx
      {isCancelled ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="This cleaning job was cancelled"
          description={
            job?.cancellation_reason
              ? `Cancelled cleaning jobs cannot be edited. Reason: ${job.cancellation_reason}`
              : 'Cancelled cleaning jobs cannot be edited.'
          }
          action={
            <Space>
              <Button
                size="small"
                onClick={() => {
                  if (id) void navigate(`/cleaning-jobs/show/${id}`)
                }}
              >
                View job
              </Button>
              {job?.rescheduled_to_job_id ? (
                <Button
                  size="small"
                  type="primary"
                  icon={<CalendarOutlined />}
                  onClick={() => {
                    if (job.rescheduled_to_job_id) {
                      void navigate(`/cleaning-jobs/show/${job.rescheduled_to_job_id}`)
                    }
                  }}
                >
                  View rescheduled job
                </Button>
              ) : canCreateJob?.can === true && job ? (
                <Button
                  size="small"
                  type="primary"
                  icon={<CalendarOutlined />}
                  onClick={() => {
                    setRescheduleOpen(true)
                  }}
                >
                  Reschedule
                </Button>
              ) : null}
            </Space>
          }
        />
      ) : canSave ? null : (
        <Typography.Paragraph type="secondary" role="status" aria-live="polite">
          Fill in the required fields to save.
        </Typography.Paragraph>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isTwoCol ? 'minmax(0, 15fr) minmax(0, 9fr)' : 'minmax(0, 1fr)',
          gridTemplateRows: isTwoCol ? 'auto 1fr' : undefined,
          columnGap: 24,
          rowGap: 0,
          alignItems: 'start',
          maxWidth: 1600,
        }}
      >
        <Form
          form={form}
          layout="vertical"
          disabled={isCancelled}
          onFinish={(values) => void onFinish(values)}
          onValuesChange={(changed: Partial<EditJobFormValues>) => {
            if ('recurring_type_id' in changed && !changed.recurring_type_id) {
              form.setFieldsValue({ effective_from: undefined, effective_to: undefined })
            }
          }}
          style={{ display: 'contents' }}
        >
          <div style={{ gridColumn: 1, gridRow: isTwoCol ? '1 / span 2' : 1 }}>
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
                  <Select {...statusSelectProps} options={statusOptions} placeholder="Status" />
                </Form.Item>
              }
            />
```

Find:
```tsx
        {(() => {
          const savedRecurring = unwrapRecurringJob(job?.recurring_cleaning_jobs)
          if (!job || !savedRecurring?.recurring_types || !isLoaded) return null
```

Replace with:
```tsx
        {(() => {
          const savedRecurring = unwrapRecurringJob(job?.recurring_cleaning_jobs)
          if (isCancelled || !job || !savedRecurring?.recurring_types || !isLoaded) return null
```

Find:
```tsx
      <PostDoneChecksModal {...postDoneChecks.modalProps} />
    </Edit>
```

Replace with:
```tsx
      <CancelJobModal
        job={
          pendingCancelPayload && job
            ? {
                id: job.id,
                clientName: job.clients?.name ?? '',
                schedule: pendingCancelPayload.schedule,
              }
            : null
        }
        timeZone={timeZone}
        submitting={saving}
        onConfirm={async (reason) => {
          if (!pendingCancelPayload) return
          const payload = { ...pendingCancelPayload, cancellation_reason: reason }
          setPendingCancelPayload(null)
          await persistJob(payload)
        }}
        onClose={() => {
          setPendingCancelPayload(null)
        }}
      />
      <RescheduleJobModal
        key={rescheduleOpen && job ? job.id : 'closed'}
        job={
          rescheduleOpen && job
            ? {
                id: job.id,
                clientName: job.clients?.name ?? '',
                schedule: job.schedule,
              }
            : null
        }
        timeZone={timeZone}
        onClose={() => {
          setRescheduleOpen(false)
        }}
      />
      <PostDoneChecksModal {...postDoneChecks.modalProps} />
    </Edit>
```

#### Step 13. Add Vitest unit/component tests for List, Show, Edit, StatusSelect, and Feedback readOnly

1. Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`:

Find:
```ts
    {
      id: '10000000-0000-0000-0000-000000000004',
      name: 'Done',
      color_motif: 'green',
      sort_order: 4,
    },
  ],
```

Replace with:
```ts
    {
      id: '10000000-0000-0000-0000-000000000004',
      name: 'Done',
      color_motif: 'green',
      sort_order: 4,
    },
    {
      id: '10000000-0000-0000-0000-000000000005',
      name: 'Cancelled',
      color_motif: 'red',
      sort_order: 5,
    },
  ],
```

Find:
```ts
  it('writes payment_status sort to the URL when the Payment Status header is clicked', async () => {
    renderList()
    await user.click(screen.getByRole('columnheader', { name: /Payment Status/ }))
    expect(screen.getByTestId('search')).toHaveTextContent('sort=payment_status&dir=asc')
  })
})
```

Replace with:
```ts
  it('writes payment_status sort to the URL when the Payment Status header is clicked', async () => {
    renderList()
    await user.click(screen.getByRole('columnheader', { name: /Payment Status/ }))
    expect(screen.getByTestId('search')).toHaveTextContent('sort=payment_status&dir=asc')
  })

  it('disables inline edits on Cancelled rows and shows Reschedule or View rescheduled job', async () => {
    statusMock.canEdit = true
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: 'j-cancel-1',
            client_name: 'Xavier Ashby',
            status_id: '10000000-0000-0000-0000-000000000005',
            status_name: 'Cancelled',
            status_color: 'red',
            rescheduled_to_job_id: null,
          }),
          job({
            id: 'j-cancel-2',
            client_name: 'Yara Bexley',
            status_id: '10000000-0000-0000-0000-000000000005',
            status_name: 'Cancelled',
            status_color: 'red',
            rescheduled_to_job_id: 'j-new-2',
          }),
        ],
        total: 2,
      },
      isFetching: false,
      error: null,
    })
    renderList()

    expect(screen.queryByRole('button', { name: 'Change status of Xavier Ashby' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Change assignees of Xavier Ashby' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Change cleaning type of Xavier Ashby' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add feedback' })).toBeNull()

    expect(screen.getByRole('button', { name: 'Reschedule Xavier Ashby' })).toBeInTheDocument()
    const viewLink = screen.getByRole('button', { name: 'View rescheduled job for Yara Bexley' }).closest('a')
    expect(viewLink).toHaveAttribute('href', '/cleaning-jobs/show/j-new-2')

    await user.click(screen.getByRole('button', { name: 'Reschedule Xavier Ashby' }))
    expect(await screen.findByRole('dialog', { name: 'Reschedule cleaning job' })).toBeInTheDocument()
  })

  it('disables the Cancelled option in Status popover when job is Done and allows it when Confirmed', async () => {
    statusMock.canEdit = true
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: 'j-done',
            client_name: 'Xavier Ashby',
            status_id: '10000000-0000-0000-0000-000000000004',
            status_name: 'Done',
            status_color: 'green',
          }),
          job({
            id: 'j-conf',
            client_name: 'Yara Bexley',
            status_id: '10000000-0000-0000-0000-000000000002',
            status_name: 'Confirmed',
            status_color: 'cyan',
          }),
        ],
        total: 2,
      },
      isFetching: false,
      error: null,
    })
    renderList()

    await user.click(screen.getByRole('button', { name: 'Change status of Xavier Ashby' }))
    expect(await screen.findByRole('button', { name: 'Cancelled' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Change status of Yara Bexley' }))
    const enabledButtons = await screen.findAllByRole('button', { name: 'Cancelled' })
    const confirmCancelButton = enabledButtons.at(-1)
    expect(confirmCancelButton).toBeEnabled()
    await user.click(confirmCancelButton!)

    expect(
      await screen.findByRole('dialog', { name: "Cancel Yara Bexley's cleaning job?" }),
    ).toBeInTheDocument()
    expect(statusMock.mutate).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Cancellation reason'), 'Client out of town')
    await user.click(screen.getByRole('button', { name: 'Cancel job' }))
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

2. Edit `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`:

Find:
```tsx
      expect(screen.getByText('Invoices')).toBeInTheDocument()
      expect(screen.getByText('TT-20261201-01 ($75.50)')).toBeInTheDocument()
    })
  })
})
```

Replace with:
```tsx
      expect(screen.getByText('Invoices')).toBeInTheDocument()
      expect(screen.getByText('TT-20261201-01 ($75.50)')).toBeInTheDocument()
    })
  })

  it('locks a Cancelled job, hides Edit and recurring actions, and offers Reschedule or View rescheduled job', async () => {
    canMock.canCreateJob = true
    canMock.canEditJob = true
    useCleaningJobUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'u1',
          cleaning_job_id: JOB_ID,
          old_status_id: null,
          new_status_id: '10000000-0000-0000-0000-000000000001',
          changed_by: null,
          created_at: '2026-11-24T09:00:00+00:00',
        },
        {
          id: 'u2',
          cleaning_job_id: JOB_ID,
          old_status_id: '10000000-0000-0000-0000-000000000001',
          new_status_id: '10000000-0000-0000-0000-000000000005',
          changed_by: null,
          created_at: '2026-11-25T09:00:00+00:00',
        },
      ],
      isLoading: false,
    })
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        cleaning_status_id: '10000000-0000-0000-0000-000000000005',
        cleaning_statuses: { name: 'Cancelled', color_motif: 'red' },
        cancellation_reason: 'Client travelling',
        rescheduled_to_job_id: null,
        recurring_cleaning_jobs: {
          id: 'r1',
          recurring_type_id: 'rt-w',
          effective_period: '[2026-12-01,2027-01-31]',
          next_cleaning_job_id: null,
          recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
        },
      },
      query: { isLoading: false },
    })

    const { unmount } = renderShow()
    expect(
      screen.getByText('This cleaning job was cancelled and cannot be edited.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Reason: Client travelling')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByText('Duplicate recurring clean')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add feedback/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reschedule/ })).toBeInTheDocument()
    expect(screen.getByText('Nov 25, 2026')).toBeInTheDocument()
    unmount()

    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        cleaning_status_id: '10000000-0000-0000-0000-000000000005',
        cleaning_statuses: { name: 'Cancelled', color_motif: 'red' },
        rescheduled_to_job_id: 'e3000000-0000-0000-0000-000000000099',
      },
      query: { isLoading: false },
    })
    renderShow()
    const links = screen.getAllByRole('link', { name: /View rescheduled job/ })
    expect(links.length).toBeGreaterThanOrEqual(1)
    expect(links[0]).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/e3000000-0000-0000-0000-000000000099',
    )
    expect(screen.queryByRole('button', { name: 'Reschedule' })).not.toBeInTheDocument()
  })
})
```

3. Edit `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`:

Find:
```tsx
import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'
```

Replace with:
```tsx
import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'
import { CANCELLED_CLEANING_STATUS_ID } from '@/shared/status-stepper/lifecycleStatus'
```

Find:
```tsx
    expect(vi.mocked(updateCleaningJob).mock.calls[0]?.[2]).toMatchObject({
      recurring_type_id: 'rt-weekly',
    })
  })
})
```

Replace with:
```tsx
    expect(vi.mocked(updateCleaningJob).mock.calls[0]?.[2]).toMatchObject({
      recurring_type_id: 'rt-weekly',
    })
  })

  it('disables editing on a Cancelled job and offers View job / Reschedule', async () => {
    useOne.mockReturnValue({
      result: {
        ...job,
        cleaning_status_id: CANCELLED_CLEANING_STATUS_ID,
        cancellation_reason: 'Client moving',
        rescheduled_to_job_id: null,
      },
      query: { isLoading: false },
    })
    render(<CleaningJobEdit />)

    expect(await screen.findByText('This cleaning job was cancelled')).toBeInTheDocument()
    expect(
      screen.getByText('Cancelled cleaning jobs cannot be edited. Reason: Client moving'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(screen.getByLabelText('Pets')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'View job' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reschedule/ })).toBeInTheDocument()
  })

  it('opens CancelJobModal before saving when changing status to Cancelled', async () => {
    useSelect.mockImplementation((args: { resource: string }) => ({
      selectProps: {
        options:
          args.resource === 'cleaning_statuses'
            ? [
                { label: 'Booked', value: '10000000-0000-0000-0000-000000000001' },
                { label: 'Cancelled', value: CANCELLED_CLEANING_STATUS_ID },
              ]
            : (OPTIONS[args.resource] ?? []),
        showSearch: true,
      },
    }))
    useOne.mockReturnValue({
      result: { ...job, cleaning_status_id: '10000000-0000-0000-0000-000000000001' },
      query: { isLoading: false },
    })
    render(<CleaningJobEdit />)

    await waitForSaveEnabled()
    await user.click(screen.getByLabelText('Status'))
    await user.click(await screen.findByTitle('Cancelled'))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByRole('dialog', { name: "Cancel Xavier Ashby's cleaning job?" }),
    ).toBeInTheDocument()
    expect(updateCleaningJob).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Cancellation reason'), 'Schedule conflict')
    await user.click(screen.getByRole('button', { name: 'Cancel job' }))

    await waitFor(() => {
      expect(vi.mocked(updateCleaningJob)).toHaveBeenCalledWith(
        expect.anything(),
        job.id,
        expect.objectContaining({
          cleaning_status_id: CANCELLED_CLEANING_STATUS_ID,
          cancellation_reason: 'Schedule conflict',
        }),
      )
    })
  })

  it('disables the Cancelled status option when the job is Done', async () => {
    useSelect.mockImplementation((args: { resource: string }) => ({
      selectProps: {
        options:
          args.resource === 'cleaning_statuses'
            ? [
                { label: 'Done', value: DONE_CLEANING_STATUS_ID },
                { label: 'Cancelled', value: CANCELLED_CLEANING_STATUS_ID },
              ]
            : (OPTIONS[args.resource] ?? []),
        showSearch: true,
      },
    }))
    useOne.mockReturnValue({
      result: { ...job, cleaning_status_id: DONE_CLEANING_STATUS_ID },
      query: { isLoading: false },
    })
    render(<CleaningJobEdit />)

    await waitForSaveEnabled()
    await user.click(screen.getByLabelText('Status'))
    const cancelledOption = await screen.findByTitle('Cancelled')
    expect(cancelledOption).toHaveAttribute('aria-disabled', 'true')
  })
})
```

4. Edit `src/features/cleaning-jobs/components/FeedbackModal.test.tsx`:

Find:
```tsx
  it('calls onClose when the modal is dismissed', async () => {
    const onClose = vi.fn()
    render(<FeedbackModal job={job} timeZone="UTC" onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: /close/i }))
    expect(onClose).toHaveBeenCalled()
  })
})
```

Replace with:
```tsx
  it('calls onClose when the modal is dismissed', async () => {
    const onClose = vi.fn()
    render(<FeedbackModal job={job} timeZone="UTC" onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: /close/i }))
    expect(onClose).toHaveBeenCalled()
  })

  it('hides New feedback and Update buttons when readOnly is true', () => {
    render(<FeedbackModal job={job} timeZone="UTC" readOnly onClose={vi.fn()} />)
    expect(screen.getByText('Missed the oven')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New feedback' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Update' })).toBeNull()
  })
})
```

**Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`
**Expect:** All Vitest suites pass with 0 failures and without `.env.local`.

#### Step 13b. Update `e2e/cleaning-jobs.spec.ts` for seeded `Cancelled` jobs (`T3C-S124`, `T3C-F123`)

Edit `e2e/cleaning-jobs.spec.ts`:

Find:
```ts
  test('sorts by Status in life-cycle order and back', async ({ page }) => {
    await openCleaningJobs(page)

    // Column 2 is Status (see the header test). A lower number is earlier in the life cycle.
    const lifeCycle = ['Booked', 'Confirmed', 'In Progress', 'Done']
```

Replace with:
```ts
  test('shows seeded Cancelled jobs when filtered by Cancelled status', async ({ page }) => {
    const cancelled = '10000000-0000-0000-0000-000000000005'
    await page.goto(`/cleaning-jobs?status=${cancelled}`)

    const chips = page.getByRole('group', { name: 'Active filters' })
    await expect(chips.getByText('Status: Cancelled')).toBeVisible({ timeout: 15_000 })
    await expect(dataRows(page)).toHaveCount(2)
    for (const text of await dataRows(page).locator('td:nth-child(3)').allTextContents()) {
      expect(text.trim()).toBe('Cancelled')
    }
  })

  test('sorts by Status in life-cycle order and back', async ({ page }) => {
    await openCleaningJobs(page)

    // Column 2 is Status (see the header test). A lower number is earlier in the life cycle.
    const lifeCycle = ['Booked', 'Confirmed', 'In Progress', 'Done', 'Cancelled']
```

Find:
```ts
    await header.click()
    await expect(header).toHaveAttribute('aria-sort', 'descending')
    await expect(firstStatus).toHaveText('Done')
```

Replace with:
```ts
    await header.click()
    await expect(header).toHaveAttribute('aria-sort', 'descending')
    await expect(firstStatus).toHaveText('Cancelled')
```

---

### Phase 4: Architecture documentation & full validation gate

#### Step 14. Document decision in `docs/architecture/0028-Cancelled-Cleaning-Job-And-Reschedule.md` and link in `AGENTS.md`

1. Create `docs/architecture/0028-Cancelled-Cleaning-Job-And-Reschedule.md` with exactly this content:

```markdown
# 0028 Cancelled cleaning job status and reschedule

- Ticket: T3C-B122 (backend), T3C-F123 (frontend), T3C-S124 (seed)
- Plan: `.agents/plans/T3C-B122-F123-S124-Cancelled-Status-And-Reschedule.md`
- Date: 2026-12-27
- Status: implemented
- Builds on: [0003 Cleaning job data model](0003-Cleaning-Job-Data-Model.md), [0025 Recurring cleaning jobs](0025-Recurring-Cleaning-Jobs.md), [0027 Status updates and lifecycle stepper](0027-Cleaning-Job-And-Invoice-Status-Updates.md)

## Decision

- **`Cancelled` status (`0101`):** Added `'Cancelled'` (`10000000-0000-0000-0000-000000000005`, `color_motif = 'red'`, `sort_order = 5`) to `public.cleaning_statuses` and `supabase/seeds/04_cleaning_statuses.sql`. Also added nullable `cleaning_jobs.cancellation_reason` (`text`, max 500 chars), which can only be set when entering `Cancelled` and is locked thereafter.
- **Local seed data (`T3C-S124`, `29_cancelled_cleaning_jobs.sql`):** Seeds two `Cancelled` cleaning jobs (`e3000000-...0901` un-rescheduled with reason `'Client out of town'`, `e3000000-...0902` with reason `'Requested reschedule to January'` and rescheduled to `e3000000-...0903`) after `27_cleaning_job_updates.sql` so Page 1 and the `Cancelled` status filter display cancelled and rescheduled rows out of the box without altering `13_cleaning_jobs.sql`.
- **Transition and immutability rules (`0101`):**
  - Only `Booked` (`...0001`), `Confirmed` (`...0002`), and `In Progress` (`...0003`) jobs can transition to `Cancelled`. New jobs cannot be created as `Cancelled`.
  - Once `Cancelled`, a job (`cancellation_reason`, `rescheduled_to_job_id`, and all job fields) and its child records (`cleaning_job_assignments`, `cleaning_job_cleaning_types`, `cleaning_job_areas`, `cleaning_job_items`, `cleaning_feedbacks`, `recurring_cleaning_jobs`, and new `invoice_cleaning_jobs` links) are permanently locked by database triggers and mutation RPCs (`set_cleaning_job_status`, `update_cleaning_job`, `set_cleaning_job_cleaners`, `set_cleaning_job_cleaning_types`, `set_cleaning_job_recurring_settings`, `schedule_next_cleaning_job`).
  - `get_cleaners_hours` excludes `Cancelled` jobs so cancelled cleans do not count toward cleaner utilization.
- **One-time reschedule via duplication (`reschedule_cancelled_cleaning_job`):**
  - `cleaning_jobs.rescheduled_to_job_id` links each cancelled job to at most one replacement `Booked` job.
  - `reschedule_cancelled_cleaning_job(p_source_job_id, p_schedule, p_time_zone)` copies job details, cleaning types, and recurring series metadata into a new `Booked` job with cleaners unassigned (`cleaners_needed = 1`) and `cancellation_reason = null`, rejects past dates, and sets `rescheduled_to_job_id` on the source job under transaction-local `app.rescheduling_job_id`.
- **UI & `StatusStepper` (`T3C-F123`):**
  - `buildJobLifecycleSteps` renders the `Cancelled` (`error`) step only when the job is `Cancelled` (showing completed pre-cancellation steps without payment steps), and hides the `Cancelled` step completely on non-cancelled jobs.
  - Cancelling from `CleaningJobStatusSelect` (List) or `CleaningJobEdit` opens `CancelJobModal` to confirm irreversibility and capture an optional `cancellation_reason`.
  - `CleaningJobList`, `CleaningJobShow`, and `CleaningJobEdit` disable edits on cancelled jobs, surface `cancellation_reason` (tooltip on List, banner on Show/Edit), and provide `RescheduleJobModal` (or a `View rescheduled job` link once rescheduled).
```

2. Edit `AGENTS.md`:

Find:
```markdown
- Cleaning jobs: [0003 Data model](docs/architecture/0003-Cleaning-Job-Data-Model.md), [0004 List function and hooks](docs/architecture/0004-Cleaning-Jobs-List-Function.md), [0005 Preferred time zone](docs/architecture/0005-Preferred-Time-Zone.md), [0011 Create cleaning job function](docs/architecture/0011-Create-Cleaning-Job-Function.md), [0027 Status updates and lifecycle stepper](docs/architecture/0027-Cleaning-Job-And-Invoice-Status-Updates.md). Saving an edit: `update_cleaning_job` in `supabase/migrations/0050_update_cleaning_job.sql`.
```

Replace with:
```markdown
- Cleaning jobs: [0003 Data model](docs/architecture/0003-Cleaning-Job-Data-Model.md), [0004 List function and hooks](docs/architecture/0004-Cleaning-Jobs-List-Function.md), [0005 Preferred time zone](docs/architecture/0005-Preferred-Time-Zone.md), [0011 Create cleaning job function](docs/architecture/0011-Create-Cleaning-Job-Function.md), [0027 Status updates and lifecycle stepper](docs/architecture/0027-Cleaning-Job-And-Invoice-Status-Updates.md), [0028 Cancelled status and reschedule](docs/architecture/0028-Cancelled-Cleaning-Job-And-Reschedule.md). Saving an edit: `update_cleaning_job` in `supabase/migrations/0050_update_cleaning_job.sql`.
```

#### Step 15. Format check and full test gate

```bash
pnpm format:check && pnpm test:all
```

**Gate:** `pnpm format:check && pnpm test:all`
**Expect:** Prettier check, ESLint, TypeScript (`tsc -b`), Vitest, pgTAP (`supabase test db`), Deno edge function tests, and Playwright E2E all pass with exit code 0.

---

## Rollback

- Before merging, revert branch `feat/T3C-B122-F123-S124-Cancelled-Status-And-Reschedule` and restore `main`.
- If a rollback migration is ever required on a hosted DB after merge: drop triggers `cleaning_jobs_enforce_cancelled_rules` and `*_block_cancelled`, drop `reschedule_cancelled_cleaning_job`, restore `get_cleaning_jobs`, `get_cleaners_hours`, `set_cleaning_job_status` (3 args), `update_cleaning_job`, `set_cleaning_job_cleaners`, `set_cleaning_job_cleaning_types`, `set_cleaning_job_recurring_settings`, `schedule_next_cleaning_job`, drop `cleaning_jobs.rescheduled_to_job_id` and `cleaning_jobs.cancellation_reason`, and delete `'10000000-0000-0000-0000-000000000005'` (only if no rows reference it).

## Conventional commits

Branch: `feat/T3C-B122-F123-S124-Cancelled-Status-And-Reschedule`
PR title: `feat(web,db): add Cancelled cleaning status and reschedule flow`

1. `feat(db): add Cancelled cleaning status, immutability, reschedule RPC, and seeds`
   - Files: `supabase/migrations/0101_cancelled_cleaning_status_and_reschedule.sql`, `supabase/seeds/04_cleaning_statuses.sql`, `supabase/seeds/29_cancelled_cleaning_jobs.sql`, `supabase/config.jsonc`, `src/types/database.types.ts`, `src/types/db.ts`
   - Footer: `Refs: T3C-B122, T3C-S124` + `Co-Authored-By: ...`
2. `test(db): add pgTAP tests for Cancelled status, reschedule, and seeds`
   - Files: `supabase/tests/database/cancelled_cleaning_job.test.sql`, `supabase/tests/database/cleaning_statuses.test.sql`, `supabase/tests/database/color_motifs.test.sql`, `supabase/tests/database/get_cleaners_hours.test.sql`, `supabase/tests/database/get_cleaning_jobs_status_sort.test.sql`, `supabase/tests/database/get_cleaning_jobs_date_range.test.sql`, `supabase/tests/database/get_cleaning_jobs_status.test.sql`, `supabase/tests/database/get_cleaning_jobs.test.sql`, `supabase/tests/database/properties.test.sql`, `supabase/tests/database/remove_cleaner_company_keeps_jobs.test.sql`, `supabase/tests/database/seed_cleaning_jobs.test.sql`, `supabase/tests/database/seed_cleaning_job_areas_items.test.sql`
   - Footer: `Refs: T3C-B122, T3C-S124` + `Co-Authored-By: ...`
3. `feat(web): support Cancelled status in stepper and reschedule flow`
   - Files: `src/shared/status-stepper/lifecycleStatus.ts`, `src/features/cleaning-jobs/utils/cleaningJobStatusRules.ts`, `src/features/cleaning-jobs/utils/editJobPayload.ts`, `src/features/cleaning-jobs/api/rescheduleCleaningJob.ts`, `src/features/cleaning-jobs/api/setCleaningJobStatus.ts`, `src/features/cleaning-jobs/hooks/useRescheduleCleaningJob.ts`, `src/features/cleaning-jobs/components/CancelJobModal.tsx`, `src/features/cleaning-jobs/components/RescheduleJobModal.tsx`, `src/features/cleaning-jobs/components/CleaningJobStatusSelect.tsx`, `src/features/cleaning-jobs/components/FeedbackModal.tsx`, `src/features/cleaning-jobs/components/JobFeedbackSection.tsx`, `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`, `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx`
   - Footer: `Refs: T3C-F123` + `Co-Authored-By: ...`
4. `test(web,e2e): add tests for Cancelled status locking, reschedule UI, and seeded list`
   - Files: `src/shared/status-stepper/lifecycleStatus.test.ts`, `src/shared/status-stepper/StatusStepper.test.tsx`, `src/features/cleaning-jobs/utils/cleaningJobStatusRules.test.ts`, `src/features/cleaning-jobs/api/rescheduleCleaningJob.test.ts`, `src/features/cleaning-jobs/api/setCleaningJobStatus.test.ts`, `src/features/cleaning-jobs/hooks/useRescheduleCleaningJob.test.tsx`, `src/features/cleaning-jobs/components/CancelJobModal.test.tsx`, `src/features/cleaning-jobs/components/RescheduleJobModal.test.tsx`, `src/features/cleaning-jobs/components/FeedbackModal.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobShow.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`, `src/features/cleaning-jobs/utils/invoiceCreateUrl.test.ts`, `e2e/cleaning-jobs.spec.ts`
   - Footer: `Refs: T3C-F123, T3C-S124` + `Co-Authored-By: ...`
5. `docs(agents): document Cancelled status architecture and plan`
   - Files: `docs/architecture/0028-Cancelled-Cleaning-Job-And-Reschedule.md`, `AGENTS.md`, `.agents/plans/T3C-B122-F123-S124-Cancelled-Status-And-Reschedule.md`
   - Footer: `Refs: T3C-B122, T3C-F123, T3C-S124` + `Co-Authored-By: ...`
