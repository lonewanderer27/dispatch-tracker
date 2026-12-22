# T3C-B97, T3C-F98 Cleaner hours RPC, hook, and capacity progress bar

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Note any pre-existing uncommitted files in `git status --short` (`deno.lock`, `package.json`, `.claude/plans/T3C-B32-Logs-Table.md`, `.claude/plans/T3C-B56-Logs-Seed.md`, `e2e/demo/`, `playwright.demo.config.ts`) and never stage or overwrite them. Every new file below is given in full and every edit as an exact find and replace: copy them byte for byte.

## User stories

- **T3C-B97** (Cleaning Jobs / Cleaner Hours, Medium): Create `get_cleaners_hours(p_date_from, p_date_to, p_time_zone, p_cleaning_status_ids)` RPC that reads each cleaner's allotted hours from `cleaners_hours`, sums `est_hours` per cleaning status from assigned `cleaning_jobs` within `[p_date_from, p_date_to]` in `p_time_zone` (optionally filtered by `p_cleaning_status_ids`) into `hours_by_status jsonb`, computes booked/scheduled utilization percentage `utilization` against the summed hours, and returns `(cleaner_id, hours_by_status, utilization)`.
- **T3C-F98** (Cleaning Jobs / Cleaner Hours, Medium; pre-req `T3C-B97`): Create a React Query hook calling `get_cleaners_hours` and display a 0–100 storage-analyzer-style utilization progress bar behind each cleaner item on the Create and Edit Cleaning Job screens with a tooltip showing `% utilized` and the scheduled hours breakdown.

## Why

Dispatchers assigning cleaners on Create and Edit Cleaning Job need to see how much of each cleaner's weekly capacity is already utilized for the scheduled job's week without opening the Cleaners screen. Computing per-status hours (`hours_by_status`) and booked/scheduled `utilization` in PostgreSQL in the user's preferred time zone keeps schedule boundaries consistent with `get_cleaning_jobs`, while showing a 0–100 utilization bar (green → amber → red as usage climbs) and total scheduled hours breakdown in `CleanerAssignment` makes workload scannable at a glance.

## Facts (verified 2026-12-21)

1. `main` is at commit `70f875a`. Latest migration is `supabase/migrations/0086_cleaners_hours.sql`; next free migration number is **`0087`**.
2. `supabase/migrations/0086_cleaners_hours.sql:8-15` defines `public.cleaners_hours (id uuid, cleaner_id uuid, hours integer check (hours >= 0), effective_period daterange check (not isempty(effective_period)))` with non-overlapping `effective_period` per `cleaner_id`, RLS enabled, and `app_permissions` rows (`read = true` for Admin, User, and Super Admin).
3. `supabase/migrations/0022_cleaning_jobs.sql:3-17` defines `public.cleaning_jobs` with `schedule timestamptz not null` and `est_hours integer not null check (est_hours > 0)`. `supabase/migrations/0024_cleaning_job_assignments.sql:3-8` defines `public.cleaning_job_assignments` with `unique (cleaning_job_id, cleaner_id)`.
4. `supabase/migrations/0027_profiles_preferred_time_zone.sql:5-15` defines `public.is_valid_time_zone(tz text)` (granted to `authenticated`). `supabase/migrations/0080_invoices_ui_helpers.sql:86,147,170-174,225-226` passes `p_cleaning_status_ids uuid[] default null` (where `null` or `'{}'` means no filter), validates `p_time_zone` with `is_valid_time_zone`, and converts date bounds using `p_date_from::timestamp at time zone v_tz` and `(p_date_to + 1)::timestamp at time zone v_tz`.
5. `src/types/db.ts:52-58` derives `JobCleaner` and `ClientFeedback` from `Database['public']['Functions']` (using `Omit<..., ...>` when a column returned by `returns table` can be `null`).
6. `src/features/cleaning-jobs/utils/cleaningJobKeys.ts:6-17` defines `cleaningJobKeys` (`all: ['cleaning-jobs'] as const`) and `STALE_TIME_MS = 30_000`.
7. `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx:35-36,144-156` watches `companyId` and `clientId` and passes them to `<JobCleanersFields />`. `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx:64-71,218-230` watches `contact_id` and passes `companyId`, `clientId`, and `keptCleaners` to `<JobCleanersFields />`. Both pages already call `usePreferredTimeZone()` returning `{ timeZone, isLoaded }`.
8. `src/features/cleaning-jobs/utils/createJobPayload.ts:50-52` and `src/features/cleaning-jobs/utils/editJobForm.ts:40-42` store `schedule` in the Ant Design `Form` as a `Dayjs` whose wall-clock `YYYY-MM-DD` matches the calendar date in the user's preferred `timeZone`.
9. `src/features/cleaning-jobs/components/JobCleanersFields.tsx:6-35` wraps `<CleanerAssignment />`. `src/features/cleaning-jobs/components/CleanerAssignment.tsx:37-124` renders an Ant Design `Transfer` component with `render={(item) => ...}` and `className={stacked ? 'cleaner-transfer-stacked' : undefined}`.
10. `src/features/cleaning-jobs/components/CleanerAssignment.test.tsx:88-90,141-147,180-187` asserts exact text `'Amy Lee Brown'`, `'Zed Adams'`, `'Cal Out'`, `'No longer with the company'`, and `filterOption` matching by name only.
11. `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`, `CleaningJobCreate.cleaners.test.tsx`, `CleaningJobCreate.save.test.tsx`, `CleaningJobCreate.newClient.test.tsx`, and `CleaningJobEdit.test.tsx` do not wrap renders in `<QueryClientProvider>` and mock `PreferredStar` directly so `useSetClientPreferredCleaner` (which imports `supabase` and `useQueryClient`) is not invoked in page tests.
12. `.prettierrc.json` uses `"semi": false`, `"singleQuote": true`, `"trailingComma": "all"`, `"printWidth": 100`. `eslint.config.js` enables `strictTypeChecked` and `stylisticTypeChecked`, forbids `../` imports, and forbids cross-feature imports.

## Decisions already made (do not reopen)

- **Per-status hours, status filter & utilization (`T3C-B97`):**
  - `p_cleaning_status_ids uuid[] default null` filters `cleaning_jobs` by `j.cleaning_status_id = any (p_cleaning_status_ids)` when non-empty (`null` or `'{}'::uuid[]` means include all statuses, matching `get_cleaning_jobs`).
  - `hours_by_status` is a `jsonb` object keyed by `cleaning_statuses.name` containing the summed `cleaning_jobs.est_hours` (`integer`, `0` when none or filtered out) for every status in `public.cleaning_statuses` within `[p_date_from 00:00, p_date_to + 1 day 00:00)` in `v_tz` (e.g. `{"Booked": 6, "Confirmed": 4, "In Progress": 0, "Done": 0}`).
  - `allotted_hours` = `cleaners_hours.hours` active for the cleaner.
  - `total_hours` = total `est_hours` across the matching cleaning statuses in that window.
  - When no `cleaners_hours` row overlaps `[p_date_from, p_date_to]`, the cleaner is still returned with `utilization = null`.
  - When `hours = 0`, `utilization = 100` if `total_hours > 0`, else `0`.
  - Otherwise `utilization = least(100::numeric, round((total_hours::numeric * 100) / hours, 2))` (booked/scheduled utilization percentage, capped at `100` when overbooked; 0–100 scale).
- **Multiple `cleaners_hours` rows overlapping `[p_date_from, p_date_to]`:** Select `distinct on (ch.cleaner_id)` where `ch.effective_period && daterange(p_date_from, p_date_to, '[]')`, preferring the row active on `p_date_from` (`(ch.effective_period @> p_date_from) desc`), falling back to the earliest overlapping row (`lower(ch.effective_period) asc nulls first`) when an assignment starts mid-week.
- **RPC signature & security (`T3C-B97`):** `public.get_cleaners_hours(p_date_from date, p_date_to date, p_time_zone text default 'America/Edmonton', p_cleaning_status_ids uuid[] default null)` runs `stable`, `security invoker`, `set search_path = public`, validates non-null dates (`22004`), `p_date_from <= p_date_to` (`22023`), and `public.is_valid_time_zone(v_tz)` (`22023`), and grants execute only to `authenticated`.
- **Date window in Create / Edit Cleaning Job (`T3C-F98`):** Watch `schedule` in `CleaningJobCreate` and `CleaningJobEdit` and derive the **Monday–Sunday** calendar week (`YYYY-MM-DD` to `YYYY-MM-DD`) containing `schedule` using `cleanerHoursWeek(schedule)`. Until both `companyId`, a valid `schedule`, and `isLoaded` (`timeZone`) are ready, `useCleanersHours` stays disabled and the cleaner rows omit the capacity bar.
- **Cleaner item UI (`T3C-F98`):** Keep `item.title` (`cleanerLabel(cleaner)`) in its own `<span>` on the header line alongside the optional `No longer with the company` tag and `<PreferredStar />`, paint an inset 0–100 utilization progress track behind the row (`role="progressbar"`), and show a `<Tooltip>` with the utilization and scheduled hours across all statuses (`totalHours` = sum of `hours_by_status`, plus per-status breakdown for non-zero statuses):
  - Colors follow a storage-analyzer scale: `< 50%` green (`rgba(82, 196, 26, 0.16)`), `50%–79%` amber (`rgba(250, 173, 20, 0.2)`), `>= 80%` red (`rgba(255, 77, 79, 0.16)`).
  - If `utilization === null`: no bar; tooltip says `Hours not set` (or `Hours not set · Xh (Booked: ...)` when `totalHours > 0`).
  - If `utilization !== null`: bar width `{percent}%`; tooltip says `{percent}% utilized · 0h booked` (when `totalHours === 0`) or `{percent}% utilized · {totalHours}h ({statusBreakdown})`.

### Open questions (does not block)

- **Seed / hosted data coverage:** `25_cleaners_hours.sql` seeds `[2026-11-01,)` locally. Cleaners on hosted environments without a `cleaners_hours` row show `Hours not set` until operations records their weekly hours.

## Out of scope

- Passing `cleaningStatusIds` on the Create / Edit Cleaning Job screens (they query all statuses so `utilization` and the tooltip reflect total scheduled load across all statuses; the optional `p_cleaning_status_ids` / `cleaningStatusIds` parameter is wired for upcoming stories).
- Editing a cleaner's allotted capacity hours directly inside the Cleaning Job form (managed from the Cleaners list and Cleaner Edit screens).
- New Playwright e2e specs (keep the lean e2e suite small per `docs/architecture/0012-E2E-Test-Scope.md`; SQL logic is tested by pgTAP and UI/hooks/helpers by Vitest).

---

## Steps

### Phase 1: `get_cleaners_hours` RPC and pgTAP tests (`T3C-B97`)

#### Step 0. Branch and baseline

```bash
git status --short && git switch -c feat/T3C-B97-F98-Cleaner-Hours && ls -1 supabase/migrations | tail -n 3 && pnpm db:start
```

**Expect:**

- `git status --short` shows only pre-existing dirty files noted at the top (no unexpected changes in `src/` or `supabase/`).
- Branch switches to `feat/T3C-B97-F98-Cleaner-Hours`.
- Last migration listed is `0086_cleaners_hours.sql`.
- `pnpm db:start` succeeds (local Supabase stack running).

**Otherwise stop and report.**

#### Step 1. Create `supabase/migrations/0087_get_cleaners_hours.sql`

Create `supabase/migrations/0087_get_cleaners_hours.sql` with:

```sql
-- 0087_get_cleaners_hours: compute each cleaner's rendered hours per cleaning status and
-- booked/scheduled utilization (%) over a date range [p_date_from, p_date_to] in p_time_zone.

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
  v_tz   text := coalesce(p_time_zone, 'America/Edmonton');
  v_from timestamptz;
  v_to   timestamptz;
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
    -- Prefer the period active at p_date_from when a cleaner's capacity changes mid-range;
    -- otherwise fall back to the earliest overlapping period in [p_date_from, p_date_to].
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
    cross join public.cleaning_statuses s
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

revoke execute on function public.get_cleaners_hours(date, date, text, uuid[]) from public, anon;
grant  execute on function public.get_cleaners_hours(date, date, text, uuid[]) to authenticated;
```

**Gate:**

```bash
pnpm db:reset
```

**Expect:** Local database resets cleanly, applies `0087_get_cleaners_hours.sql`, and regenerates `src/types/database.types.ts` including `get_cleaners_hours`.

#### Step 2. Create pgTAP test `supabase/tests/database/get_cleaners_hours.test.sql`

Create `supabase/tests/database/get_cleaners_hours.test.sql` with:

```sql
-- pgTAP: get_cleaners_hours RPC. Access, validation, time zones, capacity & edge cases.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
-- Alice has User role; Eve has no role.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('eeeeeeee-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'eve@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002'
  where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
update public.profiles set role_id = null
  where id = 'eeeeeeee-0000-0000-0000-00000000000e';

-- Fixtures placed in an isolated future week (2099-01-05 Mon .. 2099-01-11 Sun) so seeded rows
-- never overlap the test jobs.
insert into public.companies (id, name) values
  ('c0000000-0000-0000-0000-000000000097', 'Hours RPC Co');
insert into public.clients (id, company_id, name) values
  ('c1000000-0000-0000-0000-000000000097', 'c0000000-0000-0000-0000-000000000097', 'Hours RPC Client');
insert into public.property_types (id, name) values
  ('c5000000-0000-0000-0000-000000000097', 'Hours RPC Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
  ('c6000000-0000-0000-0000-000000000097', 'c1000000-0000-0000-0000-000000000097', 'c5000000-0000-0000-0000-000000000097', '97 Test Rd', 'Edmonton', 'AB', 'T5J 0N3', 'CA');

insert into public.cleaners (id, first_name, last_name) values
  ('c2000000-0000-0000-0000-000000000091', 'Rpc', 'Normal'),
  ('c2000000-0000-0000-0000-000000000092', 'Rpc', 'Overbooked'),
  ('c2000000-0000-0000-0000-000000000093', 'Rpc', 'ZeroAllotted'),
  ('c2000000-0000-0000-0000-000000000094', 'Rpc', 'NoHoursRow'),
  ('c2000000-0000-0000-0000-000000000095', 'Rpc', 'NoJobs'),
  ('c2000000-0000-0000-0000-000000000096', 'Rpc', 'MidWeekSplit'),
  ('c2000000-0000-0000-0000-000000000097', 'Rpc', 'MidWeekStart');

insert into public.cleaners_hours (cleaner_id, hours, effective_period) values
  ('c2000000-0000-0000-0000-000000000091', 40, daterange('2099-01-01', null, '[)')),
  ('c2000000-0000-0000-0000-000000000092', 24, daterange('2099-01-01', null, '[)')),
  ('c2000000-0000-0000-0000-000000000093', 0,  daterange('2099-01-01', null, '[)')),
  -- Cleaner 94 intentionally has no row covering 2099-01-05..2099-01-11 (ended 2098-12-31).
  ('c2000000-0000-0000-0000-000000000094', 40, daterange('2098-01-01', '2099-01-01', '[)')),
  ('c2000000-0000-0000-0000-000000000095', 30, daterange('2099-01-01', null, '[)')),
  -- Cleaner 96 splits mid-week: 40h on 2099-01-05, 20h starting 2099-01-08.
  ('c2000000-0000-0000-0000-000000000096', 40, daterange('2099-01-01', '2099-01-08', '[)')),
  ('c2000000-0000-0000-0000-000000000096', 20, daterange('2099-01-08', null, '[)')),
  -- Cleaner 97 starts mid-week on 2099-01-08.
  ('c2000000-0000-0000-0000-000000000097', 20, daterange('2099-01-08', null, '[)'));

-- Jobs in UTC and boundary instant (2099-01-05 03:00+00 = 2099-01-04 20:00 America/Edmonton).
-- Uses seeded cleaning statuses: ...001 Booked, ...002 Confirmed, ...003 In Progress, ...004 Done.
insert into public.cleaning_jobs (id, schedule, client_id, property_id, cleaning_status_id, est_hours, cleaners_needed, rate) values
  ('c3000000-0000-0000-0000-000000000091', '2099-01-06 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 6, 1, 100),
  ('c3000000-0000-0000-0000-000000000092', '2099-01-09 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000002', 4, 1, 100),
  ('c3000000-0000-0000-0000-000000000093', '2099-01-12 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 8, 1, 100),
  ('c3000000-0000-0000-0000-000000000094', '2099-01-07 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000003', 15, 1, 100),
  ('c3000000-0000-0000-0000-000000000095', '2099-01-08 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000004', 15, 1, 100),
  ('c3000000-0000-0000-0000-000000000096', '2099-01-10 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 5, 1, 100),
  ('c3000000-0000-0000-0000-000000000097', '2099-01-05 03:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 4, 1, 100);

insert into public.cleaning_job_assignments (cleaner_id, cleaning_job_id) values
  -- Cleaner 91: 6 + 4 = 10 in week; job 93 (8h) is next week and excluded.
  ('c2000000-0000-0000-0000-000000000091', 'c3000000-0000-0000-0000-000000000091'),
  ('c2000000-0000-0000-0000-000000000091', 'c3000000-0000-0000-0000-000000000092'),
  ('c2000000-0000-0000-0000-000000000091', 'c3000000-0000-0000-0000-000000000093'),
  -- Cleaner 92: 15 + 15 = 30 > 24 allotted.
  ('c2000000-0000-0000-0000-000000000092', 'c3000000-0000-0000-0000-000000000094'),
  ('c2000000-0000-0000-0000-000000000092', 'c3000000-0000-0000-0000-000000000095'),
  -- Cleaner 93: 5h with 0 allotted.
  ('c2000000-0000-0000-0000-000000000093', 'c3000000-0000-0000-0000-000000000096'),
  -- Cleaner 94: 4h on 2099-01-05 03:00+00, no active hours row.
  ('c2000000-0000-0000-0000-000000000094', 'c3000000-0000-0000-0000-000000000097'),
  -- Cleaner 96: 6 + 4 = 10h, uses 40h row active on 2099-01-05.
  ('c2000000-0000-0000-0000-000000000096', 'c3000000-0000-0000-0000-000000000091'),
  ('c2000000-0000-0000-0000-000000000096', 'c3000000-0000-0000-0000-000000000092'),
  -- Cleaner 97: 5h, uses 20h row starting 2099-01-08.
  ('c2000000-0000-0000-0000-000000000097', 'c3000000-0000-0000-0000-000000000096');

-- 1: anon cannot execute get_cleaners_hours.
set local role anon;
select throws_ok(
  $$select * from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')$$,
  '42501',
  null,
  'anon is denied execute on get_cleaners_hours'
);
reset role;

-- 2: authenticated user without a role gets 0 rows via RLS.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-0000-0000-00000000000e","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'eeeeeeee-0000-0000-0000-00000000000e', true);
select is(
  (select count(*) from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')),
  0::bigint,
  'a user without a role receives no cleaner hours rows'
);

-- 3-6: parameter validation (as Alice, User role).
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select throws_ok(
  $$select * from public.get_cleaners_hours(null, '2099-01-11', 'UTC')$$,
  '22004',
  null,
  'null p_date_from raises 22004'
);
select throws_ok(
  $$select * from public.get_cleaners_hours('2099-01-05', null, 'UTC')$$,
  '22004',
  null,
  'null p_date_to raises 22004'
);
select throws_ok(
  $$select * from public.get_cleaners_hours('2099-01-12', '2099-01-11', 'UTC')$$,
  '22023',
  null,
  'inverted date range raises 22023'
);
select throws_ok(
  $$select * from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'Mars/Olympus')$$,
  '22023',
  null,
  'invalid p_time_zone raises 22023'
);

-- 7-9: UTC calculations across normal, overbooked, zero allotted, missing row, no jobs, and mid-week cases.
select results_eq(
  $$select cleaner_id, hours_by_status, utilization
      from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')
     where cleaner_id in (
       'c2000000-0000-0000-0000-000000000091',
       'c2000000-0000-0000-0000-000000000092',
       'c2000000-0000-0000-0000-000000000093',
       'c2000000-0000-0000-0000-000000000094',
       'c2000000-0000-0000-0000-000000000095'
     )
     order by cleaner_id$$,
  $$values
    ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 6, "Confirmed": 4, "In Progress": 0, "Done": 0}'::jsonb, 25.00::numeric),
    ('c2000000-0000-0000-0000-000000000092'::uuid, '{"Booked": 0, "Confirmed": 0, "In Progress": 15, "Done": 15}'::jsonb, 100::numeric),
    ('c2000000-0000-0000-0000-000000000093'::uuid, '{"Booked": 5, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 100::numeric),
    ('c2000000-0000-0000-0000-000000000094'::uuid, '{"Booked": 4, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, null::numeric),
    ('c2000000-0000-0000-0000-000000000095'::uuid, '{"Booked": 0, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 0.00::numeric)$$,
  'computes per-status hours and utilization for normal, overbooked, zero, missing, and idle cleaners'
);

select results_eq(
  $$select cleaner_id, hours_by_status, utilization
      from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')
     where cleaner_id in (
       'c2000000-0000-0000-0000-000000000096',
       'c2000000-0000-0000-0000-000000000097'
     )
     order by cleaner_id$$,
  $$values
    ('c2000000-0000-0000-0000-000000000096'::uuid, '{"Booked": 6, "Confirmed": 4, "In Progress": 0, "Done": 0}'::jsonb, 25.00::numeric),
    ('c2000000-0000-0000-0000-000000000097'::uuid, '{"Booked": 5, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 25.00::numeric)$$,
  'uses the period active on p_date_from when split mid-week and falls back when starting mid-week'
);

-- 10-11: time zone boundary check (2099-01-05 03:00+00 is 2099-01-04 20:00 in America/Edmonton).
select is(
  (select (hours_by_status->>'Booked')::integer
     from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'America/Edmonton')
    where cleaner_id = 'c2000000-0000-0000-0000-000000000094'),
  0,
  'excludes a UTC Monday-early job that falls on Sunday evening in America/Edmonton'
);

select is(
  (select (hours_by_status->>'Booked')::integer
     from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')
    where cleaner_id = 'c2000000-0000-0000-0000-000000000094'),
  4,
  'includes the same job when queried in UTC'
);

-- 12-13: cleaning status filter (p_cleaning_status_ids).
select results_eq(
  $$select cleaner_id, hours_by_status, utilization
      from public.get_cleaners_hours(
        '2099-01-05',
        '2099-01-11',
        'UTC',
        array['10000000-0000-0000-0000-000000000001'::uuid]
      )
     where cleaner_id = 'c2000000-0000-0000-0000-000000000091'$$,
  $$values
    ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 6, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 15.00::numeric)$$,
  'p_cleaning_status_ids filters hours_by_status and utilization to the matching statuses'
);

select results_eq(
  $$select cleaner_id, hours_by_status, utilization
      from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC', '{}'::uuid[])
     where cleaner_id = 'c2000000-0000-0000-0000-000000000091'$$,
  $$values
    ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 6, "Confirmed": 4, "In Progress": 0, "Done": 0}'::jsonb, 25.00::numeric)$$,
  'empty p_cleaning_status_ids includes all statuses'
);

reset role;

select * from finish();
rollback;
```

**Gate:**

```bash
pnpm test:db
```

**Expect:** All pgTAP suites pass, including all 13 assertions in `supabase/tests/database/get_cleaners_hours.test.sql`.

---

### Phase 2: React hook, week helper, and cleaner capacity progress bar (`T3C-F98`)

#### Step 3. Add `CleanerHoursUtilization` to `src/types/db.ts` and `cleanerHours` key to `src/features/cleaning-jobs/utils/cleaningJobKeys.ts`

Edit `src/types/db.ts`:

Find:

```ts
export type JobCleaner = PublicFunctions['get_cleaners_for_cleaning_job_id']['Returns'][number]
```

Replace with:

```ts
export type JobCleaner = PublicFunctions['get_cleaners_for_cleaning_job_id']['Returns'][number]
// get_cleaners_hours returns jsonb for hours_by_status and null utilization when a cleaner has no active cleaners_hours row.
export type CleanerHoursUtilization = Omit<
  PublicFunctions['get_cleaners_hours']['Returns'][number],
  'hours_by_status' | 'utilization'
> & {
  hours_by_status: Record<string, number>
  utilization: number | null
}
```

Edit `src/features/cleaning-jobs/utils/cleaningJobKeys.ts`:

Find:

```ts
  cleaners: (cleaningJobId: string | undefined) =>
    [...cleaningJobKeys.all, 'cleaners', cleaningJobId] as const,
```

Replace with:

```ts
  cleaners: (cleaningJobId: string | undefined) =>
    [...cleaningJobKeys.all, 'cleaners', cleaningJobId] as const,
  cleanerHours: (
    dateFrom: string | undefined,
    dateTo: string | undefined,
    timeZone: string,
    cleaningStatusIds?: readonly string[],
  ) =>
    [
      ...cleaningJobKeys.all,
      'cleaner-hours',
      dateFrom,
      dateTo,
      timeZone,
      cleaningStatusIds ?? null,
    ] as const,
```

**Gate:**

```bash
pnpm typecheck
```

**Expect:** Typecheck passes with zero errors.

#### Step 4. Create `getCleanersHours` API function, `useCleanersHours` hook, `cleanerHoursWeek` helper, and their unit tests

Create `src/features/cleaning-jobs/api/getCleanersHours.ts`:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { CleanerHoursUtilization } from '@/types/db'

export interface GetCleanersHoursParams {
  dateFrom: string
  dateTo: string
  timeZone: string
  cleaningStatusIds?: string[]
}

/** Calls get_cleaners_hours for [dateFrom, dateTo] in timeZone, optionally filtered by statuses. */
export async function getCleanersHours(
  client: AppSupabaseClient,
  params: GetCleanersHoursParams,
): Promise<CleanerHoursUtilization[]> {
  const { data, error } = await client.rpc('get_cleaners_hours', {
    p_date_from: params.dateFrom,
    p_date_to: params.dateTo,
    p_time_zone: params.timeZone,
    ...(params.cleaningStatusIds !== undefined
      ? { p_cleaning_status_ids: params.cleaningStatusIds }
      : {}),
  })
  if (error) throw new Error(error.message)
  return data as CleanerHoursUtilization[]
}
```

Create `src/features/cleaning-jobs/api/getCleanersHours.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { getCleanersHours } from '@/features/cleaning-jobs/api/getCleanersHours'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getCleanersHours', () => {
  it('calls get_cleaners_hours with the date window and time zone and returns the rows', async () => {
    const rows = [
      {
        cleaner_id: 'c1',
        hours_by_status: { Booked: 6, Confirmed: 4, 'In Progress': 0, Done: 0 },
        utilization: 75,
      },
    ]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const result = await getCleanersHours(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-21',
      dateTo: '2026-12-27',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_cleaners_hours', {
      p_date_from: '2026-12-21',
      p_date_to: '2026-12-27',
      p_time_zone: 'America/Edmonton',
    })
    expect(result).toEqual(rows)
  })

  it('forwards cleaningStatusIds as p_cleaning_status_ids when provided', async () => {
    const rows = [
      {
        cleaner_id: 'c1',
        hours_by_status: { Booked: 6, Confirmed: 0, 'In Progress': 0, Done: 0 },
        utilization: 85,
      },
    ]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const result = await getCleanersHours(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-21',
      dateTo: '2026-12-27',
      timeZone: 'America/Edmonton',
      cleaningStatusIds: ['s1'],
    })
    expect(client.rpc).toHaveBeenCalledWith('get_cleaners_hours', {
      p_date_from: '2026-12-21',
      p_date_to: '2026-12-27',
      p_time_zone: 'America/Edmonton',
      p_cleaning_status_ids: ['s1'],
    })
    expect(result).toEqual(rows)
  })

  it('throws the database message when the call fails', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'denied' } }) }
    await expect(
      getCleanersHours(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-21',
        dateTo: '2026-12-27',
        timeZone: 'America/Edmonton',
      }),
    ).rejects.toThrow('denied')
  })
})
```

Create `src/features/cleaning-jobs/hooks/useCleanersHours.ts`:

```ts
import { useQuery } from '@tanstack/react-query'
import { getCleanersHours } from '@/features/cleaning-jobs/api/getCleanersHours'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** Queries get_cleaners_hours for [dateFrom, dateTo] in timeZone when enabled and dates are set. */
export function useCleanersHours(
  dateFrom: string | undefined,
  dateTo: string | undefined,
  timeZone: string,
  enabled = true,
  cleaningStatusIds?: string[],
) {
  return useQuery({
    queryKey: cleaningJobKeys.cleanerHours(dateFrom, dateTo, timeZone, cleaningStatusIds),
    queryFn: () =>
      getCleanersHours(supabase, {
        dateFrom: dateFrom ?? '',
        dateTo: dateTo ?? '',
        timeZone,
        cleaningStatusIds,
      }),
    enabled: enabled && Boolean(dateFrom) && Boolean(dateTo),
    staleTime: STALE_TIME_MS,
  })
}
```

Create `src/features/cleaning-jobs/hooks/useCleanersHours.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCleanersHours } from '@/features/cleaning-jobs/hooks/useCleanersHours'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return wrapper
}

beforeEach(() => {
  rpc.mockReset()
})

describe('useCleanersHours', () => {
  it('calls get_cleaners_hours when dateFrom, dateTo, and enabled are set', async () => {
    const rows = [
      {
        cleaner_id: 'c1',
        hours_by_status: { Booked: 12, Confirmed: 0, 'In Progress': 0, Done: 0 },
        utilization: 70,
      },
    ]
    rpc.mockResolvedValue({ data: rows, error: null })
    const { result } = renderHook(
      () => useCleanersHours('2026-12-21', '2026-12-27', 'America/Edmonton'),
      { wrapper: setup() },
    )
    await waitFor(() => {
      expect(result.current.data).toEqual(rows)
    })
    expect(rpc).toHaveBeenCalledWith('get_cleaners_hours', {
      p_date_from: '2026-12-21',
      p_date_to: '2026-12-27',
      p_time_zone: 'America/Edmonton',
    })
  })

  it('forwards cleaningStatusIds when provided', async () => {
    const rows = [
      {
        cleaner_id: 'c1',
        hours_by_status: { Booked: 6, Confirmed: 0, 'In Progress': 0, Done: 0 },
        utilization: 85,
      },
    ]
    rpc.mockResolvedValue({ data: rows, error: null })
    const { result } = renderHook(
      () => useCleanersHours('2026-12-21', '2026-12-27', 'America/Edmonton', true, ['s1']),
      { wrapper: setup() },
    )
    await waitFor(() => {
      expect(result.current.data).toEqual(rows)
    })
    expect(rpc).toHaveBeenCalledWith('get_cleaners_hours', {
      p_date_from: '2026-12-21',
      p_date_to: '2026-12-27',
      p_time_zone: 'America/Edmonton',
      p_cleaning_status_ids: ['s1'],
    })
  })

  it('does nothing without a date range or when disabled', () => {
    renderHook(() => useCleanersHours(undefined, undefined, 'America/Edmonton'), {
      wrapper: setup(),
    })
    renderHook(() => useCleanersHours('2026-12-21', '2026-12-27', 'America/Edmonton', false), {
      wrapper: setup(),
    })
    expect(rpc).not.toHaveBeenCalled()
  })
})
```

Create `src/features/cleaning-jobs/utils/cleanerHoursWeek.ts`:

```ts
import type { Dayjs } from 'dayjs'

export interface WeekDateRange {
  dateFrom: string
  dateTo: string
}

function addDaysUtc(year: number, month: number, day: number, offsetDays: number): string {
  return new Date(Date.UTC(year, month - 1, day + offsetDays)).toISOString().slice(0, 10)
}

/**
 * Returns the Monday–Sunday calendar week (`YYYY-MM-DD`) containing `schedule`.
 * `schedule` is already a wall-clock Dayjs in the user's preferred time zone.
 */
export function cleanerHoursWeek(schedule: Dayjs | null | undefined): WeekDateRange | null {
  if (!schedule?.isValid()) return null
  const isoDate = schedule.format('YYYY-MM-DD')
  const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number)
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
  return {
    dateFrom: addDaysUtc(year, month, day, offsetToMonday),
    dateTo: addDaysUtc(year, month, day, offsetToMonday + 6),
  }
}
```

Create `src/features/cleaning-jobs/utils/cleanerHoursWeek.test.ts`:

```ts
import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import { cleanerHoursWeek } from '@/features/cleaning-jobs/utils/cleanerHoursWeek'

describe('cleanerHoursWeek', () => {
  it('returns null when schedule is missing or invalid', () => {
    expect(cleanerHoursWeek(undefined)).toBeNull()
    expect(cleanerHoursWeek(null)).toBeNull()
    expect(cleanerHoursWeek(dayjs('invalid'))).toBeNull()
  })

  it('returns Monday–Sunday for a mid-week date', () => {
    expect(cleanerHoursWeek(dayjs('2026-12-23T10:30:00'))).toEqual({
      dateFrom: '2026-12-21',
      dateTo: '2026-12-27',
    })
  })

  it('keeps Monday as the start of the week and Sunday as the end', () => {
    expect(cleanerHoursWeek(dayjs('2026-12-21T00:00:00'))).toEqual({
      dateFrom: '2026-12-21',
      dateTo: '2026-12-27',
    })
    expect(cleanerHoursWeek(dayjs('2026-12-27T23:45:00'))).toEqual({
      dateFrom: '2026-12-21',
      dateTo: '2026-12-27',
    })
  })

  it('crosses month and year boundaries cleanly', () => {
    expect(cleanerHoursWeek(dayjs('2026-12-31T14:00:00'))).toEqual({
      dateFrom: '2026-12-28',
      dateTo: '2027-01-03',
    })
  })
})
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaning-jobs/api/getCleanersHours.test.ts src/features/cleaning-jobs/hooks/useCleanersHours.test.tsx src/features/cleaning-jobs/utils/cleanerHoursWeek.test.ts
```

**Expect:** All 3 new test files pass with `.env.local` unset.

#### Step 5. Update `CleanerAssignment`, `JobCleanersFields`, `CleaningJobCreate`, and `CleaningJobEdit`

Overwrite `src/features/cleaning-jobs/components/CleanerAssignment.css` with:

```css
/* Allow two-line cleaner rows (name + star on top, capacity progress bar underneath) without clipping. */
.cleaner-transfer .ant-transfer-list-content-item {
  position: relative;
  isolation: isolate;
  align-items: center;
  overflow: hidden;
  padding-block: 10px;
}

.cleaner-transfer .ant-transfer-list-content-item-text {
  white-space: normal;
}

/* Below md the Transfer stacks: Available, the Add/Remove buttons, then Assigned. */
.cleaner-transfer-stacked {
  flex-direction: column;
  gap: 16px;
}

/* Breathing room above and below the Add/Remove pair, so it does not touch either list. */
.cleaner-transfer-stacked .ant-transfer-operation {
  margin: 8px 0;
  padding: 8px 0;
}

/* The row wrapper inside the Transfer row. It is not positioned, so the capacity track and fill
   (absolutely positioned children) size against the full row, including the checkbox. */
.cleaner-transfer-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
}

/* Inset track and fill painted behind the checkbox, name and star. The inset keeps each row's
   bar separate from the rows above and below. */
.cleaner-capacity-track {
  position: absolute;
  inset: 4px 6px;
  z-index: -2;
  border-radius: 6px;
  background: var(--ant-color-fill-quaternary, rgba(0, 0, 0, 0.03));
  overflow: hidden;
  pointer-events: none;
}

.cleaner-capacity-fill {
  position: absolute;
  inset: 0 auto 0 0;
  transition: width 0.2s ease;
  pointer-events: none;
}

/* The name (plus optional locked tag) on the left, the preferred star at the end of the row. */
.cleaner-transfer-item-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}

.cleaner-transfer-item-name {
  min-width: 0;
  word-break: break-word;
}
```

Overwrite `src/features/cleaning-jobs/components/CleanerAssignment.tsx` with:

```tsx
import { useList } from '@refinedev/core'
import { MinusOutlined, PlusOutlined } from '@ant-design/icons'
import { Grid, Tag, Tooltip, Transfer } from 'antd'
import type { Dayjs } from 'dayjs'
import { PreferredStar } from '@/features/cleaning-jobs/components/PreferredStar'
import { useCleanersHours } from '@/features/cleaning-jobs/hooks/useCleanersHours'
import { usePreferredCleanerIds } from '@/features/cleaning-jobs/hooks/usePreferredCleanerIds'
import { cleanerHoursWeek } from '@/features/cleaning-jobs/utils/cleanerHoursWeek'
import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'
import { compareCleaners } from '@/shared/cleaner/cleanerOrder'
import type { Cleaner } from '@/types/db'
import './CleanerAssignment.css'

interface Props {
  /** The ids of the assigned cleaners. Form.Item passes this in. */
  value?: string[]
  onChange?: (value: string[]) => void
  /** The chosen company. Only cleaners who work for it are listed; with none, nobody is. */
  companyId?: string
  /** The chosen client. Their preferred cleaners who work for the company are listed first and tagged. */
  clientId?: string
  /**
   * The cleaners already on the job (edit screen). One of them who does not work for the company
   * any more is still listed under Assigned, tagged and locked: they cannot be removed.
   */
  keptCleaners?: Cleaner[]
  /** Selected job schedule (wall-clock Dayjs in `timeZone`), used to show that week's capacity. */
  schedule?: Dayjs
  /** User's preferred IANA time zone (loaded); capacity stays hidden until both schedule and zone are ready. */
  timeZone?: string
}

/** A company_cleaners row with the cleaner it links to. */
interface CompanyCleanerLink {
  cleaner_id: string
  cleaners: Cleaner | null
}

function capacityFillColor(percent: number): string {
  if (percent >= 80) return 'rgba(255, 77, 79, 0.16)'
  if (percent >= 50) return 'rgba(250, 173, 20, 0.2)'
  return 'rgba(82, 196, 26, 0.16)'
}

/**
 * Two lists side by side: the cleaners who can be assigned (Available) and the ones who are
 * (Assigned). Only cleaners who work for the chosen company are offered. Moving a cleaner changes
 * the form value. Search narrows a list by name; each cleaner displays weekly utilization booked
 * once a date and time are chosen.
 */
export function CleanerAssignment({
  value = [],
  onChange,
  companyId,
  clientId,
  keptCleaners = [],
  schedule,
  timeZone,
}: Props) {
  // Below md the two lists stack vertically: side by side they overflow a phone-width screen.
  const screens = Grid.useBreakpoint()
  const stacked = !screens.md
  // The chosen company's cleaners: its company_cleaners links, each with the cleaner embedded.
  // Loaded once (no paging); search runs in the browser. Nothing is loaded until a company is chosen.
  const { result, query } = useList<CompanyCleanerLink>({
    resource: 'company_cleaners',
    pagination: { mode: 'off' },
    filters: companyId ? [{ field: 'company_id', operator: 'eq', value: companyId }] : [],
    meta: { select: 'cleaner_id, cleaners(id, first_name, middle_name, last_name)' },
    queryOptions: { enabled: Boolean(companyId) },
  })
  const cleaners = companyId
    ? result.data.flatMap((link) => (link.cleaners ? [link.cleaners] : [])).sort(compareCleaners)
    : []
  // The client's preferred cleaners come first; each group keeps the usual name order.
  const preferredIds = usePreferredCleanerIds(clientId)
  const ordered = [
    ...cleaners.filter((cleaner) => preferredIds.has(cleaner.id)),
    ...cleaners.filter((cleaner) => !preferredIds.has(cleaner.id)),
  ]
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

  const week = timeZone ? cleanerHoursWeek(schedule) : null
  const { data: hoursRows } = useCleanersHours(
    week?.dateFrom,
    week?.dateTo,
    timeZone ?? 'America/Edmonton',
    Boolean(companyId && week),
  )
  const hoursByCleanerId = new Map((hoursRows ?? []).map((row) => [row.cleaner_id, row]))

  return (
    <Transfer
      className={stacked ? 'cleaner-transfer cleaner-transfer-stacked' : 'cleaner-transfer'}
      dataSource={dataSource.map((item) => ({ ...item, disabled: item.locked }))}
      targetKeys={value}
      onChange={(nextTargetKeys) => {
        onChange?.(nextTargetKeys.map(String))
      }}
      showSearch
      filterOption={(input, item) => item.title.toLowerCase().includes(input.trim().toLowerCase())}
      render={(item) => {
        const hoursInfo = week ? hoursByCleanerId.get(item.key) : undefined
        const statusBreakdown = hoursInfo
          ? Object.entries(hoursInfo.hours_by_status)
              .filter(([, hours]) => hours > 0)
              .map(([status, hours]) => `${status}: ${String(hours)}h`)
              .join(', ')
          : ''
        const totalHours = hoursInfo
          ? Object.values(hoursInfo.hours_by_status).reduce((sum, hours) => sum + hours, 0)
          : 0
        const percent =
          hoursInfo?.utilization !== null && hoursInfo?.utilization !== undefined
            ? Math.min(100, Math.max(0, Math.round(hoursInfo.utilization)))
            : null

        const row = (
          <span className="cleaner-transfer-item">
            {percent !== null ? (
              <span className="cleaner-capacity-track">
                <span
                  className="cleaner-capacity-fill"
                  role="progressbar"
                  aria-label={`${item.title} utilization`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                  style={{
                    width: `${String(percent)}%`,
                    backgroundColor: capacityFillColor(percent),
                  }}
                />
              </span>
            ) : null}
            <span className="cleaner-transfer-item-header">
              <span className="cleaner-transfer-item-name">
                <span>{item.title}</span>
                {item.locked ? (
                  <Tag style={{ marginInlineStart: 8 }}>No longer with the company</Tag>
                ) : null}
              </span>
              {item.locked ? null : (
                <PreferredStar
                  clientId={clientId}
                  cleanerId={item.key}
                  preferred={item.preferred}
                />
              )}
            </span>
          </span>
        )

        if (!hoursInfo) return row

        const hoursSummary =
          totalHours > 0 ? `${String(totalHours)}h (${statusBreakdown})` : '0h booked'
        const tooltipTitle =
          percent !== null
            ? `${String(percent)}% utilized · ${hoursSummary}`
            : totalHours > 0
              ? `Hours not set · ${hoursSummary}`
              : 'Hours not set'

        return <Tooltip title={tooltipTitle}>{row}</Tooltip>
      }}
      titles={['Available', 'Assigned']}
      operations={
        [
          <Tooltip key="add" title="Add">
            <PlusOutlined aria-label="Add" />
          </Tooltip>,
          <Tooltip key="remove" title="Remove">
            <MinusOutlined aria-label="Remove" />
          </Tooltip>,
        ] as unknown as string[]
      }
      listStyle={{ width: '100%', minHeight: 280 }}
      locale={{
        searchPlaceholder: 'Search cleaners',
        notFoundContent: [
          !companyId
            ? 'Choose a company first'
            : query.isLoading
              ? 'Loading cleaners…'
              : 'No cleaners work for this company',
          'No cleaners assigned yet',
        ],
      }}
    />
  )
}
```

Edit `src/features/cleaning-jobs/components/JobCleanersFields.tsx`:

Find:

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

Replace with:

```tsx
import type { ReactNode } from 'react'
import { Col, Divider, Form, Row } from 'antd'
import type { Dayjs } from 'dayjs'
import { CleanerAssignment } from '@/features/cleaning-jobs/components/CleanerAssignment'
import type { Cleaner } from '@/types/db'

interface Props {
  companyId: string | undefined
  clientId: string | undefined
  /** The cleaners already on the job (edit); see CleanerAssignment. */
  keptCleaners?: Cleaner[]
  /** Selected job schedule (wall-clock Dayjs in `timeZone`). */
  schedule?: Dayjs
  /** User's preferred IANA time zone once loaded. */
  timeZone?: string
  /** The hint under the picker. */
  extra: ReactNode
}

/** "Cleaners (optional)": the heading and the picker that fills `cleaner_ids`. */
export function JobCleanersFields({
  companyId,
  clientId,
  keptCleaners,
  schedule,
  timeZone,
  extra,
}: Props) {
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
              schedule={schedule}
              timeZone={timeZone}
            />
          </Form.Item>
        </Col>
      </Row>
    </>
  )
}
```

Edit `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`:

Find:

```tsx
  const companyId = Form.useWatch('company_id', form)
  const clientId = Form.useWatch('client_id', form)
```

Replace with:

```tsx
  const schedule = Form.useWatch('schedule', form)
  const companyId = Form.useWatch('company_id', form)
  const clientId = Form.useWatch('client_id', form)
```

And in `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx`:

Find:

```tsx
            <JobCleanersFields
              companyId={companyId}
              clientId={clientId}
              extra={
```

Replace with:

```tsx
            <JobCleanersFields
              companyId={companyId}
              clientId={clientId}
              schedule={schedule}
              timeZone={isLoaded ? timeZone : undefined}
              extra={
```

Edit `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx`:

Find:

```tsx
  const contactId = Form.useWatch('contact_id', form)
```

Replace with:

```tsx
  const schedule = Form.useWatch('schedule', form)
  const contactId = Form.useWatch('contact_id', form)
```

And in `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx`:

Find:

```tsx
            <JobCleanersFields
              companyId={companyId}
              clientId={clientId}
              keptCleaners={keptCleaners}
              extra={
```

Replace with:

```tsx
            <JobCleanersFields
              companyId={companyId}
              clientId={clientId}
              keptCleaners={keptCleaners}
              schedule={schedule}
              timeZone={isLoaded ? timeZone : undefined}
              extra={
```

**Gate:**

```bash
pnpm typecheck && pnpm lint
```

**Expect:** Both `typecheck` and `lint` pass with zero errors.

#### Step 6. Update component and page tests for `useCleanersHours` and add capacity progress-bar test coverage

Edit `src/features/cleaning-jobs/components/CleanerAssignment.test.tsx`:

Find:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerAssignment } from '@/features/cleaning-jobs/components/CleanerAssignment'

const useList = vi.fn()
const usePreferredCleanerIds = vi.fn<(clientId?: string) => Set<string>>()

vi.mock('@/features/cleaning-jobs/components/PreferredStar', () => ({
  PreferredStar: ({ preferred }: { preferred: boolean }) =>
    preferred ? <span aria-label="Preferred cleaner" /> : null,
}))

vi.mock('@/features/cleaning-jobs/hooks/usePreferredCleanerIds', () => ({
  usePreferredCleanerIds: (clientId?: string) => usePreferredCleanerIds(clientId),
}))

vi.mock('@refinedev/core', () => ({ useList: (args: unknown) => useList(args) as unknown }))

// Zed Adams is listed before Amy Brown, to check the list is sorted by first name.
beforeEach(() => {
  usePreferredCleanerIds.mockReset()
  usePreferredCleanerIds.mockReturnValue(new Set())
```

Replace with:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerAssignment } from '@/features/cleaning-jobs/components/CleanerAssignment'
import type { CleanerHoursUtilization } from '@/types/db'

const useList = vi.fn()
const usePreferredCleanerIds = vi.fn<(clientId?: string) => Set<string>>()
const useCleanersHours = vi.fn<
  (
    dateFrom: string | undefined,
    dateTo: string | undefined,
    timeZone: string,
    enabled?: boolean,
  ) => { data: CleanerHoursUtilization[] | undefined; isLoading: boolean }
>()

vi.mock('@/features/cleaning-jobs/components/PreferredStar', () => ({
  PreferredStar: ({ preferred }: { preferred: boolean }) =>
    preferred ? <span aria-label="Preferred cleaner" /> : null,
}))

vi.mock('@/features/cleaning-jobs/hooks/usePreferredCleanerIds', () => ({
  usePreferredCleanerIds: (clientId?: string) => usePreferredCleanerIds(clientId),
}))

vi.mock('@/features/cleaning-jobs/hooks/useCleanersHours', () => ({
  useCleanersHours: (
    dateFrom: string | undefined,
    dateTo: string | undefined,
    timeZone: string,
    enabled?: boolean,
  ) => useCleanersHours(dateFrom, dateTo, timeZone, enabled),
}))

vi.mock('@refinedev/core', () => ({ useList: (args: unknown) => useList(args) as unknown }))

// Zed Adams is listed before Amy Brown, to check the list is sorted by first name.
beforeEach(() => {
  usePreferredCleanerIds.mockReset()
  usePreferredCleanerIds.mockReturnValue(new Set())
  useCleanersHours.mockReset()
  useCleanersHours.mockReturnValue({ data: undefined, isLoading: false })
```

And at the end of `describe('CleanerAssignment', ...)` in `src/features/cleaning-jobs/components/CleanerAssignment.test.tsx`:

Find:

```tsx
  it('shows a kept cleaner who is still in the company list once, with no tag', () => {
    const zed = { id: 'k1', first_name: 'Zed', middle_name: null, last_name: 'Adams' }
    render(<CleanerAssignment companyId="co1" value={['k1']} keptCleaners={[zed]} />)
    expect(screen.getAllByText('Zed Adams')).toHaveLength(1)
    expect(screen.queryByText('No longer with the company')).not.toBeInTheDocument()
  })
})
```

Replace with:

```tsx
  it('shows a kept cleaner who is still in the company list once, with no tag', () => {
    const zed = { id: 'k1', first_name: 'Zed', middle_name: null, last_name: 'Adams' }
    render(<CleanerAssignment companyId="co1" value={['k1']} keptCleaners={[zed]} />)
    expect(screen.getAllByText('Zed Adams')).toHaveLength(1)
    expect(screen.queryByText('No longer with the company')).not.toBeInTheDocument()
  })

  it('shows a 0-100 utilization progress bar when schedule and time zone are set, and handles unset hours', async () => {
    useCleanersHours.mockReturnValue({
      data: [
        {
          cleaner_id: 'k2',
          hours_by_status: { Booked: 6, Confirmed: 4, 'In Progress': 0, Done: 0 },
          utilization: 25,
        },
        {
          cleaner_id: 'k1',
          hours_by_status: { Booked: 0, Confirmed: 4, 'In Progress': 0, Done: 0 },
          utilization: null,
        },
      ],
      isLoading: false,
    })
    render(
      <CleanerAssignment
        companyId="co1"
        schedule={dayjs('2026-12-23T10:00:00')}
        timeZone="America/Edmonton"
      />,
    )
    expect(useCleanersHours).toHaveBeenCalledWith(
      '2026-12-21',
      '2026-12-27',
      'America/Edmonton',
      true,
    )
    const bar = screen.getByRole('progressbar', { name: 'Amy Lee Brown utilization' })
    expect(bar).toHaveAttribute('aria-valuenow', '25')
    expect(bar).toHaveAttribute('aria-valuemax', '100')
    expect(bar).toHaveAttribute('aria-valuemin', '0')
    expect(bar).toHaveStyle({ width: '25%', backgroundColor: 'rgba(82, 196, 26, 0.16)' })
    expect(screen.queryByText('25% utilized · 10h (Booked: 6h, Confirmed: 4h)')).not.toBeInTheDocument()
    await userEvent.hover(screen.getByText('Amy Lee Brown'))
    expect(
      await screen.findByText('25% utilized · 10h (Booked: 6h, Confirmed: 4h)'),
    ).toBeInTheDocument()
    await userEvent.hover(screen.getByText('Zed Adams'))
    expect(await screen.findByText('Hours not set · 4h (Confirmed: 4h)')).toBeInTheDocument()
  })

  it('uses storage-analyzer colors as utilization climbs (amber at 50%+, red at 80%+)', () => {
    useCleanersHours.mockReturnValue({
      data: [
        {
          cleaner_id: 'k2',
          hours_by_status: { Booked: 20, Confirmed: 0, 'In Progress': 0, Done: 0 },
          utilization: 50,
        },
        {
          cleaner_id: 'k1',
          hours_by_status: { Booked: 0, Confirmed: 16, 'In Progress': 0, Done: 18 },
          utilization: 85,
        },
      ],
      isLoading: false,
    })
    render(
      <CleanerAssignment
        companyId="co1"
        schedule={dayjs('2026-12-23T10:00:00')}
        timeZone="America/Edmonton"
      />,
    )
    expect(screen.getByRole('progressbar', { name: 'Amy Lee Brown utilization' })).toHaveStyle({
      width: '50%',
      backgroundColor: 'rgba(250, 173, 20, 0.2)',
    })
    expect(screen.getByRole('progressbar', { name: 'Zed Adams utilization' })).toHaveStyle({
      width: '85%',
      backgroundColor: 'rgba(255, 77, 79, 0.16)',
    })
  })

  it('does not enable cleaner hours lookup before a schedule is picked', () => {
    render(<CleanerAssignment companyId="co1" timeZone="America/Edmonton" />)
    expect(useCleanersHours).toHaveBeenCalledWith(undefined, undefined, 'America/Edmonton', false)
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })
})
```

Edit `src/features/cleaning-jobs/components/JobCleanersFields.test.tsx`:

Find:

```tsx
vi.mock('@/features/cleaning-jobs/components/CleanerAssignment', () => ({
  CleanerAssignment: (props: { companyId?: string; clientId?: string }) => (
    <div data-testid="picker">
      {props.companyId}/{props.clientId}
    </div>
  ),
}))

describe('JobCleanersFields', () => {
  it('shows the heading, the picker with the company and client, and the hint', () => {
    render(
      <Form>
        <JobCleanersFields companyId="c1" clientId="d1" extra="Hint" />
      </Form>,
    )
    expect(screen.getByText('Cleaners (optional)')).toBeInTheDocument()
    expect(screen.getByText('Assign cleaners')).toBeInTheDocument()
    expect(screen.getByText('Hint')).toBeInTheDocument()
    expect(screen.getByTestId('picker')).toHaveTextContent('c1/d1')
  })
})
```

Replace with:

```tsx
import dayjs from 'dayjs'

vi.mock('@/features/cleaning-jobs/components/CleanerAssignment', () => ({
  CleanerAssignment: (props: {
    companyId?: string
    clientId?: string
    timeZone?: string
    schedule?: { format: (f: string) => string }
  }) => (
    <div data-testid="picker">
      {props.companyId}/{props.clientId}/{props.timeZone}/{props.schedule?.format('YYYY-MM-DD')}
    </div>
  ),
}))

describe('JobCleanersFields', () => {
  it('shows the heading, the picker with company, client, schedule and time zone, and the hint', () => {
    render(
      <Form>
        <JobCleanersFields
          companyId="c1"
          clientId="d1"
          schedule={dayjs('2026-12-23T09:00:00')}
          timeZone="America/Edmonton"
          extra="Hint"
        />
      </Form>,
    )
    expect(screen.getByText('Cleaners (optional)')).toBeInTheDocument()
    expect(screen.getByText('Assign cleaners')).toBeInTheDocument()
    expect(screen.getByText('Hint')).toBeInTheDocument()
    expect(screen.getByTestId('picker')).toHaveTextContent('c1/d1/America/Edmonton/2026-12-23')
  })
})
```

Add the `useCleanersHours` mock right after the `PreferredStar` mock in each of these 5 page test files:
- `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx`
- `src/features/cleaning-jobs/pages/CleaningJobCreate.cleaners.test.tsx`
- `src/features/cleaning-jobs/pages/CleaningJobCreate.save.test.tsx`
- `src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx`
- `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`

Exact find/replace in each of the 5 files:

Find:

```tsx
vi.mock('@/features/cleaning-jobs/components/PreferredStar', () => ({
  PreferredStar: ({ preferred }: { preferred: boolean }) =>
    preferred ? <span aria-label="Preferred cleaner" /> : null,
}))
```

Replace with:

```tsx
vi.mock('@/features/cleaning-jobs/components/PreferredStar', () => ({
  PreferredStar: ({ preferred }: { preferred: boolean }) =>
    preferred ? <span aria-label="Preferred cleaner" /> : null,
}))

vi.mock('@/features/cleaning-jobs/hooks/useCleanersHours', () => ({
  useCleanersHours: () => ({ data: undefined, isLoading: false }),
}))
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaning-jobs/
```

**Expect:** Every test under `src/features/cleaning-jobs/` passes without `.env.local`.

#### Step 7. Full formatting and verification gate

Run formatting check on all touched files and the full project gate:

```bash
pnpm format:check && pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm test && pnpm test:db
```

If any newly added or edited file fails `pnpm format:check`, run Prettier **only on the files you touched** (never reformat untouched files), then re-run the full gate:

```bash
pnpm test:all
```

**Expect:**
- `pnpm format:check` passes (0 formatting diffs).
- `pnpm test:all` passes (`lint`, `typecheck`, `vitest`, `pgTAP`, `Deno fn tests`, `Playwright e2e`).

---

## Rollback

- **Database:** Revert `supabase/migrations/0087_get_cleaners_hours.sql` and `supabase/tests/database/get_cleaners_hours.test.sql` (or drop `public.get_cleaners_hours(date, date, text, uuid[])` in a follow-up migration if already applied outside local), then run `pnpm db:reset`.
- **Frontend:** Revert changes to `src/types/db.ts`, `src/features/cleaning-jobs/`, and run `pnpm test`.

---

## Conventional commits

Branch: `feat/T3C-B97-F98-Cleaner-Hours`
PR title: `feat(web,db): add cleaner hours RPC and capacity progress bars`

1. `feat(db): add get_cleaners_hours RPC`
   - Stage: `supabase/migrations/0087_get_cleaners_hours.sql` `src/types/database.types.ts`
   - Footer:
     `Refs: T3C-B97`
     `Co-Authored-By: <model name> <vendor noreply address>`
2. `test(db): add pgTAP tests for get_cleaners_hours`
   - Stage: `supabase/tests/database/get_cleaners_hours.test.sql`
   - Footer:
     `Refs: T3C-B97`
     `Co-Authored-By: <model name> <vendor noreply address>`
3. `feat(web): add useCleanersHours hook and capacity progress bars`
   - Stage: `src/types/db.ts` `src/features/cleaning-jobs/utils/cleaningJobKeys.ts` `src/features/cleaning-jobs/utils/cleanerHoursWeek.ts` `src/features/cleaning-jobs/api/getCleanersHours.ts` `src/features/cleaning-jobs/hooks/useCleanersHours.ts` `src/features/cleaning-jobs/components/CleanerAssignment.css` `src/features/cleaning-jobs/components/CleanerAssignment.tsx` `src/features/cleaning-jobs/components/JobCleanersFields.tsx` `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx` `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx`
   - Footer:
     `Refs: T3C-F98`
     `Co-Authored-By: <model name> <vendor noreply address>`
4. `test(web): add unit and component tests for cleaner hours capacity`
   - Stage: `src/features/cleaning-jobs/api/getCleanersHours.test.ts` `src/features/cleaning-jobs/hooks/useCleanersHours.test.tsx` `src/features/cleaning-jobs/utils/cleanerHoursWeek.test.ts` `src/features/cleaning-jobs/components/CleanerAssignment.test.tsx` `src/features/cleaning-jobs/components/JobCleanersFields.test.tsx` `src/features/cleaning-jobs/pages/CleaningJobCreate.test.tsx` `src/features/cleaning-jobs/pages/CleaningJobCreate.cleaners.test.tsx` `src/features/cleaning-jobs/pages/CleaningJobCreate.save.test.tsx` `src/features/cleaning-jobs/pages/CleaningJobCreate.newClient.test.tsx` `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`
   - Footer:
     `Refs: T3C-F98`
     `Co-Authored-By: <model name> <vendor noreply address>`
5. `docs(plans): add cleaner hours plan`
   - Stage: `.claude/plans/T3C-B97-F98-Cleaner-Hours.md`
   - Footer:
     `Refs: T3C-B97, T3C-F98`
     `Co-Authored-By: <model name> <vendor noreply address>`
