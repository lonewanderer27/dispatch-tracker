# T3C-F42 Sort By Cleaning Status

> **Seed file names changed on 2026-12-03.** The seeds are now one file per table, numbered in load order, and `config.jsonc` lists them. Mapping from the old names used below: `02_reference_data.sql` is now `02_companies.sql`, `03_cleaning_types.sql`, `04_cleaning_statuses.sql`, `05_property_types.sql`, `06_areas.sql` and `07_items.sql`; `03_roster.sql` is now `08_clients.sql`, `09_contacts.sql`, `10_cleaners.sql` and `11_company_cleaners.sql`; `04_cleaning_jobs.sql` is now `12_properties.sql` to `16_cleaning_feedbacks.sql` (its clients and contacts moved to `08` and `09`); `05_cleaning_job_areas_items.sql` is now `17_cleaning_job_areas.sql` and `18_cleaning_job_items.sql`; `06_preferred_cleaners.sql` is now `19_preferred_cleaners.sql`. Where a step says to add rows to `02_reference_data.sql`, add them to the file for that table, or to a new file numbered after the tables it references and registered in `config.jsonc`. The body below is unchanged from when the plan was written.

> **Status: Draft, not approved.**
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.
>
> **Phases.** Phase 1 (Steps 0 to 3) adds the order to the database and the sort to `get_cleaning_jobs`, with its pgTAP test. Phase 2 (Steps 4 to 7) makes the Status column sortable on the web page, with its Vitest test. Phase 3 (Steps 8 to 9) adds the Playwright test and the docs. Commits are listed in "Conventional commits".

## Why

Source: owner request in conversation (2026-11-28): "implement a sorting for the status: Booked -> Confirmed -> In Progress -> Done". No ticket yet, so `NNN`; rename the plan, the branch and the `Refs:` footer when one exists.

- Story: "As a dispatcher, I want to sort the Cleaning Jobs list by status, so that I can see the jobs in the order they move through the work."
- Acceptance:
  - The **Status** column header on the Cleaning Jobs list is sortable, like Client Name.
  - First click: **ascending** = Booked, Confirmed, In Progress, Done. Second click: **descending** = Done, In Progress, Confirmed, Booked. Third click: back to the default (Scheduled Date, newest first), the same cycle as the other columns.
  - Jobs with the same status are ordered newest schedule first, so paging is stable.
  - A status that is not one of the four (an admin can add one on the Cleaning Statuses screen) sorts **after Done** when ascending, and first when descending.
  - The sort happens in the database function `get_cleaning_jobs`, like every other sort (architecture [0004](../../docs/architecture/0004-Cleaning-Jobs-List-Function.md)); the status filter and every other filter keep working with it.

## Facts (verified 2026-11-28)

Branch at the time of writing: `feat/T3C-NNN-Remove-Todos`. Working tree: only untracked plan files in `.claude/plans/`.

1. **The statuses have no order.** `cleaning_statuses` (`0012_cleaning_statuses.sql`) has `id uuid`, `name text unique`; `0029_color_motifs.sql` added `color_motif`. The four seed rows are in `supabase/seeds/02_reference_data.sql` (`insert into public.cleaning_statuses (id, name, color_motif) values` ... `on conflict (id) do update set color_motif = excluded.color_motif;`): Booked `10000000-0000-0000-0000-000000000001`, Confirmed `...0002`, In Progress `...0003`, Done `...0004`. Sorting by `name` gives Booked, Confirmed, Done, In Progress, which is wrong.
2. **Admins can add and rename statuses.** The Cleaning Statuses create form (`src/features/cleaning-statuses/pages/CleaningStatusCreate.tsx`) sends only `name` and `color_motif`; the edit form the same. So the order cannot be hard-coded on the names or ids in the function; it is stored on the row (Decision 1).
3. **Migrations present:** `0001` to `0012`, `0018` to `0029`, `0031`, `0032`, `0036`, `0040`, `0041`, `0042_create_and_assign_cleaners.sql`, `0043_update_cleaner_and_companies.sql`. **This plan uses `0044`**, the next free number after 0043.
4. **`get_cleaning_jobs`** is defined in full in `supabase/migrations/0036_cleaning_job_status_filter.sql`. Its signature there has 15 arguments and does not change here (`p_sort_by` stays `text`), so `create or replace` works and the grants stay. Its sort validation is `p_sort_by not in ('schedule', 'client', 'cleaning_type', 'rating')` and the `ranked` CTE's `order by` has one pair of `case when p_sort_by = ... asc/desc` lines per sort. The `ranked` CTE does **not** join `cleaning_statuses` yet; only the final select does (`join public.cleaning_statuses s on s.id = j.cleaning_status_id`). The pgTAP test `get_cleaning_jobs.test.sql` rejects only `p_sort_by => 'feedback'`, so no existing test depends on `status` being invalid.
5. **Web.** `CleaningJobSortKey` is `'schedule' | 'client' | 'cleaning_type' | 'rating'` (`src/features/cleaning-jobs/api.ts:5`). `SORT_KEYS` repeats it (`src/features/cleaning-jobs/pages/CleaningJobList.tsx:35`). The Status column is `<Table.Column<CleaningJobListRow> title="Status" render=...>` with no `key` and no `sorter` (`CleaningJobList.tsx:150-155`); Client Name is the model to copy (`key="client"`, `sorter`, `sortOrder={sortOrderFor('client')}`). `fetchCleaningJobs` passes `sortBy` straight through as `p_sort_by`, so `api.ts` needs only the type change. The page's sort cycle (ascend, descend, then back to the default) is in `handleChange` and needs no change.
6. **Generated types.** `src/types/database.types.ts` is generated (`pnpm db:reset` ends with `pnpm db:types`); never hand-edit it. `CleaningStatus` is `Tables<'cleaning_statuses'>` (`src/types/db.ts:24`). The status forms' tests (`CleaningStatusForms.test.tsx`) assert `onFinish` receives only `{ name, color_motif }` and build no full row, so a new column with a default breaks neither them nor the type check.
7. **Seed data.** `04_cleaning_jobs.sql` has all four statuses: mostly Done, plus Confirmed (Dec 2026), Booked (28 Nov and later) and In Progress (27 Nov). Page 1 ascending therefore starts with Booked, and descending starts with Done.
8. **Baseline on 2026-11-28** (before any change): `pnpm vitest run` gives 25 files, 152 tests, all passing. `pnpm test:db` gives 32 files, 469 tests, `Result: PASS`. `e2e/cleaning-jobs.spec.ts` has 9 tests. The e2e table columns are 0 Assignee, 1 Company, 2 Status, 3 Scheduled Date, ... (`e2e/cleaning-jobs.spec.ts:71`).

## Decisions already made (do not reopen)

1. **The order is a column, `cleaning_statuses.sort_order integer not null default 1000`.** Backfilled by name in the migration (Booked 1, Confirmed 2, In Progress 3, Done 4) and set again in the seed. A status added later keeps 1000 and so sorts after Done. Rejected: a `case name when 'Booked' ...` in the function (breaks when an admin renames a status and ignores new ones) and hard-coded ids (same problem).
2. **The sort key is `status`**, asc = life-cycle order, desc = reverse. Ties fall back to the existing `j.schedule desc, j.id`, which are already the last two keys of the `order by`. The `ranked` CTE gets `join public.cleaning_statuses s on s.id = j.cleaning_status_id` (an inner join: the column is `not null` with a foreign key, so no row is lost; RLS on `cleaning_statuses` is the same `has_permission('cleaning_statuses', 'read')` the final select already needs).
3. **No new index.** The sort reads a four-row table through the existing `cleaning_jobs_cleaning_status_id_idx` join.
4. **The migration redefines the function with `create or replace`** (same signature) and copies everything else unchanged from `0036`. Older migrations are not edited.
5. **Column behaviour on the page:** ascending first (Ant Design's default cycle, the same as Client Name), so no `sortDirections` prop.
6. **Branch** is cut from the current branch `feat/T3C-NNN-Remove-Todos` (it holds `0036` and `0041`).
7. This is **not a major architectural change** (one column, one sort key), so there is no new `docs/architecture/NNNN` file; the existing `0004` gets two edits (Step 9).

### Open questions (do not block)

1. The order is not editable in the app yet: the Cleaning Statuses create and edit forms and list do not show `sort_order`, so a new status always sorts after Done. A "Sort order" field on those forms is a separate ticket.
2. The Status **filter** options (T3C-F37) were listed by name; they now follow `sort_order` (commit `feat(web): sort status filter options by sort_order instead of name`).
3. The sort is not kept in the URL, like the other sorts.
4. The branch is based on `feat/T3C-NNN-Remove-Todos`. If that branch is merged first, retarget the PR to `feat/supabase-refine-starter`.

## Out of scope

- A Sort order field on the Cleaning Statuses screens; reordering statuses in the app; ordering the status filter options.
- Sorting by anything else, the sort of the Cleaning Statuses list itself, the URL state of the sort.
- `README.md` (no script, layout or setup step changes), `AGENTS.md`, `hooks.ts`, `accessControlProvider.ts`.
- Fixing any baseline failure.

## Steps

Working directory for every command: the repo root (`dispatch-tracker`).

**Reading the edits.** A "Find" text is the exact text in the file, including its leading spaces, and appears once in its file. Do not run Prettier on this plan file; run it only on the source files you edit.

### Phase 1: database

#### Step 0. Branch and baseline

```bash
git status --short && git branch --show-current && git switch -c feat/T3C-NNN-Status-Sort && ls supabase/migrations | tail -3 && pnpm test:db 2>&1 | tail -3
```

**Gate:** the command above. Make sure Docker is running and the stack is up (`pnpm db:start`).
**Expect:** `git status --short` lists only untracked files under `.claude/plans/`; then `feat/T3C-NNN-Remove-Todos`; a switch message; the last three migrations `0036_cleaning_job_status_filter.sql`, `0040_signup_no_default_role.sql`, `0041_remove_todos.sql` and no `0042_*`; then the pgTAP summary `Files=32, Tests=469` and `Result: PASS`. Otherwise stop and report.

#### Step 1. Migration (create file)

Create `supabase/migrations/0042_cleaning_status_sort.sql` with exactly this content (it is `0036`'s `get_cleaning_jobs` with `status` added to the sort: the `p_sort_by` comment, the validation list, the two new `order by` lines and the one new `join` in the `ranked` CTE are the only differences; the `drop function`, `revoke` and `grant` are gone because the signature is the same):

```sql
-- 0044_cleaning_status_sort: put the cleaning statuses in life-cycle order and sort the Cleaning Jobs
-- list by it.

-- The order of the life cycle belongs to the status, not to its name: an admin can rename a status or
-- add one. A status added later gets 1000 and so sorts after the four below until an admin sets it.
alter table public.cleaning_statuses
  add column sort_order integer not null default 1000;

update public.cleaning_statuses set sort_order = case name
  when 'Booked'      then 1
  when 'Confirmed'   then 2
  when 'In Progress' then 3
  when 'Done'        then 4
end
where name in ('Booked', 'Confirmed', 'In Progress', 'Done');

-- The signature does not change (p_sort_by is still text), so "create or replace" is enough and the
-- grants stay. Everything except the new sort key is unchanged from 0036. The status join moved into
-- the "ranked" CTE so the sort can read s.sort_order.

-- One page of the Cleaning Jobs list: filtered, sorted and counted on the server, with every
-- display column included, so the web page makes one call instead of one per row.
--   * An empty or null filter means "do not filter". Within one filter the values are OR (any of
--     these cleaners); different filters are AND.
--   * p_cleaning_status_ids matches jobs whose status is one of these ids.
--   * p_feedback_search matches any feedback text of the job as a plain substring, ignoring case.
--   * p_ratings matches jobs that have at least one feedback with one of these ratings.
--   * p_date_range limits the scheduled date. It is null (no limit) or one of:
--       next_month      the 1st of next month 00:00 up to the 1st of the month after 00:00
--       current_week    Monday 00:00 up to the next Monday 00:00
--       current_month   the 1st 00:00 up to the 1st of next month 00:00
--       last_3_months   00:00 of the day 3 months ago up to the end of today
--       last_6_months   00:00 of the day 6 months ago up to the end of today
--       custom          p_date_from 00:00 up to the end of p_date_to; either may be null
--     Every boundary is read in p_time_zone (an IANA name), so "today" and "this week" match
--     what the user sees. p_date_from and p_date_to are only used by custom.
--   * p_sort_by is schedule, client, status, cleaning_type or rating. status sorts by the life-cycle
--     order of cleaning_statuses.sort_order (ascending: Booked, Confirmed, In Progress, Done);
--     cleaning_type sorts by the type names joined with commas; rating sorts by the average rating.
--     Jobs without a value sort last. Ties fall back to newest schedule, then id, so paging is stable.
--   * p_page_size is limited to 1..100. total_count is the number of jobs that match the filters.
--   * company_color and status_color are the color_motif of the job's company and status; each
--     cleaning_types item is {"name", "color"}, ordered by name.
-- security invoker: RLS on every table it reads still applies.
create or replace function public.get_cleaning_jobs(
  p_cleaner_ids       uuid[]  default null,
  p_company_ids       uuid[]  default null,
  p_client_ids        uuid[]  default null,
  p_cleaning_type_ids uuid[]  default null,
  p_cleaning_status_ids uuid[] default null,
  p_feedback_search   text    default null,
  p_ratings           integer[] default null,
  p_date_range        text    default null,
  p_date_from         date    default null,
  p_date_to           date    default null,
  p_time_zone         text    default 'America/Edmonton',
  p_sort_by           text    default 'schedule',
  p_sort_dir          text    default 'desc',
  p_page              integer default 1,
  p_page_size         integer default 10
)
returns table (
  id             uuid,
  schedule       timestamptz,
  rate           numeric,
  description    text,
  status_name    text,
  client_id      uuid,
  client_name    text,
  company_name   text,
  company_color  text,
  status_color   text,
  address        text,
  cleaners       jsonb,
  cleaning_types jsonb,
  feedbacks      jsonb,
  avg_rating     numeric,
  total_count    bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_size integer := least(greatest(coalesce(p_page_size, 10), 1), 100);
  v_offset integer := (greatest(coalesce(p_page, 1), 1) - 1) * v_size;
  v_search text := nullif(trim(p_feedback_search), '');
  v_tz     text := coalesce(p_time_zone, 'America/Edmonton');
  v_today  timestamp;
  v_from   timestamptz;
  v_to     timestamptz;
begin
  if p_sort_by is null or p_sort_by not in ('schedule', 'client', 'status', 'cleaning_type', 'rating') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;

  if not public.is_valid_time_zone(v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;

  -- Midnight today in the user's time zone, as a plain timestamp. "timestamp at time zone"
  -- turns a wall clock time in that zone back into a timestamptz.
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
    j.description,
    s.name,
    c.id,
    c.name,
    co.name,
    co.color_motif,
    s.color_motif,
    public.get_complete_address_for_property_id(j.property_id),
    (select coalesce(jsonb_agg(jsonb_build_object('cleaner_id', g.cleaner_id, 'full_name', g.full_name)
                              order by g.full_name), '[]'::jsonb)
       from public.get_cleaners_for_cleaning_job_id(j.id) g),
    (select coalesce(jsonb_agg(jsonb_build_object('name', ct.name, 'color', ct.color_motif)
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
    r.total_count
  from ranked r
  join public.cleaning_jobs j on j.id = r.id
  join public.clients c on c.id = j.client_id
  join public.companies co on co.id = c.company_id
  join public.cleaning_statuses s on s.id = j.cleaning_status_id
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;
```

Then reset the database, which applies the migration, runs the seeds and regenerates `src/types/database.types.ts`:

```bash
pnpm db:reset
```

**Gate:** `git status --short && git diff src/types/database.types.ts | head -20`
**Expect:** the status shows `?? supabase/migrations/0042_cleaning_status_sort.sql` and ` M src/types/database.types.ts` (plus the untracked plans). The diff shows exactly three added lines, all `sort_order` inside `cleaning_statuses`: `sort_order: number` in `Row`, `sort_order?: number` in `Insert` and in `Update`. Any other change in that file: stop and report.

#### Step 2. Seed: give the four statuses their order (edit `supabase/seeds/02_reference_data.sql`)

Find:
```sql
insert into public.cleaning_statuses (id, name, color_motif) values
  ('10000000-0000-0000-0000-000000000001', 'Booked', 'blue'),
  ('10000000-0000-0000-0000-000000000002', 'Confirmed', 'cyan'),
  ('10000000-0000-0000-0000-000000000003', 'In Progress', 'orange'),
  ('10000000-0000-0000-0000-000000000004', 'Done', 'green')
on conflict (id) do update set color_motif = excluded.color_motif;
```
Replace with:
```sql
insert into public.cleaning_statuses (id, name, color_motif, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'Booked', 'blue', 1),
  ('10000000-0000-0000-0000-000000000002', 'Confirmed', 'cyan', 2),
  ('10000000-0000-0000-0000-000000000003', 'In Progress', 'orange', 3),
  ('10000000-0000-0000-0000-000000000004', 'Done', 'green', 4)
on conflict (id) do update set color_motif = excluded.color_motif, sort_order = excluded.sort_order;
```

**Gate:** `pnpm db:reset && docker exec -i $(docker ps -qf name=supabase_db) psql -U postgres -Atc "select name, sort_order from public.cleaning_statuses order by sort_order"`
**Expect:** four lines `Booked|1`, `Confirmed|2`, `In Progress|3`, `Done|4`. If the `docker ps` filter finds no container, use the database URL that `pnpm exec supabase status` prints with `psql`.

#### Step 3. pgTAP test (create file)

Create `supabase/tests/database/get_cleaning_jobs_status_sort.test.sql` with exactly this content:

```sql
-- pgTAP: get_cleaning_jobs sorted by status (p_sort_by => 'status') in life-cycle order.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;

-- The local seed (04_cleaning_jobs.sql) adds demo rows; remove them inside this transaction (it rolls back) so the exact counts below hold.
delete from public.cleaning_jobs where id::text like 'e3000000%';
delete from public.properties where id::text like 'e2000000%';
select plan(5);

-- Fixed test identity. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). These tests were written for a User, so give the test users that role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;

-- Fixture rows. The statuses are the seeded ones (supabase/seeds/02_reference_data.sql):
--   Booked      10000000-0000-0000-0000-000000000001   sort_order 1
--   Confirmed   10000000-0000-0000-0000-000000000002   sort_order 2
--   In Progress 10000000-0000-0000-0000-000000000003   sort_order 3
--   Done        10000000-0000-0000-0000-000000000004   sort_order 4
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
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');
insert into public.property_types (id, name) values ('c5000000-0000-0000-0000-000000000001', 'Test Property Type');
insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code)
values ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', '1 Test St', 'Testville', 'NSW', '2000', 'AU');
insert into public.cleaning_jobs (id, schedule, client_id, property_id, cleaning_status_id, est_hours, cleaners_needed, rate) values
  ('c3000000-0000-0000-0000-000000000001', now(),                     'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 1, 10),
  ('c3000000-0000-0000-0000-000000000002', now() - interval '1 day',  'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 1, 10),
  ('c3000000-0000-0000-0000-000000000003', now() - interval '2 days', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 1, 1, 10),
  ('c3000000-0000-0000-0000-000000000004', now() - interval '3 days', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 1, 1, 10),
  ('c3000000-0000-0000-0000-000000000005', now() - interval '4 days', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 1, 1, 10),
  ('c3000000-0000-0000-0000-000000000006', now() - interval '5 days', 'c1000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001', 1, 1, 10);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select results_eq(
  $$select name from public.cleaning_statuses where sort_order < 1000 order by sort_order$$,
  $$values ('Booked'::text), ('Confirmed'), ('In Progress'), ('Done')$$,
  'the four seeded statuses are in life-cycle order'
);

select results_eq(
  $$select id from public.get_cleaning_jobs(p_sort_by => 'status', p_sort_dir => 'asc')$$,
  $$values ('c3000000-0000-0000-0000-000000000001'::uuid), ('c3000000-0000-0000-0000-000000000002'::uuid), ('c3000000-0000-0000-0000-000000000003'::uuid), ('c3000000-0000-0000-0000-000000000004'::uuid), ('c3000000-0000-0000-0000-000000000005'::uuid), ('c3000000-0000-0000-0000-000000000006'::uuid)$$,
  'ascending is Booked, Confirmed, In Progress, Done, then a status added later; same status newest first'
);

select results_eq(
  $$select id from public.get_cleaning_jobs(p_sort_by => 'status', p_sort_dir => 'desc')$$,
  $$values ('c3000000-0000-0000-0000-000000000006'::uuid), ('c3000000-0000-0000-0000-000000000005'::uuid), ('c3000000-0000-0000-0000-000000000004'::uuid), ('c3000000-0000-0000-0000-000000000003'::uuid), ('c3000000-0000-0000-0000-000000000001'::uuid), ('c3000000-0000-0000-0000-000000000002'::uuid)$$,
  'descending is the reverse of the life cycle; same status is still newest first'
);

select results_eq(
  $$select id from public.get_cleaning_jobs(p_sort_by => 'status', p_sort_dir => 'asc', p_cleaning_status_ids => array['10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004']::uuid[])$$,
  $$values ('c3000000-0000-0000-0000-000000000001'::uuid), ('c3000000-0000-0000-0000-000000000002'::uuid), ('c3000000-0000-0000-0000-000000000005'::uuid)$$,
  'the status sort combines with the status filter'
);

select results_eq(
  $$select id from public.get_cleaning_jobs(p_sort_by => 'status', p_sort_dir => 'asc', p_page => 2, p_page_size => 2)$$,
  $$values ('c3000000-0000-0000-0000-000000000003'::uuid), ('c3000000-0000-0000-0000-000000000004'::uuid)$$,
  'paging follows the status order'
);
reset role;

select * from finish();
rollback;
```

**Gate:** `pnpm test:db`
**Expect:** `Result: PASS`, 33 files (32 before plus the new one) and 474 tests (469 plus the 5 above). If a new test fails, stop and report.

#### Step 3b. Phase 1 commits

Only when asked to commit: commits 2 and 3 in "Conventional commits".

### Phase 2: web

#### Step 4. Edit `src/features/cleaning-jobs/api.ts`

Find: `export type CleaningJobSortKey = 'schedule' | 'client' | 'cleaning_type' | 'rating'`
Replace with: `export type CleaningJobSortKey = 'schedule' | 'client' | 'status' | 'cleaning_type' | 'rating'`

#### Step 5. Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`

Two edits.

1. Find: `const SORT_KEYS: readonly CleaningJobSortKey[] = ['schedule', 'client', 'cleaning_type', 'rating']`
   Replace with:
   ```tsx
   const SORT_KEYS: readonly CleaningJobSortKey[] = [
     'schedule',
     'client',
     'status',
     'cleaning_type',
     'rating',
   ]
   ```
2. Find:
   ```tsx
           title="Status"
           render={(_, record) => (
             <ColorMotifTag motif={record.status_color}>{record.status_name}</ColorMotifTag>
           )}
   ```
   Replace with:
   ```tsx
           key="status"
           title="Status"
           sorter
           sortOrder={sortOrderFor('status')}
           render={(_, record) => (
             <ColorMotifTag motif={record.status_color}>{record.status_name}</ColorMotifTag>
           )}
   ```

#### Step 6. Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`

Find: `  it('flips the Scheduled Date order on every click, starting from newest first', async () => {`
Replace with (the new test, then the original line):
```tsx
  it('sorts by Status in life-cycle order, then the reverse, then back to the default', async () => {
    render(<CleaningJobList />)
    const header = screen.getByRole('columnheader', { name: 'Status' })
    await userEvent.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'status', sortDir: 'asc', page: 1 })
    await userEvent.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'status', sortDir: 'desc', page: 1 })
    await userEvent.click(header)
    expect(lastQuery()).toMatchObject({ sortBy: 'schedule', sortDir: 'desc', page: 1 })
  })

  it('flips the Scheduled Date order on every click, starting from newest first', async () => {
```

#### Step 7. Phase 2 gate

**Gate:** `pnpm typecheck && pnpm lint && pnpm format:check && pnpm vitest run`
**Expect:** typecheck and lint exit 0; `format:check` ends `All matched files use Prettier code style!` (if it names a file you edited, run `npx prettier --write <that file>` and run the gate again; it must name no file you did not edit, and untracked `.claude/plans/` files are not yours to format); Vitest ends with `Test Files  25 passed (25)` and `Tests  153 passed (153)` (152 before plus the one new test). If the new test cannot find a `columnheader` named `Status` (or finds two), stop and report the names you see.

### Phase 3: e2e and docs

#### Step 8. Playwright test: edit `e2e/cleaning-jobs.spec.ts`

Find:
```ts
  test('sorts by a column and returns to newest first on the third click', async ({ page }) => {
```
Replace with (the new test, then the original line):
```ts
  test('sorts by Status in life-cycle order and back', async ({ page }) => {
    await signIn(page, 'user@example.com', 'user-password-123')
    await openCleaningJobs(page)

    // Column 2 is Status (see the header test). A lower number is earlier in the life cycle.
    const lifeCycle = ['Booked', 'Confirmed', 'In Progress', 'Done']
    const statusRanks = async () =>
      (await dataRows(page).locator('td:nth-child(3)').allTextContents()).map((text) =>
        lifeCycle.indexOf(text.trim()),
      )
    const header = page.getByRole('columnheader', { name: 'Status' })
    const firstStatus = dataRows(page).first().locator('td').nth(2)

    await header.click()
    await expect(header).toHaveAttribute('aria-sort', 'ascending')
    await expect(firstStatus).toHaveText('Booked')
    const ascending = await statusRanks()
    expect(ascending).not.toContain(-1)
    expect(ascending).toEqual([...ascending].sort((a, b) => a - b))

    await header.click()
    await expect(header).toHaveAttribute('aria-sort', 'descending')
    await expect(firstStatus).toHaveText('Done')
    const descending = await statusRanks()
    expect(descending).not.toContain(-1)
    expect(descending).toEqual([...descending].sort((a, b) => b - a))

    await header.click()
    await expect(header).not.toHaveAttribute('aria-sort', /ascending|descending/)
    await expect(page.getByRole('columnheader', { name: 'Scheduled Date' })).toHaveAttribute(
      'aria-sort',
      'descending',
    )
  })

  test('sorts by a column and returns to newest first on the third click', async ({ page }) => {
```

**Gate:** `pnpm exec playwright test e2e/cleaning-jobs.spec.ts`
**Expect:** all tests in the file pass, including the new one (10 tests in the file after this change, 9 before). Playwright starts its own dev server per `playwright.config.ts`. If the first row after the first click is not `Booked`, run `pnpm db:reset` once (the seed must have been reloaded after Step 2) and run the gate again; if it still fails, stop and report.

#### Step 9. Edit `docs/architecture/0004-Cleaning-Jobs-List-Function.md`

Two edits. If a Find does not match exactly (line wrapping), **stop and report**; do not rewrap the file.

1. Find: `  feedback text, rating, date range), the sort (scheduled date, client, cleaning type, rating), a page and a page`
   Replace with: `  feedback text, rating, date range), the sort (scheduled date, client, status, cleaning type, rating), a page and a page`
2. Find: `  only for the sort that is chosen. The page size is capped at 100.`
   Replace with:
   ```
     only for the sort that is chosen. The page size is capped at 100. The status sort follows the
     life cycle (Booked, Confirmed, In Progress, Done) through `cleaning_statuses.sort_order`, not the
     names; a status added later sorts after Done until its order is set.
   ```

**Gate (whole plan):** `pnpm test:all`
**Expect:** every stage passes: lint, typecheck, Vitest (25 files, 153 tests), pgTAP (`Result: PASS`, 33 files, 474 tests), Deno function tests, Playwright (`e2e/cleaning-jobs.spec.ts` with 10 tests, every other spec unchanged).

## Rollback

Nothing is deployed by this plan. To undo locally before the branch is merged: `git switch feat/T3C-NNN-Remove-Todos && git branch -D feat/T3C-NNN-Status-Sort && pnpm db:reset` (the reset drops migration `0044` from the local database and regenerates `database.types.ts`). If `0044` has been applied to a shared database, do not edit it: add a later migration that recreates the `0036` version of `get_cleaning_jobs` (the same signature, so `create or replace`) and then `alter table public.cleaning_statuses drop column sort_order`, in that order.

## Phase 4: Make sort_order editable in the Cleaning Statuses UI (new request)

### Why
The current implementation hard-codes the sort_order in the seed data. Admins should be able to add new statuses and set their order via the Cleaning Statuses create/edit forms, without needing a database migration.

### Decisions
- The column remains `sort_order` (already created in Phase 1). We add it to the forms.
- Default for new statuses: 1000 (sorts after the four core statuses).
- The list page should also display the sort_order column (read-only) so admins can see the order at a glance.
- No reordering UI (drag-and-drop) in this phase—just a numeric input field.

### Steps

#### Step 10. Migration: ensure column has the right default (already done in 0044, but verify)
The column `sort_order integer not null default 1000` was added in 0044. No new migration needed.

#### Step 11. Edit `src/features/cleaning-statuses/api.ts`
Add `sort_order` to the `CleaningStatusInsert` and `CleaningStatusUpdate` types (they come from the generated `database.types.ts` and already include it). Just ensure the form passes it through.

#### Step 12. Edit `src/features/cleaning-statuses/pages/CleaningStatusCreate.tsx`
Add a numeric input field "Sort order" (default 1000) to the form. Include `sort_order` in the `onFinish` values.

#### Step 13. Edit `src/features/cleaning-statuses/pages/CleaningStatusEdit.tsx`
Add the same "Sort order" field, pre-filled with the current value.

#### Step 14. Edit `src/features/cleaning-statuses/pages/CleaningStatusList.tsx`
Add a read-only "Sort order" column to the table so admins can see the order.

#### Step 15. Phase 4 gate
**Gate:** `pnpm typecheck && pnpm lint && pnpm format:check && pnpm vitest run && pnpm exec playwright test e2e/cleaning-statuses.spec.ts`
**Expect:** all pass.

### Conventional commits (Phase 4)
7. `feat(web): add sort order field to cleaning statuses create/edit forms`. Stage: `src/features/cleaning-statuses/pages/CleaningStatusCreate.tsx`, `src/features/cleaning-statuses/pages/CleaningStatusEdit.tsx`, `src/features/cleaning-statuses/pages/CleaningStatusList.tsx`.
8. `test(e2e): cover cleaning statuses sort order editing`. Stage: `e2e/cleaning-statuses.spec.ts`.

## Phase 5: Reorder Cleaning Statuses by drag and drop (new request)

### Why
Typing a number per status is slow and error-prone. Admins should drag rows into the life-cycle order, review it, then save or cancel.

### Facts (verified 2026-12-01)
1. `@dnd-kit/core` ^6.3.1, `@dnd-kit/sortable` ^10.0.0 and `@dnd-kit/utilities` ^3.2.2 are added to `package.json` (and `pnpm-lock.yaml`).
2. Ant Design `Table` has no row components such as `Table.Row`; a draggable row is passed as `components={{ body: { row: CleaningStatusRow } }}`. The row receives `data-row-key` (the record id), `className` and `style` from the table.
3. dnd-kit puts `role="button"` on a draggable element, so in edit mode rows are not `role="row"`. Tests find rows with `tbody tr.ant-table-row`.
4. The accessible name of the Save, Cancel and Reorder buttons includes the icon label (`save Save`, `close Cancel`), so e2e uses `/save/i`, `/cancel/i`, `/reorder/i`.

### Decisions already made (do not reopen)
1. **Edit mode is state, not a route.** A **Reorder** button copies the loaded rows into a `draft` state; `draft === null` means read-only. Leaving the page drops the state, so navigating away discards the draft; **Cancel** sets it to `null`.
2. **Dragging only reorders in state.** The existing `sort_order` values are kept as slots and reassigned to the rows in their new positions (rows 1, 2, 4 stay 1, 2, 4), so nothing is renumbered that the user did not move.
3. **Save writes only the rows whose `sort_order` changed**, one `useUpdate` call per row (`Promise.all`), then invalidates the `cleaning_statuses` resource. `useUpdateMany` is not used: it writes the same values to every id. On failure the page stays in edit mode with an error message.
4. **Edit and Delete are disabled in edit mode.** Mouse and keyboard (Space, arrows, Space) both drag: `PointerSensor` with an 8px activation distance, `KeyboardSensor` with `sortableKeyboardCoordinates`.
5. The Color column is **not** shown; the colour is the tag on the Name column, as before.

### Open questions (do not block)
1. Only the rows on the current page can be reordered if the list is paginated. The table has four rows today.
2. There is no e2e test for Save: the e2e suite runs in parallel and other specs rely on the seeded order. The Vitest test covers Save.

### Steps

#### Step 16. Install: `pnpm add @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities`
**Gate:** `git diff --stat package.json pnpm-lock.yaml`
**Expect:** both files change; `package.json` gains the three packages.

#### Step 17. Create `src/features/cleaning-statuses/components/CleaningStatusRow.tsx`
A `<tr>` using `useSortable({ id: props['data-row-key'] })` with `CSS.Translate`, `cursor: grab`, and the dnd-kit `attributes` and `listeners` spread on the row.

#### Step 18. Edit `src/features/cleaning-statuses/pages/CleaningStatusList.tsx`
Wrap the table in `DndContext` and `SortableContext`; add the `draft` state, the Reorder, Save and Cancel buttons, the drag-end handler (Decision 2) and the save handler (Decision 3); pass `components={{ body: { row: CleaningStatusRow } }}` only in edit mode.

#### Step 19. Create `src/features/cleaning-statuses/pages/CleaningStatusList.test.tsx`
Seven Vitest tests: read-only start, edit mode buttons and disabled actions, drag keeps the order values, ignored drops, Cancel restores, Save writes only changed rows, failed save stays in edit mode. `DndContext` is mocked to capture `onDragEnd`.

#### Step 20. Edit `e2e/cleaning-statuses.spec.ts`
Add a test: Reorder shows Save and Cancel, a keyboard drag moves the first row, Cancel restores the original order.

#### Step 21. Phase 5 gate
**Gate:** `pnpm lint && pnpm typecheck && pnpm format:check && pnpm vitest run && pnpm exec playwright test e2e/cleaning-statuses.spec.ts`
**Expect:** all pass; the Playwright spec has 2 passing tests besides setup.

### Conventional commits (Phase 5)
9. `chore(web): add dnd-kit for drag-and-drop reordering`. Stage: `package.json`, `pnpm-lock.yaml`.
10. `feat(web): reorder cleaning statuses by drag and drop`. Stage: `src/features/cleaning-statuses/components/CleaningStatusRow.tsx`, `src/features/cleaning-statuses/pages/CleaningStatusList.tsx`.
11. `test(web): cover cleaning statuses drag-and-drop reordering`. Stage: `src/features/cleaning-statuses/pages/CleaningStatusList.test.tsx`.
12. `test(e2e): cover cancelling a cleaning statuses reorder`. Stage: `e2e/cleaning-statuses.spec.ts`.
13. `docs(plans): rename the plan to T3C-F42 and add the reorder phase`. Stage: `.claude/plans/T3C-F42-Sort-By-Cleaning-Status.md`, `.claude/plans/T3C-NNN-Cleaning-Jobs-Status-Sort.md` (the deletion).

## Conventional commits

Branch: `feat/T3C-F42-Sort-By-Cleaning-Status`. Stage explicit paths only. Every commit ends with the footer lines (replace `NNN` with the ticket once there is one):

```
Refs: T3C-NNN
Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
```

1. `docs(plans): add the cleaning jobs status sort plan`. Stage: `.claude/plans/T3C-NNN-Cleaning-Jobs-Status-Sort.md` (skip if already committed).
2. `feat(db): sort cleaning jobs by status in life-cycle order` (after Step 2's gate). Stage: `supabase/migrations/0042_cleaning_status_sort.sql`, `supabase/seeds/02_reference_data.sql`, `src/types/database.types.ts`. Body: statuses gain `sort_order`; `get_cleaning_jobs` accepts the `status` sort key; same signature, so no drop.
3. `test(db): cover the cleaning jobs status sort` (after Step 3's gate). Stage: `supabase/tests/database/get_cleaning_jobs_status_sort.test.sql`.
4. `feat(web): sort the Cleaning Jobs list by status` (after Step 7's gate). Stage: `src/features/cleaning-jobs/api.ts`, `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`. Code and its unit test are one small pair, so one commit (no commit may leave the suites red).
5. `test(e2e): cover the Cleaning Jobs status sort` (after Step 8's gate). Stage: `e2e/cleaning-jobs.spec.ts`.
6. `docs(db): add the status sort to the list function doc` (after Step 9). Stage: `docs/architecture/0004-Cleaning-Jobs-List-Function.md`.

PR title: `feat(web): sort the Cleaning Jobs list by status` (base: see open question 4). Body from `.github/pull_request_template.md`, ending with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
