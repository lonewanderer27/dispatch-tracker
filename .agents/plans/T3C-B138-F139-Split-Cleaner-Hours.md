# T3C-B138-F139 Split cleaner hours across assigned cleaners

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- **T3C-B138 (Backend):** In The Tidy Team's operations model, `cleaning_jobs.hours` (and any latest extension in `cleaning_jobs_hour_durations.new_hours`) represents total billable cleaning hours for the job (for example, `4` hours @ `$35/hr = $140` regardless of `cleaners_needed`). Ops clarified that cleaner utilization must be computed dynamically as `cleaning hours / amount of cleaners` rather than crediting every assigned cleaner with the full job hours or creating a redundant per-cleaner-per-job hours table. Previously, `supabase/migrations/0107_cleaning_job_hours_and_extensions.sql` gave each assigned cleaner 100% of `coalesce(ext.new_hours, j.hours::numeric)` in both `get_cleaners_hours` and `get_dashboard_cleaner_utilization`, and `get_dashboard_booked_hours_vs_capacity` multiplied `effective_hours * j.cleaners_needed`.
- **T3C-F139 (Frontend):** Because the three RPCs keep the exact same signatures and return columns, the UI picks up the corrected utilization percentages and booked hours automatically without a schema change; however, summing fractional split hours (e.g. `1.1 + 2.2`) in `CleanerAssignment.tsx` requires rounding to 2 decimals to prevent JavaScript IEEE-754 floating-point display artifacts in the tooltip.

## Facts (verified 2026-12-30)

1. Latest migration in `supabase/migrations/`: `0107_cleaning_job_hours_and_extensions.sql`. Next free number: `0108`.
2. `supabase/migrations/0107_cleaning_job_hours_and_extensions.sql`:
   - lines 1007–1109 define `public.get_cleaners_hours(date, date, text, uuid[])` summing `coalesce(ext.new_hours, j.hours::numeric)` per assigned cleaner without dividing by assigned cleaner count;
   - lines 1111–1172 define `public.get_dashboard_booked_hours_vs_capacity(text)` summing `coalesce(ext.new_hours, j.hours::numeric) * j.cleaners_needed`;
   - lines 1174–1245 define `public.get_dashboard_cleaner_utilization(date, date, text)` summing `coalesce(ext.new_hours, j.hours::numeric)` per assigned cleaner without dividing by assigned cleaner count.
3. `src/features/cleaning-jobs/components/CleanerAssignment.tsx` lines 45–50 document weekly utilization in the JSDoc comment without noting the per-job split across assigned cleaners, and lines 128–130 sum `Object.values(hoursInfo.hours_by_status)` directly without rounding `totalHours`.
4. `src/features/cleaning-jobs/components/CleanerAssignment.test.tsx` lines 294–299 end the `describe('CleanerAssignment', ...)` block.
5. `supabase/tests/database/get_cleaners_hours.test.sql`:
   - line 5 sets `select plan(13);`;
   - lines 67–80 assign 2 cleaners to jobs `...0091` (6h Booked), `...0092` (4h Confirmed), and `...0096` (5h Booked);
   - lines 146–152, 163–166, 196–198, 205–207, and 228–230 assert unsplit totals (`6`, `4`, `5`, `25.00%`, `15.00%`);
   - lines 234–235 end with `select * from finish(); rollback;`.
6. `supabase/tests/database/dashboard_rpcs.test.sql` sets `select plan(37);` on line 5 and ends on lines 263–264 with `select * from finish(); rollback;`.
7. `supabase/tests/database/cleaning_job_hour_extensions.test.sql` sets `select plan(24);` on line 6 and ends on lines 213–215 with `reset role; select * from finish(); rollback;`.
8. `docs/architecture/0032-Cleaning-Job-Hours-And-Extensions.md` line 14 states `get_cleaners_hours and dashboard capacity/utilization RPCs sum coalesce(latest.new_hours, j.hours::numeric).`
9. `docs-site/src/content/docs/clients-cleaners-companies/cleaners.md` lines 28–29 describe capacity hours and cancelled job exclusion without explaining the per-job split across assigned cleaners.
10. `docs-site/src/content/docs/cleaning-jobs/create-and-edit-jobs.md` lines 31–33 describe `Hours` and `Assign cleaners` without explaining the per-job split across assigned cleaners.

## Decisions already made (do not reopen)

- **Dynamic computation over a new table:** Do not create a per-cleaner-per-job hours table. Compute each cleaner's share dynamically inside `get_cleaners_hours` and `get_dashboard_cleaner_utilization`.
- **Divisor is `assigned_count`:** Divide `coalesce(ext.new_hours, j.hours::numeric)` by the count of rows in `public.cleaning_job_assignments` for that `cleaning_job_id` (not `cleaning_jobs.cleaners_needed`). Because jobs in those CTEs join `cleaning_job_assignments`, `assigned_count >= 1` is guaranteed.
- **Keep `get_dashboard_booked_hours_vs_capacity` aligned:** Remove `* j.cleaners_needed` so daily booked team hours equal `sum(coalesce(ext.new_hours, j.hours::numeric))` (matching `(hours / N) * N = hours` and covering unassigned booked jobs).
- **Avoid intermediate rounding drift:** Keep unrounded `numeric` division (`effective_hours / assigned_count`) inside the `sum(...)` before computing `utilization` / `utilization_percent`. Round displayed `hours_by_status` values and `booked_hours` to 2 decimal places with `trim_scale(...)` in SQL, and round `totalHours` in `CleanerAssignment.tsx` with `Math.round(rawTotalHours * 100) / 100`.
- **No `db:types` regeneration needed:** None of the three RPCs change their parameter names, parameter types, or return table columns.

### Open questions (do not block)

- If Ops later needs unequal per-cleaner splits on the same job or payroll actuals separate from billed job hours, add a nullable `hours` override column on `cleaning_job_assignments` (`coalesce(a.hours, effective_hours / assigned_count)`) rather than replacing the dynamic default.

## Out of scope

- Creating a `cleaning_job_cleaner_hours` table or adding per-cleaner hour inputs to the Cleaning Job Create/Edit forms.
- Changing `get_cleaning_jobs`, `extend_cleaning_job_hours`, or `cleaning_jobs_hour_durations`.
- Running `pnpm test:fn` or `pnpm test:e2e` unless running the full release gate.

## Steps

### Phase 1 — Database migration and pgTAP tests

#### Step 0 — Backup local database before migration

**Gate**

```bash
mkdir -p /tmp/dispatch-tracker-backups && supabase db dump --local -f /tmp/dispatch-tracker-backups/pre-0108.sql
```

**Expect:** Command exits 0 and creates `/tmp/dispatch-tracker-backups/pre-0108.sql` (start local Supabase first with `pnpm db:start` if stopped).

#### Step 1 — Create migration `supabase/migrations/0108_cleaner_utilization_split_by_assigned.sql`

Create `supabase/migrations/0108_cleaner_utilization_split_by_assigned.sql` with the full contents below:

```sql
-- 0108_cleaner_utilization_split_by_assigned:
-- 1) Split each job's effective hours evenly across its assigned cleaners (effective_hours / assigned_count)
--    in get_cleaners_hours and get_dashboard_cleaner_utilization.
-- 2) Remove the `* j.cleaners_needed` multiplier from get_dashboard_booked_hours_vs_capacity so team
--    booked hours sum each job's effective cleaning hours once (matching (hours / N) * N).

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
  job_shares as (
    select
      j.id as cleaning_job_id,
      s.name as status_name,
      coalesce(ext.new_hours, j.hours::numeric)
        / (select count(*)::numeric
             from public.cleaning_job_assignments a2
            where a2.cleaning_job_id = j.id) as cleaner_hours
    from public.cleaning_jobs j
    join public.cleaning_statuses s on s.id = j.cleaning_status_id
    left join lateral (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where d.cleaning_job_id = j.id
       order by d.created_at desc, d.new_hours desc, d.id desc
       limit 1
    ) ext on true
    where j.schedule >= v_from
      and j.schedule < v_to
      and s.id <> v_cancelled_id
      and (coalesce(cardinality(p_cleaning_status_ids), 0) = 0
           or j.cleaning_status_id = any (p_cleaning_status_ids))
      and exists (
        select 1
          from public.cleaning_job_assignments a0
         where a0.cleaning_job_id = j.id
      )
  ),
  job_hours_by_status as (
    select
      a.cleaner_id,
      js.status_name,
      coalesce(sum(js.cleaner_hours), 0)::numeric as raw_hours,
      coalesce(trim_scale(round(sum(js.cleaner_hours), 2)), 0) as hours
    from public.cleaning_job_assignments a
    join job_shares js on js.cleaning_job_id = a.cleaning_job_id
    group by a.cleaner_id, js.status_name
  ),
  cleaner_status_totals as (
    select
      c.id as cleaner_id,
      coalesce(
        jsonb_object_agg(s.name, coalesce(jhs.hours, 0)),
        '{}'::jsonb
      ) as hours_by_status,
      coalesce(sum(jhs.raw_hours), 0)::numeric as total_hours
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
      coalesce(sum(coalesce(ext.new_hours, j.hours::numeric)), 0)::numeric as hrs
    from public.cleaning_jobs j
    left join lateral (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where d.cleaning_job_id = j.id
       order by d.created_at desc, d.new_hours desc, d.id desc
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
    trim_scale(coalesce(b.hrs, 0))::numeric,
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
  job_shares as (
    select
      j.id as cleaning_job_id,
      coalesce(ext.new_hours, j.hours::numeric)
        / (select count(*)::numeric
             from public.cleaning_job_assignments a2
            where a2.cleaning_job_id = j.id) as cleaner_hours
    from public.cleaning_jobs j
    left join lateral (
      select d.new_hours
        from public.cleaning_jobs_hour_durations d
       where d.cleaning_job_id = j.id
       order by d.created_at desc, d.new_hours desc, d.id desc
       limit 1
    ) ext on true
    where j.cleaning_status_id <> v_cancelled_id
      and j.schedule >= v_from
      and j.schedule < v_to
      and exists (
        select 1
          from public.cleaning_job_assignments a0
         where a0.cleaning_job_id = j.id
      )
  ),
  booked as (
    select
      a.cleaner_id,
      coalesce(sum(js.cleaner_hours), 0)::numeric as hrs
    from public.cleaning_job_assignments a
    join job_shares js on js.cleaning_job_id = a.cleaning_job_id
    group by a.cleaner_id
  )
  select
    c.id,
    concat_ws(' ', c.first_name, c.middle_name, c.last_name),
    trim_scale(round(coalesce(b.hrs, 0), 2)) as booked_hours,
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
```

#### Step 2 — Update pgTAP tests

1. Edit `supabase/tests/database/get_cleaners_hours.test.sql`:

   - Find (line 5):
     ```sql
     select plan(13);
     ```
   - Replace with:

     ```sql
     select plan(14);
     ```

   - Find (lines 146–152):
     ```sql
       $$values
         ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 6, "Confirmed": 4, "In Progress": 0, "Done": 0}'::jsonb, 25.00::numeric),
         ('c2000000-0000-0000-0000-000000000092'::uuid, '{"Booked": 0, "Confirmed": 0, "In Progress": 15, "Done": 15}'::jsonb, 100::numeric),
         ('c2000000-0000-0000-0000-000000000093'::uuid, '{"Booked": 5, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 100::numeric),
         ('c2000000-0000-0000-0000-000000000094'::uuid, '{"Booked": 4, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, null::numeric),
         ('c2000000-0000-0000-0000-000000000095'::uuid, '{"Booked": 0, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 0.00::numeric)$$,
     ```
   - Replace with:

     ```sql
       $$values
         ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 3, "Confirmed": 2, "In Progress": 0, "Done": 0}'::jsonb, 12.50::numeric),
         ('c2000000-0000-0000-0000-000000000092'::uuid, '{"Booked": 0, "Confirmed": 0, "In Progress": 15, "Done": 15}'::jsonb, 100::numeric),
         ('c2000000-0000-0000-0000-000000000093'::uuid, '{"Booked": 2.5, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 100::numeric),
         ('c2000000-0000-0000-0000-000000000094'::uuid, '{"Booked": 4, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, null::numeric),
         ('c2000000-0000-0000-0000-000000000095'::uuid, '{"Booked": 0, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 0.00::numeric)$$,
     ```

   - Find (lines 163–166):
     ```sql
       $$values
         ('c2000000-0000-0000-0000-000000000096'::uuid, '{"Booked": 6, "Confirmed": 4, "In Progress": 0, "Done": 0}'::jsonb, 25.00::numeric),
         ('c2000000-0000-0000-0000-000000000097'::uuid, '{"Booked": 5, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 25.00::numeric)$$,
     ```
   - Replace with:

     ```sql
       $$values
         ('c2000000-0000-0000-0000-000000000096'::uuid, '{"Booked": 3, "Confirmed": 2, "In Progress": 0, "Done": 0}'::jsonb, 12.50::numeric),
         ('c2000000-0000-0000-0000-000000000097'::uuid, '{"Booked": 2.5, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 12.50::numeric)$$,
     ```

   - Find (lines 196–198):
     ```sql
       $$values
         ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 6, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 15.00::numeric)$$,
     ```
   - Replace with:

     ```sql
       $$values
         ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 3, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 7.50::numeric)$$,
     ```

   - Find (lines 205–207):
     ```sql
       $$values
         ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 6, "Confirmed": 4, "In Progress": 0, "Done": 0}'::jsonb, 25.00::numeric)$$,
     ```
   - Replace with:

     ```sql
       $$values
         ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 3, "Confirmed": 2, "In Progress": 0, "Done": 0}'::jsonb, 12.50::numeric)$$,
     ```

   - Find (lines 228–235):
     ```sql
       $$values
         ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 6, "Confirmed": 4, "In Progress": 0, "Done": 0}'::jsonb, 25.00::numeric)$$,
       'cancelled jobs are excluded from cleaner hours and utilization'
     );
     reset role;

     select * from finish();
     rollback;
     ```
   - Replace with:
     ```sql
       $$values
         ('c2000000-0000-0000-0000-000000000091'::uuid, '{"Booked": 3, "Confirmed": 2, "In Progress": 0, "Done": 0}'::jsonb, 12.50::numeric)$$,
       'cancelled jobs are excluded from cleaner hours and utilization'
     );
     reset role;

     -- 14: Uneven 3-cleaner split divides by assigned_count (not cleaners_needed) and avoids rounding drift.
     insert into public.cleaners (id, first_name, last_name) values
       ('c2000000-0000-0000-0000-000000000098', 'Rpc', 'SplitA'),
       ('c2000000-0000-0000-0000-000000000099', 'Rpc', 'SplitB'),
       ('c2000000-0000-0000-0000-00000000009a', 'Rpc', 'SplitC');
     insert into public.cleaners_hours (cleaner_id, hours, effective_period) values
       ('c2000000-0000-0000-0000-000000000098', 40, daterange('2099-01-01', null, '[)'));
     insert into public.cleaning_jobs (id, schedule, client_id, property_id, cleaning_status_id, hours, cleaners_needed, rate) values
       ('c3000000-0000-0000-0000-000000000099', '2099-01-08 15:00:00+00', 'c1000000-0000-0000-0000-000000000097', 'c6000000-0000-0000-0000-000000000097', '10000000-0000-0000-0000-000000000001', 5, 4, 175);
     insert into public.cleaning_job_assignments (cleaner_id, cleaning_job_id) values
       ('c2000000-0000-0000-0000-000000000098', 'c3000000-0000-0000-0000-000000000099'),
       ('c2000000-0000-0000-0000-000000000099', 'c3000000-0000-0000-0000-000000000099'),
       ('c2000000-0000-0000-0000-00000000009a', 'c3000000-0000-0000-0000-000000000099');

     set local role authenticated;
     select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
     select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
     select results_eq(
       $$select cleaner_id, hours_by_status, utilization
           from public.get_cleaners_hours('2099-01-05', '2099-01-11', 'UTC')
          where cleaner_id = 'c2000000-0000-0000-0000-000000000098'$$,
       $$values
         ('c2000000-0000-0000-0000-000000000098'::uuid, '{"Booked": 1.67, "Confirmed": 0, "In Progress": 0, "Done": 0}'::jsonb, 4.17::numeric)$$,
       'divides 5h job across 3 assigned cleaners even when cleaners_needed is 4'
     );
     reset role;

     select * from finish();
     rollback;
     ```

2. Edit `supabase/tests/database/dashboard_rpcs.test.sql`:

   - Find (line 5):
     ```sql
     select plan(37);
     ```
   - Replace with:

     ```sql
     select plan(39);
     ```

   - Find (lines 263–264):
     ```sql
     select * from finish();
     rollback;
     ```
   - Replace with:
     ```sql
     -- 47-48: Multi-cleaner split in get_dashboard_cleaner_utilization and no cleaners_needed multiplier in booked_hours_vs_capacity
     reset role;
     do $$
     declare
       v_cleaner_2 constant uuid := 'c9000000-0000-0000-0000-000000000002';
       v_cleaner_3 constant uuid := 'c9000000-0000-0000-0000-000000000003';
       v_job_split constant uuid := 'e9100000-0000-0000-0000-000000000005';
       v_job_cap   constant uuid := 'e9100000-0000-0000-0000-000000000006';
       v_today     date := (now() at time zone 'America/Edmonton')::date;
       v_target    date := v_today + 2;
       v_before    numeric;
       v_after     numeric;
     begin
       insert into public.cleaners (id, first_name, last_name) values
         (v_cleaner_2, 'Amy', 'SplitTest'),
         (v_cleaner_3, 'Bob', 'SplitTest');
       insert into public.cleaners_hours (cleaner_id, hours, effective_period) values
         (v_cleaner_2, 35, daterange('2033-05-01', '2033-05-31', '[]'));

       insert into public.cleaning_jobs (id, client_id, property_id, cleaning_status_id, schedule, hours, cleaners_needed, rate) values
         (v_job_split, 'd9000000-0000-0000-0000-000000000001', 'e9000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '2033-05-10T16:00:00Z', 7, 3, 245.00);
       insert into public.cleaning_job_assignments (cleaner_id, cleaning_job_id) values
         (v_cleaner_2, v_job_split),
         (v_cleaner_3, v_job_split);

       -- Measure booked_hours delta for a job with hours=6, cleaners_needed=3 in the next 14 days
       select booked_hours into v_before
         from public.get_dashboard_booked_hours_vs_capacity('America/Edmonton')
        where day = v_target;

       insert into public.cleaning_jobs (id, client_id, property_id, cleaning_status_id, schedule, hours, cleaners_needed, rate) values
         (v_job_cap, 'd9000000-0000-0000-0000-000000000001', 'e9000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', (v_target::timestamp + time '10:00') at time zone 'America/Edmonton', 6, 3, 210.00);

       select booked_hours into v_after
         from public.get_dashboard_booked_hours_vs_capacity('America/Edmonton')
        where day = v_target;

       perform set_config('app.test_cap_delta', (v_after - v_before)::text, true);
     end $$;

     set local role authenticated;
     select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-0000000000cc', true);

     select is(
       (select booked_hours
          from public.get_dashboard_cleaner_utilization('2033-05-01', '2033-05-31', 'America/Edmonton')
         where cleaner_id = 'c9000000-0000-0000-0000-000000000002'),
       3.5::numeric,
       'get_dashboard_cleaner_utilization splits 7h job across 2 assigned cleaners (3.5h)'
     );
     select is(
       current_setting('app.test_cap_delta')::numeric,
       6::numeric,
       'get_dashboard_booked_hours_vs_capacity adds 6h (not 6 * cleaners_needed = 18h)'
     );

     select * from finish();
     rollback;
     ```

3. Edit `supabase/tests/database/cleaning_job_hour_extensions.test.sql`:

   - Find (line 6):
     ```sql
     select plan(24);
     ```
   - Replace with:

     ```sql
     select plan(26);
     ```

   - Find (lines 213–215):
     ```sql
     reset role;
     select * from finish();
     rollback;
     ```
   - Replace with:
     ```sql
     -- 25-26: Assigning a second cleaner splits extended hours (7 / 2 = 3.5) in both RPCs.
     reset role;
     insert into public.cleaners (id, first_name, last_name) values ('e1000000-0000-0000-0000-000000000089', 'Leo', 'Ext');
     insert into public.cleaning_job_assignments (cleaning_job_id, cleaner_id) values
       ('f0000000-0000-0000-0000-000000000083', 'e1000000-0000-0000-0000-000000000089');

     set local role authenticated;
     select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
     select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

     select is(
       (select (hours_by_status->>'In Progress')::numeric
          from public.get_cleaners_hours('2098-05-04', '2098-05-10', 'UTC')
         where cleaner_id = 'e1000000-0000-0000-0000-000000000088'),
       3.5::numeric,
       'get_cleaners_hours splits extended hours (7) across 2 assigned cleaners (3.5)'
     );
     select is(
       (select booked_hours
          from public.get_dashboard_cleaner_utilization('2098-05-04', '2098-05-10', 'UTC')
         where cleaner_id = 'e1000000-0000-0000-0000-000000000088'),
       3.5::numeric,
       'get_dashboard_cleaner_utilization splits extended hours (7) across 2 assigned cleaners (3.5)'
     );

     reset role;
     select * from finish();
     rollback;
     ```

**Gate**

```bash
./node_modules/.bin/supabase db reset && ./node_modules/.bin/supabase test db
```

**Expect:** `0108_cleaner_utilization_split_by_assigned.sql` applies cleanly and `supabase test db` reports `All tests successful` (`Files=83, Tests=1394, Result: PASS`).

---

### Phase 2 — UI rounding guard, unit test, and documentation

#### Step 3 — Update docstring and round summed hours in `CleanerAssignment.tsx`

Edit `src/features/cleaning-jobs/components/CleanerAssignment.tsx`:

- Find (lines 45–50):
  ```ts
  /**
   * Two lists side by side: the cleaners who can be assigned (Available) and the ones who are
   * (Assigned). Only cleaners who work for the chosen company are offered. Moving a cleaner changes
   * the form value. Search narrows a list by name; each cleaner displays weekly utilization booked
   * once a date and time are chosen.
   */
  ```
- Replace with:

  ```ts
  /**
   * Two lists side by side: the cleaners who can be assigned (Available) and the ones who are
   * (Assigned). Only cleaners who work for the chosen company are offered. Moving a cleaner changes
   * the form value. Search narrows a list by name; once a date and time are chosen, each cleaner
   * displays weekly utilization booked, splitting each job's effective hours evenly across its
   * assigned cleaners (or 100% to a single assigned cleaner).
   */
  ```

- Find (lines 128–130):
  ```ts
  const totalHours = hoursInfo
    ? Object.values(hoursInfo.hours_by_status).reduce((sum, hours) => sum + hours, 0)
    : 0
  ```
- Replace with:
  ```ts
  const rawTotalHours = hoursInfo
    ? Object.values(hoursInfo.hours_by_status).reduce((sum, hours) => sum + hours, 0)
    : 0
  const totalHours = Math.round(rawTotalHours * 100) / 100
  ```

#### Step 4 — Add fractional-hours unit test in `CleanerAssignment.test.tsx`

Edit `src/features/cleaning-jobs/components/CleanerAssignment.test.tsx`:

- Find (lines 294–299):
  ```tsx
    it('does not enable cleaner hours lookup before a schedule is picked', () => {
      render(<CleanerAssignment companyId="co1" timeZone="America/Edmonton" />)
      expect(useCleanersHours).toHaveBeenCalledWith(undefined, undefined, 'America/Edmonton', false)
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    })
  })
  ```
- Replace with:
  ```tsx
    it('does not enable cleaner hours lookup before a schedule is picked', () => {
      render(<CleanerAssignment companyId="co1" timeZone="America/Edmonton" />)
      expect(useCleanersHours).toHaveBeenCalledWith(undefined, undefined, 'America/Edmonton', false)
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    })

    it('displays fractional split hours cleanly without floating-point drift', async () => {
      useCleanersHours.mockReturnValue({
        data: [
          {
            cleaner_id: 'k2',
            hours_by_status: { Booked: 1.1, Confirmed: 2.2, 'In Progress': 0, Done: 0 },
            utilization: 8.25,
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
      await userEvent.hover(screen.getByText('Amy Lee Brown'))
      expect(
        await screen.findByText('8% utilized · 3.3h (Booked: 1.1h, Confirmed: 2.2h)'),
      ).toBeInTheDocument()
    })
  })
  ```

#### Step 5 — Update architecture and user-guide documentation

1. Edit `docs/architecture/0032-Cleaning-Job-Hours-And-Extensions.md`:

   - Find (line 14):
     ```markdown
     - **Effective hours across queries & UI:** `get_cleaning_jobs` returns `hours`, `effective_hours` (latest `new_hours` or `hours`), and `extension_count`, and supports sorting by `hours`. `get_cleaners_hours` and dashboard capacity/utilization RPCs sum `coalesce(latest.new_hours, j.hours::numeric)`. Duplicating (`schedule_next_cleaning_job`) and rescheduling (`reschedule_cancelled_cleaning_job`) copy the original `hours`.
     ```
   - Replace with:
     ```markdown
     - **Effective hours across queries & UI:** `get_cleaning_jobs` returns `hours`, `effective_hours` (latest `new_hours` or `hours`), and `extension_count`, and supports sorting by `hours`. `get_cleaners_hours` and `get_dashboard_cleaner_utilization` split `coalesce(latest.new_hours, j.hours::numeric)` evenly across the job's assigned cleaners (`effective_hours / assigned_count`, so a solo assigned cleaner receives all of the job's hours), while `get_dashboard_booked_hours_vs_capacity` sums `coalesce(latest.new_hours, j.hours::numeric)` directly (`0108`). Duplicating (`schedule_next_cleaning_job`) and rescheduling (`reschedule_cancelled_cleaning_job`) copy the original `hours`.
     ```

2. Edit `docs-site/src/content/docs/clients-cleaners-companies/cleaners.md`:

   - Find (lines 28–29):
     ```markdown
     - Enter new hours and choose an **Effective from** date (plus an optional **Effective until** date for temporary overrides, such as vacation or reduced availability).
     - Cancelled cleaning jobs are automatically excluded when calculating cleaner utilization against capacity hours.
     ```
   - Replace with:
     ```markdown
     - Enter new hours and choose an **Effective from** date (plus an optional **Effective until** date for temporary overrides, such as vacation or reduced availability).
     - **How cleaner utilization is calculated:** A job's cleaning hours (including any extended hours) are divided evenly across all cleaners assigned to that job (`cleaning hours ÷ assigned cleaners`). If only one cleaner is assigned, that cleaner receives all of the job's hours.
     - Cancelled cleaning jobs are automatically excluded when calculating cleaner utilization against capacity hours.
     ```

3. Edit `docs-site/src/content/docs/cleaning-jobs/create-and-edit-jobs.md`:

   - Find (lines 31–33):
     ```markdown
     - **Hours** _(required, whole hours `1` to `24`)_ and **Rate (CAD)** _(required)_.
     - **Pets** _(optional)_ and **Notes** _(optional)_.
     - **Assign cleaners** _(optional)_: Lists cleaners who work for the chosen company. Client-preferred cleaners are marked with a star (`★`).
     ```
   - Replace with:
     ```markdown
     - **Hours** _(required, whole hours `1` to `24`)_ and **Rate (CAD)** _(required)_. **Hours** represents the job's total cleaning hours, which are split evenly across the cleaners assigned to the job when computing cleaner utilization (or credited in full if only one cleaner is assigned).
     - **Pets** _(optional)_ and **Notes** _(optional)_.
     - **Assign cleaners** _(optional)_: Lists cleaners who work for the chosen company. Client-preferred cleaners are marked with a star (`★`). Each cleaner's utilization bar reflects their split share of booked cleaning hours for that week.
     ```

**Gate**

```bash
./node_modules/.bin/eslint . && ./node_modules/.bin/tsc -b && ./node_modules/.bin/prettier --check src/features/cleaning-jobs/components/CleanerAssignment.tsx src/features/cleaning-jobs/components/CleanerAssignment.test.tsx docs/architecture/0032-Cleaning-Job-Hours-And-Extensions.md docs-site/src/content/docs/clients-cleaners-companies/cleaners.md docs-site/src/content/docs/cleaning-jobs/create-and-edit-jobs.md .agents/plans/T3C-B138-F139-Split-Cleaner-Hours.md && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= ./node_modules/.bin/vitest run --maxWorkers=4
```

**Expect:** `0` ESLint errors, `tsc -b` exits 0, Prettier passes on all matched files, and Vitest reports `Test Files 319 passed (319)` / `Tests 1312 passed (1312)`.

---

## Rollback

- Database: re-apply the definitions of `get_cleaners_hours`, `get_dashboard_booked_hours_vs_capacity`, and `get_dashboard_cleaner_utilization` from `supabase/migrations/0107_cleaning_job_hours_and_extensions.sql` (or restore `/tmp/dispatch-tracker-backups/pre-0108.sql`) and delete `supabase/migrations/0108_cleaner_utilization_split_by_assigned.sql`.
- Tests, UI & docs: `git checkout -- supabase/tests/database/get_cleaners_hours.test.sql supabase/tests/database/dashboard_rpcs.test.sql supabase/tests/database/cleaning_job_hour_extensions.test.sql src/features/cleaning-jobs/components/CleanerAssignment.tsx src/features/cleaning-jobs/components/CleanerAssignment.test.tsx docs/architecture/0032-Cleaning-Job-Hours-And-Extensions.md docs-site/src/content/docs/clients-cleaners-companies/cleaners.md docs-site/src/content/docs/cleaning-jobs/create-and-edit-jobs.md`.

## Conventional commits

- Branch: `fix/T3C-B138-F139-Split-Cleaner-Hours` from `main`
- PR title: `fix(web,db): split cleaner hours across assigned cleaners`

1. **Database migration**
   - Subject: `fix(db): split cleaner utilization by assigned cleaners`
   - Stage: `supabase/migrations/0108_cleaner_utilization_split_by_assigned.sql`
   - Footer: `Refs: T3C-B138`

2. **Database tests**
   - Subject: `test(db): cover multi-cleaner utilization split and capacity sum`
   - Stage: `supabase/tests/database/get_cleaners_hours.test.sql supabase/tests/database/dashboard_rpcs.test.sql supabase/tests/database/cleaning_job_hour_extensions.test.sql`
   - Footer: `Refs: T3C-B138`

3. **UI rounding guard**
   - Subject: `fix(web): round summed fractional cleaner hours in picker`
   - Stage: `src/features/cleaning-jobs/components/CleanerAssignment.tsx`
   - Footer: `Refs: T3C-F139`

4. **UI unit test**
   - Subject: `test(web): verify fractional cleaner hour tooltip rounding`
   - Stage: `src/features/cleaning-jobs/components/CleanerAssignment.test.tsx`
   - Footer: `Refs: T3C-F139`

5. **User guide, ADR, and plan**
   - Subject: `docs(plans): document split cleaner hours across docs and plan`
   - Stage: `.agents/plans/T3C-B138-F139-Split-Cleaner-Hours.md docs/architecture/0032-Cleaning-Job-Hours-And-Extensions.md docs-site/src/content/docs/clients-cleaners-companies/cleaners.md docs-site/src/content/docs/cleaning-jobs/create-and-edit-jobs.md`
   - Footer: `Refs: T3C-B138, T3C-F139`
