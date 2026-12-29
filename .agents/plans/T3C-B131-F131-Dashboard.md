# T3C-B131, T3C-F131 Dashboard backend RPCs and `@ant-design/charts` UI

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". On any mismatch, or when the code does not match the Facts, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Note any pre-existing uncommitted files in `git status --short` (`deno.lock`, `.agents/plans/T3C-B32-Logs-Table.md`, `.agents/plans/T3C-B56-Logs-Seed.md`, `.agents/plans/T3C-F110-Audit-Logs.md`, `.agents/plans/T3C-F100-Dashboard-Metrics-Research.md`, `.agents/plans/T3C-F100-Dashboard-Charts-Preview.html`) and never stage or overwrite them. Every new file below is given in full and every edit as an exact find and replace: copy them byte for byte.

## User stories

- **T3C-B131** (Backend / Dashboard, Highest): Build performant, RLS-respecting PostgreSQL RPCs (one separate RPC per chart, plus KPIs and live action worklists) and covering/partial indexes to power a single cohesive dashboard.
- **T3C-F131** (Frontend / Dashboard, High; pre-req `T3C-B131`): Replace the placeholder welcome screen at `/` with one cohesive interactive Dashboard using `@ant-design/charts` — URL-synced period filter, 6-card KPI row, 4 live attention worklists with drill-down links, and 15+1 unified charts (no separate Operations vs Business owner views or tabs).

## Why

Today `src/features/dashboard/pages/DashboardPage.tsx` only displays `"Welcome, <name>"`. Operations and business owners have no at-a-glance view of weekly job coverage, capacity utilization, overdue invoices, unbilled Done jobs, cancellation recovery, or revenue trends. Dedicated single-purpose `security invoker` RPCs backed by partial covering indexes keep every query fast as tables grow while letting the frontend load each chart independently in parallel without duplicating business rules in the browser.

## Facts (verified 2026-12-29)

1. `main` is at commit `3639767`. Latest migration in `supabase/migrations/` is `0103_clients_and_company_cleaners_created_at.sql`; next free migration number is **`0104`**.
2. Latest architecture doc in `docs/architecture/` is `0028-Cancelled-Cleaning-Job-And-Reschedule.md`; next free number is **`0029`**.
3. `src/features/dashboard/routes.tsx:6-17` already lazy-loads `DashboardPage` at `/` (`dashboardFeature`, listed first in `src/app/features.ts:18`).
4. `src/features/dashboard/pages/DashboardPage.tsx:1-15` renders only `<Typography.Title level={3} style={{ margin: 0 }}>Welcome{identity?.name ? `, ${identity.name}` : ''}</Typography.Title>`.
5. Fixed status UUIDs in the database and frontend:
   - `cleaning_statuses` (`supabase/seeds/04_cleaning_statuses.sql`, `src/shared/status-stepper/lifecycleStatus.ts`): Booked `10000000-0000-0000-0000-000000000001`, Confirmed `10000000-0000-0000-0000-000000000002`, In Progress `10000000-0000-0000-0000-000000000003`, Done `10000000-0000-0000-0000-000000000004`, Cancelled `10000000-0000-0000-0000-000000000005`.
   - `invoice_statuses` (`supabase/seeds/20_invoice_statuses.sql`, `src/shared/invoice-check/invoiceStatus.ts`): Draft `20000000-0000-0000-0000-000000000001`, Sent `20000000-0000-0000-0000-000000000002`, Paid `20000000-0000-0000-0000-000000000003`, Void `20000000-0000-0000-0000-000000000004`, Partially Paid `20000000-0000-0000-0000-000000000005`.
6. Existing tables and key indexes:
   - `cleaning_jobs` (`0022`, `0101`): `schedule`, `cleaning_status_id`, `client_id`, `est_hours`, `cleaners_needed`, `rate`, `cancellation_reason`, `rescheduled_to_job_id`.
   - `cleaning_job_assignments` (`0024`): `unique (cleaning_job_id, cleaner_id)` and `cleaning_job_assignments_cleaner_id_idx`.
   - `cleaning_job_cleaning_types` (`0026`): `unique (cleaning_job_id, cleaning_type_id)`.
   - `cleaning_job_updates` (`0099`): `(id, cleaning_job_id, old_status_id, new_status_id, changed_by, created_at)` with `cleaning_job_updates_job_created_at_idx`.
   - `cleaners_hours` (`0086`): `(id, cleaner_id, hours, effective_period)` where `hours` is weekly allotted hours and `effective_period` is a non-overlapping `daterange` (see `src/features/cleaning-jobs/utils/cleanerHoursWeek.ts`).
   - `recurring_cleaning_jobs` (`0091`) + `recurring_types` (`0091`).
   - `invoices` (`0056`, `0078`, `0089`, `0096`, `0100`): `subtotal`, `gst_amount`, `tip`, `total`, `paid_amount`, `invoice_date`, `due_date`, `bill_to_company_id`, `client_id`, `invoice_status_id`, with `invoices_active_payment_idx` and `invoice_cleaning_jobs_cleaning_job_id_idx`.
   - `invoices_updates` (`0100`): `(id, invoice_id, old_status_id, new_status_id, changed_by, created_at)`.
   - `payments` (`0096`): `(id, invoice_id, amount, paid_on, payment_method, ...)`, currently indexed only on `invoice_id`.
   - `clients` (`0007`, `0103`): `(id, company_id, name, created_at)` with `clients_created_at_idx`.
   - `public.is_valid_time_zone(text)` exists from `0027_profiles_preferred_time_zone.sql`.
7. Drill-down list URL formats:
   - Cleaning Jobs (`src/features/cleaning-jobs/utils/cleaningJobUrlQuery.ts`): `/cleaning-jobs?status=<uuid>` and `payment=no_invoice` (shows active filter chips). Job show route: `/cleaning-jobs/show/:id`.
   - Invoices (`src/features/invoices/utils/invoiceUrlQuery.ts`): `/invoices?status=<uuid1>,<uuid2>`.
8. Shared helpers available:
   - `src/shared/time-zone/usePreferredTimeZone.ts` (`usePreferredTimeZone`), `src/shared/time-zone/timeZone.ts` (`DEFAULT_TIME_ZONE`, `formatSchedule`).
   - `src/shared/date-range/dateRange.ts` (`todayInTimeZone`).
   - `src/shared/theme/useResolvedTheme.ts` (`useResolvedTheme`).
   - `src/shared/invoice-check/invoiceFormat.ts` (`formatCad`).
   - `src/shared/color-motif/colorMotif.ts` (`ColorMotif`, `toColorMotif`).
   - `src/shared/supabase.ts` (`supabase`, `AppSupabaseClient`).
9. `e2e/docs/screenshots.docs.ts:45-47` visits `/` and asserts `await expect(page.getByText(/welcome/i)).toBeVisible()`, so `DashboardPage` keeps `"Welcome, <name>"` visible as a subtitle.
10. `tsconfig.app.json` enables `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`. `eslint.config.js` enforces `strictTypeChecked`, `stylisticTypeChecked`, `@/` alias imports (never `../`), and feature isolation. `.prettierrc.json` uses `"semi": false`, `"singleQuote": true`, `"trailingComma": "all"`, `"printWidth": 100`.
11. `vitest.config.ts` runs `src/**/*.test.ts` in Node (`unit` project) and `src/**/*.test.tsx` in jsdom (`dom` project). All Vitest suites must pass with `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm test`.

## Decisions already made (do not reopen)

- **One RPC per chart (plus KPIs and Worklists):** 18 `stable security invoker` RPCs (`get_dashboard_kpis`, `get_dashboard_worklists`, and 16 chart RPCs) backed by 8 partial/covering indexes in `0104_dashboard_rpcs.sql`. Because they are `security invoker`, existing RLS and `has_permission` rules apply to all roles (including `User`), and `anon` execute is revoked.
- **Role access:** All authenticated roles with read permission (including **User**) see all KPIs, worklists, and charts.
- **Period filter & comparison (`T3C-F131`):** URL-synced `Segmented` filter bar (`Select` on narrow screens) matching `CleaningJobFilterBar`: `This week`, `This month` (default), `Last 3 months`, `Last 6 months`, `This year`, `Custom range` (`DatePicker.RangePicker`). Period-scoped KPIs compare against the immediately preceding window of the same day count, with a clear `Comparing <current> vs <previous>` caption.
- **Top KPI row (6 cards):**
  - Period-filtered (with `%` delta): **Invoiced revenue** (`invoices.subtotal` by `invoice_date`, excluding Draft & Void), **Cash collected** (`payments.amount` by `paid_on`), **New clients** (`clients.created_at`).
  - Live snapshots: **Outstanding receivables** (`total - paid_amount` on Sent + Partially Paid), **Overdue receivables** (same with `due_date < today`), **Unbilled revenue** (`cleaning_jobs.rate` on Done jobs with no non-Void invoice).
- **Operations worklists (4 live queues):** Understaffed upcoming jobs, Past jobs not marked Done, Done jobs not invoiced (with total `$`), Cancelled jobs not rescheduled — each showing total count, top 5 items linking to `/cleaning-jobs/show/:id`, and a `View all` link to the filtered `/cleaning-jobs` list.
- **Single cohesive dashboard layout:** All KPIs, live attention worklists, scheduling/capacity charts, and financial/growth charts live together on one unified `DashboardPage` (no separate Operations vs Business owner views, tabs, or section dividers). The page flows from headline KPIs → live attention worklists → 6 wide 2-column pulse charts → 9 3-column breakdown & trend charts → collapsible cancellation-revenue panel.
- **Charts (`@ant-design/charts` v2, lazy-loaded via `DashboardPage`):**
  - **Pulse & capacity row pairs (`DashboardPulseCharts`):** Jobs this week by status (stacked Column), Invoiced vs collected per month (grouped Column), Booked hours vs capacity next 14 days (Area + dashed capacity Line via `DualAxes`), Receivables aging (Column by bucket), Cleaner utilisation (uncapped % horizontal Bar, >100% red), Status funnel (horizontal Bar over `cleaning_job_updates`).
  - **Breakdowns & trends (`DashboardBreakdownCharts`):** Revenue by bill-to company (Donut `Pie`), Revenue by cleaning type (Donut `Pie`, splitting multi-type job `rate` evenly across its types), Payment method mix (Donut `Pie`), Jobs by cleaning type (Donut `Pie`), Recurring vs one-off jobs (Donut `Pie`), New clients per month (stacked Column by company), Revenue from new vs returning clients (stacked Column), Days to pay & days to invoice (multi-series `Line`), Cancellations per month (stacked Column + rate Line via `DualAxes`), plus collapsible/optional _Lost vs saved revenue from cancellations_ (stacked Column).
- **Cleaner capacity daily math:** `cleaners_hours.hours` represents weekly allotted hours; daily capacity for any date `d` is `sum(hours / 7.0)` across `cleaners_hours` rows where `effective_period @> d`, so weekly ranges equal exact allotted hours and multi-week/override ranges scale accurately.
- **Client-level revenue new vs returning:** Invoices with `bill_to_company_id` and `client_id is null` (subcontractor batch invoices) count under `'Returning'`.

### Open questions (do not block)

- None.

## Out of scope

- The 6 unchosen charts from research (_Recurring series with no next job_, _Low ratings_, _Jobs by city and property type_, _Average rating per month_, _Top 10 clients by revenue_, _Active cleaners per company_).
- Scoping the dashboard by `profiles.company_id` (shows all companies per user's RLS permissions).
- Adding new columns (`clients` pre-`0103` backfill, cleaner pay/margin, actual hours).

---

## Phase 1: Backend — Indexes, 18 Dashboard RPCs & pgTAP Tests (`T3C-B131`)

### Step 0: Verify baseline

1. Run `git status --short && pnpm test && pnpm test:db`.
2. **Gate:** `git status --short && pnpm test && pnpm test:db`
   - **Expect:** Only known pre-existing untracked/modified files in `git status`, all Vitest suites pass, and all pgTAP suites pass. Stop and report if any pre-existing test fails.

### Step 1: Create `supabase/migrations/0104_dashboard_rpcs.sql`

Create `supabase/migrations/0104_dashboard_rpcs.sql` with the exact content below:

```sql
-- 0104_dashboard_rpcs: covering/partial indexes and 18 single-purpose security-invoker RPCs for
-- Operations and Business Owner dashboard KPIs, live worklists, and charts (T3C-B131).

-- ============================================================================
-- 1. Partial & covering indexes for dashboard aggregations
-- ============================================================================

create index cleaning_jobs_active_schedule_idx
  on public.cleaning_jobs (schedule)
  include (cleaning_status_id, client_id, est_hours, cleaners_needed, rate)
  where cleaning_status_id <> '10000000-0000-0000-0000-000000000005';

create index cleaning_jobs_cancelled_unrescheduled_idx
  on public.cleaning_jobs (schedule desc)
  include (client_id, rate, cancellation_reason)
  where cleaning_status_id = '10000000-0000-0000-0000-000000000005'
    and rescheduled_to_job_id is null;

create index cleaning_jobs_cancelled_schedule_idx
  on public.cleaning_jobs (schedule)
  include (rate, rescheduled_to_job_id)
  where cleaning_status_id = '10000000-0000-0000-0000-000000000005';

create index invoices_billed_date_idx
  on public.invoices (invoice_date)
  include (subtotal, total, bill_to_company_id, client_id)
  where invoice_status_id not in (
    '20000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000004'
  );

create index invoices_open_receivables_idx
  on public.invoices (due_date)
  include (total, paid_amount)
  where invoice_status_id in (
    '20000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000005'
  );

create index payments_paid_on_idx
  on public.payments (paid_on)
  include (amount, payment_method);

create index cleaning_job_updates_status_created_idx
  on public.cleaning_job_updates (new_status_id, created_at)
  include (cleaning_job_id);

create index invoices_updates_status_created_idx
  on public.invoices_updates (new_status_id, created_at)
  include (invoice_id);

-- ============================================================================
-- 2. Shared input validators
-- ============================================================================

create function public.dashboard_validate_tz(
  p_time_zone text default 'America/Edmonton'
)
returns text
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_tz text := coalesce(nullif(trim(p_time_zone), ''), 'America/Edmonton');
begin
  if not public.is_valid_time_zone(v_tz) then
    raise exception 'invalid time zone: %', v_tz using errcode = '22023';
  end if;
  return v_tz;
end;
$$;

revoke execute on function public.dashboard_validate_tz(text) from public, anon;
grant  execute on function public.dashboard_validate_tz(text) to authenticated;

create function public.dashboard_validate_range(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns text
language plpgsql
stable
security invoker
set search_path = public
as $$
begin
  if p_date_from is null or p_date_to is null then
    raise exception 'Date range start and end are required' using errcode = '22004';
  end if;
  if p_date_from > p_date_to then
    raise exception 'date range starts after it ends' using errcode = '22023';
  end if;
  return public.dashboard_validate_tz(p_time_zone);
end;
$$;

revoke execute on function public.dashboard_validate_range(date, date, text) from public, anon;
grant  execute on function public.dashboard_validate_range(date, date, text) to authenticated;

-- ============================================================================
-- 3. KPIs & Live Worklists
-- ============================================================================

create function public.get_dashboard_kpis(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  prev_from               date,
  prev_to                 date,
  invoiced_revenue        numeric,
  prev_invoiced_revenue   numeric,
  cash_collected          numeric,
  prev_cash_collected     numeric,
  new_clients             bigint,
  prev_new_clients        bigint,
  outstanding_receivables numeric,
  overdue_receivables     numeric,
  unbilled_revenue        numeric,
  unbilled_job_count      bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz             text := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_draft_id       constant uuid := '20000000-0000-0000-0000-000000000001';
  v_sent_id        constant uuid := '20000000-0000-0000-0000-000000000002';
  v_void_id        constant uuid := '20000000-0000-0000-0000-000000000004';
  v_partial_id     constant uuid := '20000000-0000-0000-0000-000000000005';
  v_done_id        constant uuid := '10000000-0000-0000-0000-000000000004';
  v_days           integer := (p_date_to - p_date_from) + 1;
  v_prev_from_date date    := p_date_from - v_days;
  v_prev_to_date   date    := p_date_from - 1;
  v_from           timestamptz := p_date_from::timestamp at time zone v_tz;
  v_to             timestamptz := (p_date_to + 1)::timestamp at time zone v_tz;
  v_prev_from      timestamptz := v_prev_from_date::timestamp at time zone v_tz;
  v_today          date        := (now() at time zone v_tz)::date;
begin
  return query
  with inv as (
    select
      coalesce(sum(i.subtotal) filter (where i.invoice_date between p_date_from and p_date_to), 0)::numeric as cur_rev,
      coalesce(sum(i.subtotal) filter (where i.invoice_date between v_prev_from_date and v_prev_to_date), 0)::numeric as prev_rev
    from public.invoices i
    where i.invoice_status_id not in (v_draft_id, v_void_id)
      and i.invoice_date between v_prev_from_date and p_date_to
  ),
  pay as (
    select
      coalesce(sum(p.amount) filter (where p.paid_on between p_date_from and p_date_to), 0)::numeric as cur_cash,
      coalesce(sum(p.amount) filter (where p.paid_on between v_prev_from_date and v_prev_to_date), 0)::numeric as prev_cash
    from public.payments p
    where p.paid_on between v_prev_from_date and p_date_to
  ),
  cli as (
    select
      count(*) filter (where cl.created_at >= v_from and cl.created_at < v_to)::bigint as cur_cli,
      count(*) filter (where cl.created_at >= v_prev_from and cl.created_at < v_from)::bigint as prev_cli
    from public.clients cl
    where cl.created_at >= v_prev_from
      and cl.created_at < v_to
  ),
  rec as (
    select
      coalesce(sum(i.total - i.paid_amount), 0)::numeric as outstanding,
      coalesce(sum(i.total - i.paid_amount) filter (where i.due_date < v_today), 0)::numeric as overdue
    from public.invoices i
    where i.invoice_status_id in (v_sent_id, v_partial_id)
  ),
  unbilled as (
    select
      coalesce(sum(j.rate), 0)::numeric as total_rate,
      count(*)::bigint as job_count
    from public.cleaning_jobs j
    where j.cleaning_status_id = v_done_id
      and not exists (
        select 1
        from public.invoice_cleaning_jobs icj
        join public.invoices inv2 on inv2.id = icj.invoice_id
        where icj.cleaning_job_id = j.id
          and inv2.invoice_status_id <> v_void_id
      )
  )
  select
    v_prev_from_date,
    v_prev_to_date,
    inv.cur_rev,
    inv.prev_rev,
    pay.cur_cash,
    pay.prev_cash,
    cli.cur_cli,
    cli.prev_cli,
    rec.outstanding,
    rec.overdue,
    unbilled.total_rate,
    unbilled.job_count
  from inv, pay, cli, rec, unbilled;
end;
$$;

revoke execute on function public.get_dashboard_kpis(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_kpis(date, date, text) to authenticated;

create function public.get_dashboard_worklists(
  p_time_zone text    default 'America/Edmonton',
  p_limit     integer default 5
)
returns table (
  understaffed_count              bigint,
  understaffed_items              jsonb,
  past_not_done_count             bigint,
  past_not_done_items             jsonb,
  done_not_invoiced_count         bigint,
  done_not_invoiced_total         numeric,
  done_not_invoiced_items         jsonb,
  cancelled_not_rescheduled_count bigint,
  cancelled_not_rescheduled_items jsonb
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz           text := public.dashboard_validate_tz(p_time_zone);
  v_now          timestamptz := now();
  v_booked_id    constant uuid := '10000000-0000-0000-0000-000000000001';
  v_confirmed_id constant uuid := '10000000-0000-0000-0000-000000000002';
  v_done_id      constant uuid := '10000000-0000-0000-0000-000000000004';
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_void_id      constant uuid := '20000000-0000-0000-0000-000000000004';
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'Limit must be between 1 and 50' using errcode = '22023';
  end if;

  return query
  with understaffed_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      coalesce(ac.assigned_count, 0) as assigned_count,
      j.cleaners_needed,
      count(*) over () as total_count
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    left join lateral (
      select count(*)::integer as assigned_count
      from public.cleaning_job_assignments a
      where a.cleaning_job_id = j.id
    ) ac on true
    where j.cleaning_status_id in (v_booked_id, v_confirmed_id)
      and j.schedule >= v_now
      and coalesce(ac.assigned_count, 0) < j.cleaners_needed
    order by j.schedule asc, j.id asc
    limit p_limit
  ),
  understaffed_agg as (
    select
      coalesce(max(u.total_count), 0)::bigint as cnt,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', u.id,
            'schedule', u.schedule,
            'client_name', u.client_name,
            'assigned_count', u.assigned_count,
            'cleaners_needed', u.cleaners_needed
          )
          order by u.schedule asc, u.id asc
        ),
        '[]'::jsonb
      ) as items
    from understaffed_rows u
  ),
  past_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      cs.name as status_name,
      cs.color_motif as status_color,
      count(*) over () as total_count
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    join public.cleaning_statuses cs on cs.id = j.cleaning_status_id
    where j.cleaning_status_id not in (v_done_id, v_cancelled_id)
      and j.schedule < v_now
    order by j.schedule desc, j.id asc
    limit p_limit
  ),
  past_agg as (
    select
      coalesce(max(p.total_count), 0)::bigint as cnt,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'schedule', p.schedule,
            'client_name', p.client_name,
            'status_name', p.status_name,
            'status_color', p.status_color
          )
          order by p.schedule desc, p.id asc
        ),
        '[]'::jsonb
      ) as items
    from past_rows p
  ),
  uninvoiced_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      j.rate,
      count(*) over () as total_count,
      sum(j.rate) over () as total_amount
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    where j.cleaning_status_id = v_done_id
      and not exists (
        select 1
        from public.invoice_cleaning_jobs icj
        join public.invoices inv on inv.id = icj.invoice_id
        where icj.cleaning_job_id = j.id
          and inv.invoice_status_id <> v_void_id
      )
    order by j.schedule desc, j.id asc
    limit p_limit
  ),
  uninvoiced_agg as (
    select
      coalesce(max(u.total_count), 0)::bigint as cnt,
      coalesce(max(u.total_amount), 0)::numeric as total_rate,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', u.id,
            'schedule', u.schedule,
            'client_name', u.client_name,
            'rate', u.rate
          )
          order by u.schedule desc, u.id asc
        ),
        '[]'::jsonb
      ) as items
    from uninvoiced_rows u
  ),
  cancelled_rows as (
    select
      j.id,
      j.schedule,
      cl.name as client_name,
      j.cancellation_reason,
      j.rate,
      count(*) over () as total_count
    from public.cleaning_jobs j
    join public.clients cl on cl.id = j.client_id
    where j.cleaning_status_id = v_cancelled_id
      and j.rescheduled_to_job_id is null
    order by j.schedule desc, j.id asc
    limit p_limit
  ),
  cancelled_agg as (
    select
      coalesce(max(c.total_count), 0)::bigint as cnt,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', c.id,
            'schedule', c.schedule,
            'client_name', c.client_name,
            'cancellation_reason', c.cancellation_reason,
            'rate', c.rate
          )
          order by c.schedule desc, c.id asc
        ),
        '[]'::jsonb
      ) as items
    from cancelled_rows c
  )
  select
    ua.cnt, ua.items,
    pa.cnt, pa.items,
    ia.cnt, ia.total_rate, ia.items,
    ca.cnt, ca.items
  from understaffed_agg ua, past_agg pa, uninvoiced_agg ia, cancelled_agg ca;
end;
$$;

revoke execute on function public.get_dashboard_worklists(text, integer) from public, anon;
grant  execute on function public.get_dashboard_worklists(text, integer) to authenticated;

-- ============================================================================
-- 4. Operations Chart RPCs (7 separate RPCs)
-- ============================================================================

create function public.get_dashboard_jobs_week_by_status(
  p_time_zone text default 'America/Edmonton'
)
returns table (
  day         date,
  status_id   uuid,
  status_name text,
  color_motif text,
  sort_order  integer,
  job_count   bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz         text        := public.dashboard_validate_tz(p_time_zone);
  v_today      date        := (now() at time zone v_tz)::date;
  v_week_start date        := date_trunc('week', v_today::timestamp)::date;
  v_from       timestamptz := v_week_start::timestamp at time zone v_tz;
  v_to         timestamptz := (v_week_start + 7)::timestamp at time zone v_tz;
begin
  return query
  with days as (
    select g.d::date as day_date
    from generate_series(v_week_start, v_week_start + 6, interval '1 day') as g(d)
  ),
  counts as (
    select
      (j.schedule at time zone v_tz)::date as job_day,
      j.cleaning_status_id,
      count(*)::bigint as cnt
    from public.cleaning_jobs j
    where j.schedule >= v_from
      and j.schedule < v_to
    group by 1, 2
  )
  select
    d.day_date,
    s.id,
    s.name,
    s.color_motif,
    s.sort_order,
    coalesce(c.cnt, 0)::bigint
  from days d
  cross join public.cleaning_statuses s
  left join counts c
    on c.job_day = d.day_date
   and c.cleaning_status_id = s.id
  order by d.day_date asc, s.sort_order asc, s.name asc;
end;
$$;

revoke execute on function public.get_dashboard_jobs_week_by_status(text) from public, anon;
grant  execute on function public.get_dashboard_jobs_week_by_status(text) to authenticated;

create function public.get_dashboard_booked_hours_vs_capacity(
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
      coalesce(sum(j.est_hours * j.cleaners_needed), 0)::numeric as hrs
    from public.cleaning_jobs j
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

revoke execute on function public.get_dashboard_booked_hours_vs_capacity(text) from public, anon;
grant  execute on function public.get_dashboard_booked_hours_vs_capacity(text) to authenticated;

create function public.get_dashboard_cleaner_utilization(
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
      coalesce(sum(j.est_hours), 0)::numeric as hrs
    from public.cleaning_job_assignments a
    join public.cleaning_jobs j on j.id = a.cleaning_job_id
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

revoke execute on function public.get_dashboard_cleaner_utilization(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_cleaner_utilization(date, date, text) to authenticated;

create function public.get_dashboard_status_funnel(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  status_id   uuid,
  status_name text,
  color_motif text,
  sort_order  integer,
  job_count   bigint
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
  with reached as (
    select
      u.new_status_id,
      count(distinct u.cleaning_job_id)::bigint as cnt
    from public.cleaning_job_updates u
    where u.new_status_id <> v_cancelled_id
      and u.created_at >= v_from
      and u.created_at < v_to
    group by u.new_status_id
  )
  select
    s.id,
    s.name,
    s.color_motif,
    s.sort_order,
    coalesce(r.cnt, 0)::bigint
  from public.cleaning_statuses s
  left join reached r on r.new_status_id = s.id
  where s.id <> v_cancelled_id
  order by s.sort_order asc, s.name asc;
end;
$$;

revoke execute on function public.get_dashboard_status_funnel(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_status_funnel(date, date, text) to authenticated;

create function public.get_dashboard_jobs_by_cleaning_type(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  cleaning_type_id uuid,
  type_name        text,
  color_motif      text,
  job_count        bigint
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
  select
    ct.id,
    coalesce(ct.name, 'Unspecified'),
    coalesce(ct.color_motif, 'default'),
    count(*)::bigint as job_count
  from public.cleaning_jobs j
  left join public.cleaning_job_cleaning_types jct on jct.cleaning_job_id = j.id
  left join public.cleaning_types ct on ct.id = jct.cleaning_type_id
  where j.cleaning_status_id <> v_cancelled_id
    and j.schedule >= v_from
    and j.schedule < v_to
  group by ct.id, coalesce(ct.name, 'Unspecified'), coalesce(ct.color_motif, 'default')
  order by job_count desc, coalesce(ct.name, 'Unspecified') asc;
end;
$$;

revoke execute on function public.get_dashboard_jobs_by_cleaning_type(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_jobs_by_cleaning_type(date, date, text) to authenticated;

create function public.get_dashboard_recurring_vs_one_off(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  category    text,
  color_motif text,
  sort_order  integer,
  job_count   bigint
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
  select
    coalesce(rt.name, 'One-off') as category,
    coalesce(rt.color_motif, 'default') as color_motif,
    coalesce(rt.sort_order, 0) as sort_order,
    count(*)::bigint as job_count
  from public.cleaning_jobs j
  left join public.recurring_cleaning_jobs rcj on rcj.cleaning_job_id = j.id
  left join public.recurring_types rt on rt.id = rcj.recurring_type_id
  where j.cleaning_status_id <> v_cancelled_id
    and j.schedule >= v_from
    and j.schedule < v_to
  group by 1, 2, 3
  order by sort_order asc, category asc;
end;
$$;

revoke execute on function public.get_dashboard_recurring_vs_one_off(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_recurring_vs_one_off(date, date, text) to authenticated;

create function public.get_dashboard_cancellations_by_month(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  month_start           date,
  rescheduled_count     bigint,
  not_rescheduled_count bigint,
  cancellation_rate     numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz           text        := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_done_id      constant uuid := '10000000-0000-0000-0000-000000000004';
  v_cancelled_id constant uuid := '10000000-0000-0000-0000-000000000005';
  v_from         timestamptz := p_date_from::timestamp at time zone v_tz;
  v_to           timestamptz := (p_date_to + 1)::timestamp at time zone v_tz;
  v_m_start      date        := date_trunc('month', p_date_from)::date;
  v_m_end        date        := date_trunc('month', p_date_to)::date;
begin
  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  cancels as (
    select
      date_trunc('month', u.created_at at time zone v_tz)::date as m_start,
      count(*) filter (where j.rescheduled_to_job_id is not null)::bigint as resched,
      count(*) filter (where j.rescheduled_to_job_id is null)::bigint as lost
    from public.cleaning_job_updates u
    join public.cleaning_jobs j on j.id = u.cleaning_job_id
    where u.new_status_id = v_cancelled_id
      and u.created_at >= v_from
      and u.created_at < v_to
      and j.cleaning_status_id = v_cancelled_id
    group by 1
  ),
  done_jobs as (
    select
      date_trunc('month', j.schedule at time zone v_tz)::date as m_start,
      count(*)::bigint as done_cnt
    from public.cleaning_jobs j
    where j.cleaning_status_id = v_done_id
      and j.schedule >= v_from
      and j.schedule < v_to
    group by 1
  )
  select
    m.m_start,
    coalesce(c.resched, 0)::bigint,
    coalesce(c.lost, 0)::bigint,
    case
      when (coalesce(c.resched, 0) + coalesce(c.lost, 0) + coalesce(d.done_cnt, 0)) = 0
        then 0::numeric
      else round(
        ((coalesce(c.resched, 0) + coalesce(c.lost, 0)) * 100.0)
        / (coalesce(c.resched, 0) + coalesce(c.lost, 0) + coalesce(d.done_cnt, 0)),
        1
      )
    end as cancellation_rate
  from months m
  left join cancels c on c.m_start = m.m_start
  left join done_jobs d on d.m_start = m.m_start
  order by m.m_start asc;
end;
$$;

revoke execute on function public.get_dashboard_cancellations_by_month(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_cancellations_by_month(date, date, text) to authenticated;

-- ============================================================================
-- 5. Business Owner Chart RPCs (8 + 1 optional separate RPCs)
-- ============================================================================

create function public.get_dashboard_invoiced_vs_collected(
  p_date_from date,
  p_date_to   date
)
returns table (
  month_start      date,
  invoiced_amount  numeric,
  collected_amount numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_draft_id constant uuid := '20000000-0000-0000-0000-000000000001';
  v_void_id  constant uuid := '20000000-0000-0000-0000-000000000004';
  v_m_start  date;
  v_m_end    date;
begin
  perform public.dashboard_validate_range(p_date_from, p_date_to);
  v_m_start := date_trunc('month', p_date_from)::date;
  v_m_end   := date_trunc('month', p_date_to)::date;

  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  inv as (
    select
      date_trunc('month', i.invoice_date)::date as m_start,
      coalesce(sum(i.subtotal), 0)::numeric as total_inv
    from public.invoices i
    where i.invoice_status_id not in (v_draft_id, v_void_id)
      and i.invoice_date between p_date_from and p_date_to
    group by 1
  ),
  pay as (
    select
      date_trunc('month', p.paid_on)::date as m_start,
      coalesce(sum(p.amount), 0)::numeric as total_paid
    from public.payments p
    where p.paid_on between p_date_from and p_date_to
    group by 1
  )
  select
    m.m_start,
    coalesce(inv.total_inv, 0)::numeric,
    coalesce(pay.total_paid, 0)::numeric
  from months m
  left join inv on inv.m_start = m.m_start
  left join pay on pay.m_start = m.m_start
  order by m.m_start asc;
end;
$$;

revoke execute on function public.get_dashboard_invoiced_vs_collected(date, date) from public, anon;
grant  execute on function public.get_dashboard_invoiced_vs_collected(date, date) to authenticated;

create function public.get_dashboard_receivables_aging(
  p_time_zone text default 'America/Edmonton'
)
returns table (
  bucket        text,
  sort_order    integer,
  amount        numeric,
  invoice_count bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz         text        := public.dashboard_validate_tz(p_time_zone);
  v_sent_id    constant uuid := '20000000-0000-0000-0000-000000000002';
  v_partial_id constant uuid := '20000000-0000-0000-0000-000000000005';
  v_today      date        := (now() at time zone v_tz)::date;
begin
  return query
  with buckets(bucket_name, bucket_order) as (
    values
      ('Not due', 1),
      ('0–30 days', 2),
      ('31–60 days', 3),
      ('61–90 days', 4),
      ('90+ days', 5)
  ),
  open_inv as (
    select
      case
        when i.due_date is null or i.due_date >= v_today then 'Not due'
        when v_today - i.due_date <= 30 then '0–30 days'
        when v_today - i.due_date <= 60 then '31–60 days'
        when v_today - i.due_date <= 90 then '61–90 days'
        else '90+ days'
      end as bucket_name,
      (i.total - i.paid_amount)::numeric as balance
    from public.invoices i
    where i.invoice_status_id in (v_sent_id, v_partial_id)
      and (i.total - i.paid_amount) > 0
  )
  select
    b.bucket_name,
    b.bucket_order,
    coalesce(sum(o.balance), 0)::numeric,
    count(o.balance)::bigint
  from buckets b
  left join open_inv o on o.bucket_name = b.bucket_name
  group by b.bucket_name, b.bucket_order
  order by b.bucket_order asc;
end;
$$;

revoke execute on function public.get_dashboard_receivables_aging(text) from public, anon;
grant  execute on function public.get_dashboard_receivables_aging(text) to authenticated;

create function public.get_dashboard_revenue_by_company(
  p_date_from date,
  p_date_to   date
)
returns table (
  company_id   uuid,
  company_name text,
  color_motif  text,
  revenue      numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_draft_id constant uuid := '20000000-0000-0000-0000-000000000001';
  v_void_id  constant uuid := '20000000-0000-0000-0000-000000000004';
begin
  perform public.dashboard_validate_range(p_date_from, p_date_to);

  return query
  select
    i.bill_to_company_id,
    coalesce(c.name, 'Direct clients'),
    coalesce(c.color_motif, 'default'),
    coalesce(sum(i.subtotal), 0)::numeric as revenue
  from public.invoices i
  left join public.companies c on c.id = i.bill_to_company_id
  where i.invoice_status_id not in (v_draft_id, v_void_id)
    and i.invoice_date between p_date_from and p_date_to
  group by i.bill_to_company_id, coalesce(c.name, 'Direct clients'), coalesce(c.color_motif, 'default')
  order by revenue desc, coalesce(c.name, 'Direct clients') asc;
end;
$$;

revoke execute on function public.get_dashboard_revenue_by_company(date, date) from public, anon;
grant  execute on function public.get_dashboard_revenue_by_company(date, date) to authenticated;

create function public.get_dashboard_revenue_by_cleaning_type(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  cleaning_type_id uuid,
  type_name        text,
  color_motif      text,
  revenue          numeric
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
  with job_types as (
    select
      j.id,
      j.rate,
      ct.id as ct_id,
      coalesce(ct.name, 'Unspecified') as ct_name,
      coalesce(ct.color_motif, 'default') as ct_color,
      count(*) over (partition by j.id) as type_count
    from public.cleaning_jobs j
    left join public.cleaning_job_cleaning_types jct on jct.cleaning_job_id = j.id
    left join public.cleaning_types ct on ct.id = jct.cleaning_type_id
    where j.cleaning_status_id <> v_cancelled_id
      and j.schedule >= v_from
      and j.schedule < v_to
  )
  select
    jt.ct_id,
    jt.ct_name,
    jt.ct_color,
    round(sum(jt.rate / jt.type_count), 2)::numeric as revenue
  from job_types jt
  group by jt.ct_id, jt.ct_name, jt.ct_color
  order by revenue desc, jt.ct_name asc;
end;
$$;

revoke execute on function public.get_dashboard_revenue_by_cleaning_type(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_revenue_by_cleaning_type(date, date, text) to authenticated;

create function public.get_dashboard_new_clients_by_month(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  month_start  date,
  company_id   uuid,
  company_name text,
  color_motif  text,
  client_count bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz      text        := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_from    timestamptz := p_date_from::timestamp at time zone v_tz;
  v_to      timestamptz := (p_date_to + 1)::timestamp at time zone v_tz;
  v_m_start date        := date_trunc('month', p_date_from)::date;
  v_m_end   date        := date_trunc('month', p_date_to)::date;
begin
  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  counts as (
    select
      date_trunc('month', cl.created_at at time zone v_tz)::date as m_start,
      cl.company_id,
      count(*)::bigint as cnt
    from public.clients cl
    where cl.created_at >= v_from
      and cl.created_at < v_to
    group by 1, 2
  )
  select
    m.m_start,
    c.id,
    c.name,
    c.color_motif,
    coalesce(cnt.cnt, 0)::bigint
  from months m
  cross join public.companies c
  left join counts cnt
    on cnt.m_start = m.m_start
   and cnt.company_id = c.id
  order by m.m_start asc, c.name asc;
end;
$$;

revoke execute on function public.get_dashboard_new_clients_by_month(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_new_clients_by_month(date, date, text) to authenticated;

create function public.get_dashboard_new_vs_returning_revenue(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  month_start date,
  segment     text,
  revenue     numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz       text        := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_draft_id constant uuid := '20000000-0000-0000-0000-000000000001';
  v_void_id  constant uuid := '20000000-0000-0000-0000-000000000004';
  v_m_start  date        := date_trunc('month', p_date_from)::date;
  v_m_end    date        := date_trunc('month', p_date_to)::date;
begin
  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  segments(seg) as (
    values ('Returning'), ('New')
  ),
  inv as (
    select
      date_trunc('month', i.invoice_date)::date as m_start,
      case
        when cl.id is not null
         and date_trunc('month', cl.created_at at time zone v_tz)::date
             = date_trunc('month', i.invoice_date)::date
          then 'New'
        else 'Returning'
      end as seg,
      sum(i.subtotal)::numeric as rev
    from public.invoices i
    left join public.clients cl on cl.id = i.client_id
    where i.invoice_status_id not in (v_draft_id, v_void_id)
      and i.invoice_date between p_date_from and p_date_to
    group by 1, 2
  )
  select
    m.m_start,
    s.seg,
    coalesce(inv.rev, 0)::numeric
  from months m
  cross join segments s
  left join inv
    on inv.m_start = m.m_start
   and inv.seg = s.seg
  order by m.m_start asc, s.seg desc;
end;
$$;

revoke execute on function public.get_dashboard_new_vs_returning_revenue(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_new_vs_returning_revenue(date, date, text) to authenticated;

create function public.get_dashboard_days_to_pay_and_invoice(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  month_start         date,
  avg_days_to_pay     numeric,
  avg_days_to_invoice numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz      text        := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_sent_id constant uuid := '20000000-0000-0000-0000-000000000002';
  v_paid_id constant uuid := '20000000-0000-0000-0000-000000000003';
  v_done_id constant uuid := '10000000-0000-0000-0000-000000000004';
  v_from    timestamptz := p_date_from::timestamp at time zone v_tz;
  v_to      timestamptz := (p_date_to + 1)::timestamp at time zone v_tz;
  v_m_start date        := date_trunc('month', p_date_from)::date;
  v_m_end   date        := date_trunc('month', p_date_to)::date;
begin
  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  first_sent as (
    select
      iu.invoice_id,
      min(iu.created_at) as sent_at
    from public.invoices_updates iu
    where iu.new_status_id = v_sent_id
    group by iu.invoice_id
  ),
  paid_events as (
    select
      iu.invoice_id,
      max(iu.created_at) as paid_at
    from public.invoices_updates iu
    where iu.new_status_id = v_paid_id
      and iu.created_at >= v_from
      and iu.created_at < v_to
    group by iu.invoice_id
  ),
  pay_lag as (
    select
      date_trunc('month', pe.paid_at at time zone v_tz)::date as m_start,
      round(avg(extract(epoch from (pe.paid_at - fs.sent_at)) / 86400.0)::numeric, 1) as avg_days
    from paid_events pe
    join first_sent fs on fs.invoice_id = pe.invoice_id
    where pe.paid_at >= fs.sent_at
    group by 1
  ),
  done_per_job as (
    select
      cju.cleaning_job_id,
      min(cju.created_at) as done_at
    from public.cleaning_job_updates cju
    where cju.new_status_id = v_done_id
    group by cju.cleaning_job_id
  ),
  invoice_done as (
    select
      icj.invoice_id,
      max(dj.done_at) as done_at
    from public.invoice_cleaning_jobs icj
    join done_per_job dj on dj.cleaning_job_id = icj.cleaning_job_id
    group by icj.invoice_id
  ),
  invoice_lag as (
    select
      date_trunc('month', fs.sent_at at time zone v_tz)::date as m_start,
      round(avg(extract(epoch from (fs.sent_at - idn.done_at)) / 86400.0)::numeric, 1) as avg_days
    from first_sent fs
    join invoice_done idn on idn.invoice_id = fs.invoice_id
    where fs.sent_at >= v_from
      and fs.sent_at < v_to
      and fs.sent_at >= idn.done_at
    group by 1
  )
  select
    m.m_start,
    pl.avg_days,
    il.avg_days
  from months m
  left join pay_lag pl on pl.m_start = m.m_start
  left join invoice_lag il on il.m_start = m.m_start
  order by m.m_start asc;
end;
$$;

revoke execute on function public.get_dashboard_days_to_pay_and_invoice(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_days_to_pay_and_invoice(date, date, text) to authenticated;

create function public.get_dashboard_payment_method_mix(
  p_date_from date,
  p_date_to   date
)
returns table (
  payment_method text,
  amount         numeric,
  payment_count  bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
begin
  perform public.dashboard_validate_range(p_date_from, p_date_to);

  return query
  select
    coalesce(nullif(trim(p.payment_method), ''), 'Unspecified') as payment_method,
    coalesce(sum(p.amount), 0)::numeric as amount,
    count(*)::bigint as payment_count
  from public.payments p
  where p.paid_on between p_date_from and p_date_to
  group by 1
  order by amount desc, payment_method asc;
end;
$$;

revoke execute on function public.get_dashboard_payment_method_mix(date, date) from public, anon;
grant  execute on function public.get_dashboard_payment_method_mix(date, date) to authenticated;

create function public.get_dashboard_lost_vs_saved_revenue(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  month_start   date,
  saved_revenue numeric,
  lost_revenue  numeric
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
  v_m_start      date        := date_trunc('month', p_date_from)::date;
  v_m_end        date        := date_trunc('month', p_date_to)::date;
begin
  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  cancels as (
    select
      date_trunc('month', u.created_at at time zone v_tz)::date as m_start,
      coalesce(sum(j.rate) filter (where j.rescheduled_to_job_id is not null), 0)::numeric as saved,
      coalesce(sum(j.rate) filter (where j.rescheduled_to_job_id is null), 0)::numeric as lost
    from public.cleaning_job_updates u
    join public.cleaning_jobs j on j.id = u.cleaning_job_id
    where u.new_status_id = v_cancelled_id
      and u.created_at >= v_from
      and u.created_at < v_to
      and j.cleaning_status_id = v_cancelled_id
    group by 1
  )
  select
    m.m_start,
    coalesce(c.saved, 0)::numeric,
    coalesce(c.lost, 0)::numeric
  from months m
  left join cancels c on c.m_start = m.m_start
  order by m.m_start asc;
end;
$$;

revoke execute on function public.get_dashboard_lost_vs_saved_revenue(date, date, text) from public, anon;
grant  execute on function public.get_dashboard_lost_vs_saved_revenue(date, date, text) to authenticated;
```

- **Gate:** `ls -l supabase/migrations/0104_dashboard_rpcs.sql`
  - **Expect:** File exists and is non-empty.

### Step 2: Reset local database and regenerate TypeScript types

1. Run `pnpm db:reset`.
2. **Gate:** `pnpm db:reset && grep -c "get_dashboard_" src/types/database.types.ts`
   - **Expect:** `pnpm db:reset` exits `0` with no SQL errors, and `grep -c "get_dashboard_"` prints `18`.

### Step 3: Add pgTAP suite `supabase/tests/database/dashboard_rpcs.test.sql`

Create `supabase/tests/database/dashboard_rpcs.test.sql` with the exact content below:

```sql
-- pgTAP: dashboard indexes and all 18 dashboard RPCs (T3C-B131).
-- Verifies anon denial, authenticated access (User + Admin), validation errors, and exact math.
begin;
create extension if not exists pgtap with schema extensions;
select plan(46);

-- Test identities: Alice (User), Carol (Admin)
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'dash-alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-0000000000cc', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'dash-carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002'
  where id = 'aaaaaaaa-0000-0000-0000-0000000000aa';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'cccccccc-0000-0000-0000-0000000000cc';

-- 1-18: anon is denied execute on every dashboard RPC
set local role anon;
select throws_ok($$select * from public.get_dashboard_kpis('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_kpis');
select throws_ok($$select * from public.get_dashboard_worklists()$$, '42501', null, 'anon denied get_dashboard_worklists');
select throws_ok($$select * from public.get_dashboard_jobs_week_by_status()$$, '42501', null, 'anon denied get_dashboard_jobs_week_by_status');
select throws_ok($$select * from public.get_dashboard_booked_hours_vs_capacity()$$, '42501', null, 'anon denied get_dashboard_booked_hours_vs_capacity');
select throws_ok($$select * from public.get_dashboard_cleaner_utilization('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_cleaner_utilization');
select throws_ok($$select * from public.get_dashboard_status_funnel('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_status_funnel');
select throws_ok($$select * from public.get_dashboard_jobs_by_cleaning_type('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_jobs_by_cleaning_type');
select throws_ok($$select * from public.get_dashboard_recurring_vs_one_off('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_recurring_vs_one_off');
select throws_ok($$select * from public.get_dashboard_cancellations_by_month('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_cancellations_by_month');
select throws_ok($$select * from public.get_dashboard_invoiced_vs_collected('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_invoiced_vs_collected');
select throws_ok($$select * from public.get_dashboard_receivables_aging()$$, '42501', null, 'anon denied get_dashboard_receivables_aging');
select throws_ok($$select * from public.get_dashboard_revenue_by_company('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_revenue_by_company');
select throws_ok($$select * from public.get_dashboard_revenue_by_cleaning_type('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_revenue_by_cleaning_type');
select throws_ok($$select * from public.get_dashboard_new_clients_by_month('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_new_clients_by_month');
select throws_ok($$select * from public.get_dashboard_new_vs_returning_revenue('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_new_vs_returning_revenue');
select throws_ok($$select * from public.get_dashboard_days_to_pay_and_invoice('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_days_to_pay_and_invoice');
select throws_ok($$select * from public.get_dashboard_payment_method_mix('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_payment_method_mix');
select throws_ok($$select * from public.get_dashboard_lost_vs_saved_revenue('2026-12-01', '2026-12-31')$$, '42501', null, 'anon denied get_dashboard_lost_vs_saved_revenue');
reset role;

-- 19-21: validation errors (null dates, inverted range, bad time zone)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-0000000000aa', true);

select throws_ok($$select * from public.get_dashboard_kpis(null, '2026-12-31')$$, '22004', null, 'null start date raises 22004');
select throws_ok($$select * from public.get_dashboard_kpis('2026-12-31', '2026-12-01')$$, '22023', null, 'inverted range raises 22023');
select throws_ok($$select * from public.get_dashboard_worklists('Mars/Olympus', 5)$$, '22023', null, 'invalid tz raises 22023');

-- 22-23: User role can call KPIs and aging without error
select lives_ok($$select * from public.get_dashboard_kpis('2026-12-01', '2026-12-31', 'America/Edmonton')$$, 'User can read dashboard KPIs');
select is((select count(*)::bigint from public.get_dashboard_receivables_aging('America/Edmonton')), 5::bigint, 'aging always returns 5 buckets');
reset role;

-- Controlled fixture inside an isolated future window (2032-05) so existing seeds cannot skew math.
do $$
declare
  v_comp_a      constant uuid := 'b0000000-0000-0000-0000-000000000001';
  v_prop_type   uuid;
  v_type_1      uuid;
  v_type_2      uuid;
  v_tpl         uuid;
  v_booked      constant uuid := '10000000-0000-0000-0000-000000000001';
  v_done        constant uuid := '10000000-0000-0000-0000-000000000004';
  v_cancelled   constant uuid := '10000000-0000-0000-0000-000000000005';
  v_draft       constant uuid := '20000000-0000-0000-0000-000000000001';
  v_sent        constant uuid := '20000000-0000-0000-0000-000000000002';
  v_paid        constant uuid := '20000000-0000-0000-0000-000000000003';
  v_void        constant uuid := '20000000-0000-0000-0000-000000000004';
  v_cl_new      constant uuid := 'd9000000-0000-0000-0000-000000000001';
  v_cl_ret      constant uuid := 'd9000000-0000-0000-0000-000000000002';
  v_prop_new    constant uuid := 'e9000000-0000-0000-0000-000000000001';
  v_prop_ret    constant uuid := 'e9000000-0000-0000-0000-000000000002';
  v_cleaner     constant uuid := 'c9000000-0000-0000-0000-000000000001';
  v_job_done    constant uuid := 'e9100000-0000-0000-0000-000000000001';
  v_job_multi   constant uuid := 'e9100000-0000-0000-0000-000000000002';
  v_job_canc    constant uuid := 'e9100000-0000-0000-0000-000000000003';
  v_job_resch   constant uuid := 'e9100000-0000-0000-0000-000000000004';
  v_inv_sent    constant uuid := 'f9000000-0000-0000-0000-000000000001';
  v_inv_part    constant uuid := 'f9000000-0000-0000-0000-000000000002';
  v_inv_draft   constant uuid := 'f9000000-0000-0000-0000-000000000003';
  v_inv_void    constant uuid := 'f9000000-0000-0000-0000-000000000004';
begin
  select id into v_prop_type from public.property_types order by id limit 1;
  select id into v_type_1 from public.cleaning_types order by name limit 1;
  select id into v_type_2 from public.cleaning_types order by name offset 1 limit 1;
  select id into v_tpl from public.invoice_templates order by id limit 1;

  insert into public.clients (id, company_id, name, created_at) values
    (v_cl_new, v_comp_a, 'Fixture New May2032', '2032-05-05T18:00:00Z'),
    (v_cl_ret, v_comp_a, 'Fixture Ret Jan2032', '2032-01-10T18:00:00Z');

  insert into public.properties (id, client_id, property_type_id, address_line_1, city, province_state, postal_code, country_code) values
    (v_prop_new, v_cl_new, v_prop_type, '10 May St', 'Edmonton', 'AB', 'T5J0A1', 'CA'),
    (v_prop_ret, v_cl_ret, v_prop_type, '20 Jan St', 'Edmonton', 'AB', 'T5J0A1', 'CA');

  insert into public.cleaners (id, first_name, last_name) values (v_cleaner, 'Zed', 'DashTest');
  -- 10 hrs/wk over May 1..31 (31 days -> 31 * 10 / 7 = 44.29 capacity hrs); assign 50 hrs (> 100%)
  insert into public.cleaners_hours (cleaner_id, hours, effective_period) values
    (v_cleaner, 10, daterange('2032-05-01', '2032-05-31', '[]'));

  insert into public.cleaning_jobs (id, client_id, property_id, cleaning_status_id, schedule, est_hours, cleaners_needed, rate) values
    (v_job_done,  v_cl_new, v_prop_new, v_booked, '2032-05-10T16:00:00Z', 30, 1, 200.00),
    (v_job_multi, v_cl_ret, v_prop_ret, v_booked, '2032-05-12T16:00:00Z', 20, 1, 300.00),
    (v_job_resch, v_cl_ret, v_prop_ret, v_booked, '2032-05-20T16:00:00Z', 5,  1, 150.00),
    (v_job_canc,  v_cl_ret, v_prop_ret, v_booked, '2032-05-15T16:00:00Z', 8,  1, 150.00);

  insert into public.cleaning_job_assignments (cleaner_id, cleaning_job_id) values
    (v_cleaner, v_job_done),
    (v_cleaner, v_job_multi),
    (v_cleaner, v_job_canc); -- cancelled job must be excluded from cleaner utilization

  insert into public.cleaning_job_cleaning_types (cleaning_job_id, cleaning_type_id) values
    (v_job_done, v_type_1),
    (v_job_multi, v_type_1),
    (v_job_multi, v_type_2), -- splits $300 evenly -> $150 each
    (v_job_canc, v_type_1);  -- cancelled excluded

  update public.cleaning_jobs set cleaning_status_id = v_done where id = v_job_done;
  update public.cleaning_jobs set cleaning_status_id = v_done where id = v_job_multi;
  update public.cleaning_job_updates
     set created_at = '2032-05-10T20:00:00Z'
   where cleaning_job_id = v_job_done and new_status_id = v_done;

  update public.cleaning_jobs
     set cleaning_status_id = v_cancelled,
         cancellation_reason = 'Weather',
         rescheduled_to_job_id = v_job_resch
   where id = v_job_canc;
  update public.cleaning_job_updates
     set created_at = '2032-05-14T18:00:00Z'
   where cleaning_job_id = v_job_canc and new_status_id = v_cancelled;

  insert into public.invoices (id, issued_by_company_id, client_id, invoice_template_id, invoice_number, invoice_date, due_date, gst_percent, subtotal, gst_amount, total) values
    (v_inv_sent,  v_comp_a, v_cl_new, v_tpl, 'DASH-2032-01', '2032-05-12', '2032-05-26', 10, 200.00, 20.00, 220.00),
    (v_inv_part,  v_comp_a, v_cl_ret, v_tpl, 'DASH-2032-02', '2032-05-15', '2032-05-29', 10, 300.00, 30.00, 330.00),
    (v_inv_draft, v_comp_a, v_cl_ret, v_tpl, 'DASH-2032-03', '2032-05-16', '2032-05-30', 10, 999.00, 99.90, 1098.90),
    (v_inv_void,  v_comp_a, v_cl_ret, v_tpl, 'DASH-2032-04', '2032-05-17', '2032-05-31', 10, 888.00, 88.80, 976.80);

  insert into public.invoice_cleaning_jobs (invoice_id, cleaning_job_id) values
    (v_inv_sent, v_job_done);

  update public.invoices set invoice_status_id = v_sent where id = v_inv_sent;
  update public.invoices_updates
     set created_at = '2032-05-12T20:00:00Z'
   where invoice_id = v_inv_sent and new_status_id = v_sent;

  update public.invoices set invoice_status_id = v_sent where id = v_inv_part;
  update public.invoices set invoice_status_id = v_sent where id = v_inv_void;
  update public.invoices set invoice_status_id = v_void where id = v_inv_void;

  insert into public.payments (invoice_id, amount, paid_on, payment_method) values
    (v_inv_part, 100.00, '2032-05-18', 'E-transfer');
  update public.invoices set invoice_status_id = v_paid where id = v_inv_sent;
  update public.invoices_updates
     set created_at = '2032-05-16T20:00:00Z'
   where invoice_id = v_inv_sent and new_status_id = v_paid;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-0000000000cc', true);

-- 24-27: KPIs (invoiced excludes Draft/Void, cash counts payments, new_clients counts May 2032)
select is(
  (select invoiced_revenue from public.get_dashboard_kpis('2032-05-01', '2032-05-31', 'America/Edmonton')),
  500.00,
  'invoiced_revenue sums subtotal (200 + 300) and excludes Draft and Void'
);
select is(
  (select prev_from from public.get_dashboard_kpis('2032-05-01', '2032-05-31', 'America/Edmonton')),
  '2032-03-31'::date,
  'prev_from shifts back by exact 31-day window length'
);
select is(
  (select cash_collected from public.get_dashboard_kpis('2032-05-01', '2032-05-31', 'America/Edmonton')),
  100.00,
  'cash_collected sums payments in period'
);
select is(
  (select new_clients from public.get_dashboard_kpis('2032-05-01', '2032-05-31', 'America/Edmonton')),
  1::bigint,
  'new_clients counts clients created in May 2032'
);

-- 28-30: Cleaner utilization uncapped > 100%, excludes Cancelled job
select is(
  (select booked_hours from public.get_dashboard_cleaner_utilization('2032-05-01', '2032-05-31', 'America/Edmonton')
    where cleaner_id = 'c9000000-0000-0000-0000-000000000001'),
  50::numeric,
  'cleaner utilization excludes cancelled job (30 + 20 = 50 hrs)'
);
select cmp_ok(
  (select utilization_percent from public.get_dashboard_cleaner_utilization('2032-05-01', '2032-05-31', 'America/Edmonton')
    where cleaner_id = 'c9000000-0000-0000-0000-000000000001'),
  '>',
  100::numeric,
  'cleaner utilization is uncapped above 100%'
);
select is(
  (select sum(revenue) from public.get_dashboard_revenue_by_cleaning_type('2032-05-01', '2032-05-31', 'America/Edmonton')),
  650.00,
  'revenue by cleaning type sums active job rates (200 + 300 + 150) excluding cancelled'
);

-- 31-35: Multi-type split, recurring vs one-off, cancellations, lost vs saved, invoiced vs collected
select is(
  (select count(*) from public.get_dashboard_jobs_by_cleaning_type('2032-05-01', '2032-05-31', 'America/Edmonton')),
  2::bigint,
  'jobs by cleaning type buckets active jobs across the two types'
);
select is(
  (select job_count from public.get_dashboard_recurring_vs_one_off('2032-05-01', '2032-05-31', 'America/Edmonton')
    where category = 'One-off'),
  3::bigint,
  'recurring vs one-off excludes cancelled job and counts 3 one-off jobs'
);
select is(
  (select rescheduled_count from public.get_dashboard_cancellations_by_month('2032-05-01', '2032-05-31', 'America/Edmonton')),
  1::bigint,
  'cancellations_by_month counts 1 rescheduled cancellation in May 2032'
);
select is(
  (select saved_revenue from public.get_dashboard_lost_vs_saved_revenue('2032-05-01', '2032-05-31', 'America/Edmonton')),
  150.00,
  'lost_vs_saved_revenue counts rescheduled job rate as saved'
);
select is(
  (select invoiced_amount || ',' || collected_amount from public.get_dashboard_invoiced_vs_collected('2032-05-01', '2032-05-31')),
  '500.00,100.00',
  'invoiced_vs_collected returns 500 invoiced and 100 collected for May 2032'
);

-- 36-41: Company, new clients, new vs returning, days to pay/invoice, payment method mix
select is(
  (select revenue from public.get_dashboard_revenue_by_company('2032-05-01', '2032-05-31') where company_name = 'Direct clients'),
  500.00,
  'revenue_by_company groups client invoices under Direct clients'
);
select is(
  (select sum(client_count)::bigint from public.get_dashboard_new_clients_by_month('2032-05-01', '2032-05-31', 'America/Edmonton')),
  1::bigint,
  'new_clients_by_month counts 1 new client across companies'
);
select is(
  (select revenue from public.get_dashboard_new_vs_returning_revenue('2032-05-01', '2032-05-31', 'America/Edmonton') where segment = 'New'),
  200.00,
  'new_vs_returning attributes May client invoice ($200) to New'
);
select is(
  (select revenue from public.get_dashboard_new_vs_returning_revenue('2032-05-01', '2032-05-31', 'America/Edmonton') where segment = 'Returning'),
  300.00,
  'new_vs_returning attributes Jan client invoice ($300) to Returning'
);
select is(
  (select avg_days_to_pay || ',' || avg_days_to_invoice from public.get_dashboard_days_to_pay_and_invoice('2032-05-01', '2032-05-31', 'America/Edmonton')),
  '4.0,2.0',
  'days_to_pay_and_invoice computes exact 4.0 days to pay and 2.0 days to invoice'
);
select is(
  (select amount from public.get_dashboard_payment_method_mix('2032-05-01', '2032-05-31') where payment_method = 'E-transfer'),
  100.00,
  'payment_method_mix groups May 2032 payment under E-transfer'
);

-- 42-46: Smoke checks on week-by-status, 14-day hours vs capacity, funnel, worklists, and indexes
select is((select count(*)::bigint from public.get_dashboard_jobs_week_by_status('America/Edmonton')), 35::bigint, '7 days x 5 statuses = 35 rows');
select is((select count(*)::bigint from public.get_dashboard_booked_hours_vs_capacity('America/Edmonton')), 14::bigint, 'next 14 days returns 14 rows');
select cmp_ok((select count(*)::bigint from public.get_dashboard_status_funnel('2032-05-01', '2032-05-31', 'America/Edmonton')), '=', 4::bigint, 'status funnel returns 4 non-cancelled statuses');
select lives_ok($$select * from public.get_dashboard_worklists('America/Edmonton', 5)$$, 'worklists executes cleanly');
select is(
  (select count(*)::bigint from pg_indexes where schemaname = 'public' and indexname in (
    'cleaning_jobs_active_schedule_idx', 'cleaning_jobs_cancelled_unrescheduled_idx',
    'cleaning_jobs_cancelled_schedule_idx', 'invoices_billed_date_idx',
    'invoices_open_receivables_idx', 'payments_paid_on_idx',
    'cleaning_job_updates_status_created_idx', 'invoices_updates_status_created_idx'
  )),
  8::bigint,
  'all 8 dashboard performance indexes exist'
);

select * from finish();
rollback;
```

- **Gate:** `pnpm test:db`
  - **Expect:** `dashboard_rpcs.test.sql` passes all 46 assertions and all existing pgTAP tests pass.

---

## Phase 2: Frontend — `@ant-design/charts`, Utils, API & Hooks (`T3C-F131`)

### Step 4: Install `@ant-design/charts`

1. Install `@ant-design/charts` and verify TypeScript & Vite build still succeed before writing dashboard code.
2. **Gate:** `pnpm add @ant-design/charts && pnpm typecheck && pnpm build`
   - **Expect:** `@ant-design/charts` is added to `package.json` and `pnpm-lock.yaml`, `pnpm typecheck` passes, and `pnpm build` exits `0`.

### Step 5: Create dashboard utility modules and tests (`src/features/dashboard/utils/`)

Create each file below in full.

#### `src/features/dashboard/utils/dashboardPeriod.ts`

```ts
import { isValidIsoDate, todayInTimeZone } from '@/shared/date-range/dateRange'

export type DashboardPeriodKey =
  'this_week' | 'this_month' | 'last_3_months' | 'last_6_months' | 'this_year' | 'custom'

export const DEFAULT_PERIOD: DashboardPeriodKey = 'this_month'

export const DASHBOARD_PERIOD_LABELS: Record<DashboardPeriodKey, string> = {
  this_week: 'This week',
  this_month: 'This month',
  last_3_months: 'Last 3 months',
  last_6_months: 'Last 6 months',
  this_year: 'This year',
  custom: 'Custom range',
}

export const DASHBOARD_PERIOD_KEYS = Object.keys(
  DASHBOARD_PERIOD_LABELS,
) as readonly DashboardPeriodKey[]

export interface DashboardQuery {
  period: DashboardPeriodKey
  dateFrom: string | null
  dateTo: string | null
}

export const DEFAULT_DASHBOARD_QUERY: DashboardQuery = {
  period: DEFAULT_PERIOD,
  dateFrom: null,
  dateTo: null,
}

export interface ResolvedDateWindow {
  dateFrom: string
  dateTo: string
  prevFrom: string
  prevTo: string
}

function parseIsoParts(isoDate: string): [number, number, number] {
  const [y = 2026, m = 1, d = 1] = isoDate.split('-').map(Number)
  return [y, m, d]
}

function toIsoUtc(year: number, month1: number, day: number): string {
  return new Date(Date.UTC(year, month1 - 1, day)).toISOString().slice(0, 10)
}

function addDaysIso(isoDate: string, offsetDays: number): string {
  const [y, m, d] = parseIsoParts(isoDate)
  return toIsoUtc(y, m, d + offsetDays)
}

function monthBounds(year: number, month1: number): { start: string; end: string } {
  const start = toIsoUtc(year, month1, 1)
  const end = toIsoUtc(year, month1 + 1, 0)
  return { start, end }
}

function daysInclusive(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = parseIsoParts(fromIso)
  const [ty, tm, td] = parseIsoParts(toIso)
  const ms = Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)
  return Math.floor(ms / 86_400_000) + 1
}

/** Resolves a DashboardQuery into concrete inclusive [dateFrom, dateTo] and comparison bounds. */
export function resolveDashboardWindow(
  query: DashboardQuery,
  timeZone: string,
  now: Date = new Date(),
): ResolvedDateWindow {
  const today = todayInTimeZone(timeZone, now)
  const [year, month, day] = parseIsoParts(today)
  let dateFrom: string
  let dateTo: string

  switch (query.period) {
    case 'this_week': {
      const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
      const offsetToMonday = dow === 0 ? -6 : 1 - dow
      dateFrom = addDaysIso(today, offsetToMonday)
      dateTo = addDaysIso(dateFrom, 6)
      break
    }
    case 'this_month': {
      const bounds = monthBounds(year, month)
      dateFrom = bounds.start
      dateTo = bounds.end
      break
    }
    case 'last_3_months': {
      const startBounds = monthBounds(year, month - 2)
      const endBounds = monthBounds(year, month)
      dateFrom = startBounds.start
      dateTo = endBounds.end
      break
    }
    case 'last_6_months': {
      const startBounds = monthBounds(year, month - 5)
      const endBounds = monthBounds(year, month)
      dateFrom = startBounds.start
      dateTo = endBounds.end
      break
    }
    case 'this_year': {
      dateFrom = `${String(year)}-01-01`
      dateTo = `${String(year)}-12-31`
      break
    }
    case 'custom': {
      const fallback = monthBounds(year, month)
      const validFrom = query.dateFrom && isValidIsoDate(query.dateFrom) ? query.dateFrom : null
      const validTo = query.dateTo && isValidIsoDate(query.dateTo) ? query.dateTo : null
      const rawFrom = validFrom ?? validTo ?? fallback.start
      const rawTo = validTo ?? validFrom ?? fallback.end
      if (rawFrom <= rawTo) {
        dateFrom = rawFrom
        dateTo = rawTo
      } else {
        dateFrom = rawTo
        dateTo = rawFrom
      }
      break
    }
  }

  const count = daysInclusive(dateFrom, dateTo)
  const prevTo = addDaysIso(dateFrom, -1)
  const prevFrom = addDaysIso(dateFrom, -count)
  return { dateFrom, dateTo, prevFrom, prevTo }
}

function shortDate(isoDate: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** Human-readable comparison caption such as "Comparing Dec 1 – Dec 31, 2026 vs Oct 31 – Nov 30, 2026". */
export function formatComparisonCaption(window: ResolvedDateWindow): string {
  return `Comparing ${shortDate(window.dateFrom)} – ${shortDate(window.dateTo)} vs ${shortDate(window.prevFrom)} – ${shortDate(window.prevTo)}`
}
```

#### `src/features/dashboard/utils/dashboardPeriod.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import {
  formatComparisonCaption,
  resolveDashboardWindow,
} from '@/features/dashboard/utils/dashboardPeriod'

const NOW = new Date('2026-12-29T18:00:00Z') // Tue Dec 29, 2026 in America/Edmonton

describe('resolveDashboardWindow', () => {
  it('computes this_week Monday-Sunday and matching 7-day comparison', () => {
    expect(
      resolveDashboardWindow(
        { period: 'this_week', dateFrom: null, dateTo: null },
        'America/Edmonton',
        NOW,
      ),
    ).toEqual({
      dateFrom: '2026-12-28',
      dateTo: '2027-01-03',
      prevFrom: '2026-12-21',
      prevTo: '2026-12-27',
    })
  })

  it('computes this_month, last_3_months, last_6_months and this_year', () => {
    expect(
      resolveDashboardWindow(
        { period: 'this_month', dateFrom: null, dateTo: null },
        'America/Edmonton',
        NOW,
      ),
    ).toEqual({
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      prevFrom: '2026-10-31',
      prevTo: '2026-11-30',
    })
    expect(
      resolveDashboardWindow(
        { period: 'last_3_months', dateFrom: null, dateTo: null },
        'America/Edmonton',
        NOW,
      ),
    ).toMatchObject({ dateFrom: '2026-10-01', dateTo: '2026-12-31' })
    expect(
      resolveDashboardWindow(
        { period: 'last_6_months', dateFrom: null, dateTo: null },
        'America/Edmonton',
        NOW,
      ),
    ).toMatchObject({ dateFrom: '2026-07-01', dateTo: '2026-12-31' })
    expect(
      resolveDashboardWindow(
        { period: 'this_year', dateFrom: null, dateTo: null },
        'America/Edmonton',
        NOW,
      ),
    ).toMatchObject({ dateFrom: '2026-01-01', dateTo: '2026-12-31' })
  })

  it('handles custom range and swaps inverted bounds safely', () => {
    const win = resolveDashboardWindow(
      { period: 'custom', dateFrom: '2026-12-15', dateTo: '2026-12-01' },
      'America/Edmonton',
      NOW,
    )
    expect(win).toEqual({
      dateFrom: '2026-12-01',
      dateTo: '2026-12-15',
      prevFrom: '2026-11-16',
      prevTo: '2026-11-30',
    })
    expect(formatComparisonCaption(win)).toContain('Dec 1, 2026')
    expect(formatComparisonCaption(win)).toContain('Nov 30, 2026')
  })
})
```

#### `src/features/dashboard/utils/dashboardUrlQuery.ts`

```ts
import {
  DASHBOARD_PERIOD_KEYS,
  DEFAULT_DASHBOARD_QUERY,
  type DashboardPeriodKey,
  type DashboardQuery,
} from '@/features/dashboard/utils/dashboardPeriod'
import { isValidIsoDate } from '@/shared/date-range/dateRange'

function readDay(params: URLSearchParams, name: string): string | null {
  const raw = params.get(name)
  return raw !== null && isValidIsoDate(raw) ? raw : null
}

/** Parses URL search params into a DashboardQuery, falling back to defaults on invalid values. */
export function parseDashboardQuery(params: URLSearchParams): DashboardQuery {
  const rawPeriod = params.get('period')
  const period: DashboardPeriodKey =
    DASHBOARD_PERIOD_KEYS.find((key) => key === rawPeriod) ?? DEFAULT_DASHBOARD_QUERY.period
  return {
    period,
    dateFrom: period === 'custom' ? readDay(params, 'from') : null,
    dateTo: period === 'custom' ? readDay(params, 'to') : null,
  }
}

/** Serializes a DashboardQuery to URLSearchParams, omitting defaults so default URL stays clean. */
export function serializeDashboardQuery(query: DashboardQuery): URLSearchParams {
  const params = new URLSearchParams()
  if (query.period !== DEFAULT_DASHBOARD_QUERY.period) {
    params.set('period', query.period)
  }
  if (query.period === 'custom') {
    if (query.dateFrom) params.set('from', query.dateFrom)
    if (query.dateTo) params.set('to', query.dateTo)
  }
  return params
}
```

#### `src/features/dashboard/utils/dashboardUrlQuery.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import { DEFAULT_DASHBOARD_QUERY } from '@/features/dashboard/utils/dashboardPeriod'
import {
  parseDashboardQuery,
  serializeDashboardQuery,
} from '@/features/dashboard/utils/dashboardUrlQuery'

describe('dashboardUrlQuery', () => {
  it('reads empty params as default and serializes default as empty', () => {
    expect(parseDashboardQuery(new URLSearchParams())).toEqual(DEFAULT_DASHBOARD_QUERY)
    expect(serializeDashboardQuery(DEFAULT_DASHBOARD_QUERY).toString()).toBe('')
  })

  it('round-trips non-default periods and custom dates', () => {
    const query = { period: 'custom' as const, dateFrom: '2026-11-01', dateTo: '2026-11-30' }
    const params = serializeDashboardQuery(query)
    expect(params.toString()).toBe('period=custom&from=2026-11-01&to=2026-11-30')
    expect(parseDashboardQuery(params)).toEqual(query)
  })

  it('falls back on bad period or invalid calendar dates', () => {
    expect(parseDashboardQuery(new URLSearchParams('period=bogus&from=2026-02-31&to=bad'))).toEqual(
      DEFAULT_DASHBOARD_QUERY,
    )
    expect(
      parseDashboardQuery(new URLSearchParams('period=custom&from=2026-02-31&to=2026-12-01')),
    ).toEqual({ period: 'custom', dateFrom: null, dateTo: '2026-12-01' })
  })
})
```

#### `src/features/dashboard/utils/dashboardKeys.ts`

```ts
export const DASHBOARD_STALE_TIME_MS = 60_000

export const dashboardKeys = {
  all: ['dashboard'] as const,
  kpis: (dateFrom: string, dateTo: string, timeZone: string) =>
    ['dashboard', 'kpis', dateFrom, dateTo, timeZone] as const,
  worklists: (timeZone: string, limit: number) =>
    ['dashboard', 'worklists', timeZone, limit] as const,
  chart: (name: string, ...args: readonly (string | number | undefined)[]) =>
    ['dashboard', 'chart', name, ...args] as const,
}
```

#### `src/features/dashboard/utils/dashboardLinks.ts`

```ts
import {
  BOOKED_CLEANING_STATUS_ID,
  CANCELLED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
} from '@/shared/status-stepper/lifecycleStatus'
import { PARTIALLY_PAID_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'

/** Drill-down URLs matching CleaningJobList and InvoiceList URL query contracts. */
export const DASHBOARD_LINKS = {
  cleaningJobShow: (id: string) => `/cleaning-jobs/show/${id}`,
  understaffedJobs: `/cleaning-jobs?status=${BOOKED_CLEANING_STATUS_ID},${CONFIRMED_CLEANING_STATUS_ID}`,
  pastNotDoneJobs: `/cleaning-jobs?status=${BOOKED_CLEANING_STATUS_ID},${CONFIRMED_CLEANING_STATUS_ID},${IN_PROGRESS_CLEANING_STATUS_ID}`,
  doneNotInvoicedJobs: `/cleaning-jobs?status=${DONE_CLEANING_STATUS_ID}&payment=no_invoice`,
  cancelledJobs: `/cleaning-jobs?status=${CANCELLED_CLEANING_STATUS_ID}`,
  openReceivablesInvoices: `/invoices?status=${SENT_STATUS_ID},${PARTIALLY_PAID_STATUS_ID}`,
  invoicesList: '/invoices',
  clientsList: '/clients',
} as const
```

#### `src/features/dashboard/utils/dashboardLinks.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import { DASHBOARD_LINKS } from '@/features/dashboard/utils/dashboardLinks'

describe('DASHBOARD_LINKS', () => {
  it('builds valid drill-down URLs for jobs and invoices', () => {
    expect(DASHBOARD_LINKS.cleaningJobShow('j1')).toBe('/cleaning-jobs/show/j1')
    expect(DASHBOARD_LINKS.doneNotInvoicedJobs).toContain('payment=no_invoice')
    expect(DASHBOARD_LINKS.cancelledJobs).toContain('10000000-0000-0000-0000-000000000005')
    expect(DASHBOARD_LINKS.openReceivablesInvoices).toContain(
      '20000000-0000-0000-0000-000000000005',
    )
  })
})
```

#### `src/features/dashboard/utils/dashboardFormat.ts`

```ts
import { toColorMotif, type ColorMotif } from '@/shared/color-motif/colorMotif'

const LIGHT_MOTIF_HEX: Record<ColorMotif, string> = {
  default: '#8c8c8c',
  magenta: '#eb2f96',
  red: '#cf1322',
  volcano: '#fa541c',
  orange: '#fa8c16',
  gold: '#faad14',
  lime: '#7cb305',
  green: '#389e0d',
  cyan: '#08979c',
  blue: '#1677ff',
  geekblue: '#2f54eb',
  purple: '#722ed1',
}

const DARK_MOTIF_HEX: Record<ColorMotif, string> = {
  default: '#a6a6a6',
  magenta: '#f759ab',
  red: '#ff4d4f',
  volcano: '#ff7a45',
  orange: '#ffa940',
  gold: '#ffc53d',
  lime: '#a0d911',
  green: '#73d13d',
  cyan: '#36cfc9',
  blue: '#4096ff',
  geekblue: '#597ef7',
  purple: '#9254de',
}

export function motifHex(motif: string | null | undefined, mode: 'light' | 'dark'): string {
  const key = toColorMotif(motif)
  return mode === 'dark' ? DARK_MOTIF_HEX[key] : LIGHT_MOTIF_HEX[key]
}

export interface PercentDelta {
  label: string
  direction: 'up' | 'down' | 'flat'
}

/** Computes a formatted percent delta between current and previous values. */
export function formatPercentDelta(current: number, previous: number): PercentDelta {
  if (previous === 0) {
    if (current === 0) return { label: '0%', direction: 'flat' }
    return { label: 'New vs 0', direction: 'up' }
  }
  const pct = ((current - previous) / Math.abs(previous)) * 100
  const rounded = Math.round(Math.abs(pct) * 10) / 10
  if (rounded === 0) return { label: '0%', direction: 'flat' }
  return pct > 0
    ? { label: `+${String(rounded)}%`, direction: 'up' }
    : { label: `-${String(rounded)}%`, direction: 'down' }
}

/** Formats "YYYY-MM-DD" as "Dec 2026" in UTC so calendar months never shift across time zones. */
export function formatMonthLabel(monthStartIso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${monthStartIso}T00:00:00Z`))
}

/** Formats "YYYY-MM-DD" as "Mon 28" in UTC. */
export function formatShortDayLabel(isoDate: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** Formats "YYYY-MM-DD" as "Dec 28" in UTC. */
export function formatMonthDayLabel(isoDate: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}
```

#### `src/features/dashboard/utils/dashboardFormat.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import {
  formatMonthDayLabel,
  formatMonthLabel,
  formatPercentDelta,
  formatShortDayLabel,
  motifHex,
} from '@/features/dashboard/utils/dashboardFormat'

describe('dashboardFormat', () => {
  it('computes percent delta cleanly including zero baselines', () => {
    expect(formatPercentDelta(120, 100)).toEqual({ label: '+20%', direction: 'up' })
    expect(formatPercentDelta(75, 100)).toEqual({ label: '-25%', direction: 'down' })
    expect(formatPercentDelta(0, 0)).toEqual({ label: '0%', direction: 'flat' })
    expect(formatPercentDelta(50, 0)).toEqual({ label: 'New vs 0', direction: 'up' })
  })

  it('formats month and day labels in UTC without timezone drift', () => {
    expect(formatMonthLabel('2026-12-01')).toBe('Dec 2026')
    expect(formatShortDayLabel('2026-12-28')).toBe('Mon 28')
    expect(formatMonthDayLabel('2026-12-29')).toBe('Dec 29')
  })

  it('maps motifs to light and dark hex values with default fallback', () => {
    expect(motifHex('blue', 'light')).toBe('#1677ff')
    expect(motifHex('unknown', 'dark')).toBe('#a6a6a6')
  })
})
```

- **Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm test -- src/features/dashboard/utils`
  - **Expect:** All 4 test files under `src/features/dashboard/utils/` pass.

### Step 6: Create dashboard API modules and tests (`src/features/dashboard/api/`)

Create all 18 typed API files and their 18 unit tests under `src/features/dashboard/api/`.

#### `src/features/dashboard/api/getDashboardKpis.ts`

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type DashboardKpisRow =
  Database['public']['Functions']['get_dashboard_kpis']['Returns'][number]

export interface DashboardRangeArgs {
  dateFrom: string
  dateTo: string
  timeZone: string
}

/** Fetches the 6 top KPI values and prior-period comparison totals. */
export async function getDashboardKpis(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<DashboardKpisRow> {
  const { data, error } = await client.rpc('get_dashboard_kpis', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  const first = data[0]
  if (!first) throw new Error('Dashboard KPIs returned no rows')
  return first
}
```

#### `src/features/dashboard/api/getDashboardKpis.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardKpis } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardKpis', () => {
  it('calls get_dashboard_kpis and returns the first row', async () => {
    const row = { invoiced_revenue: 500 }
    const client = { rpc: vi.fn().mockResolvedValue({ data: [row], error: null }) }
    const res = await getDashboardKpis(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_kpis', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(row)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'boom' } }) }
    await expect(
      getDashboardKpis(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'America/Edmonton',
      }),
    ).rejects.toThrow('boom')
  })
})
```

#### `src/features/dashboard/api/getDashboardWorklists.ts`

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

export interface UnderstaffedJobItem {
  id: string
  schedule: string
  client_name: string
  assigned_count: number
  cleaners_needed: number
}

export interface PastNotDoneJobItem {
  id: string
  schedule: string
  client_name: string
  status_name: string
  status_color: string
}

export interface DoneNotInvoicedJobItem {
  id: string
  schedule: string
  client_name: string
  rate: number
}

export interface CancelledNotRescheduledItem {
  id: string
  schedule: string
  client_name: string
  cancellation_reason: string | null
  rate: number
}

export interface DashboardWorklistsData {
  understaffed_count: number
  understaffed_items: UnderstaffedJobItem[]
  past_not_done_count: number
  past_not_done_items: PastNotDoneJobItem[]
  done_not_invoiced_count: number
  done_not_invoiced_total: number
  done_not_invoiced_items: DoneNotInvoicedJobItem[]
  cancelled_not_rescheduled_count: number
  cancelled_not_rescheduled_items: CancelledNotRescheduledItem[]
}

/** Fetches all 4 live operational worklist queues and counts. */
export async function getDashboardWorklists(
  client: AppSupabaseClient,
  timeZone: string,
  limit = 5,
): Promise<DashboardWorklistsData> {
  const { data, error } = await client.rpc('get_dashboard_worklists', {
    p_time_zone: timeZone,
    p_limit: limit,
  })
  if (error) throw new Error(error.message)
  const first = data[0]
  if (!first) throw new Error('Dashboard worklists returned no rows')
  return first as unknown as DashboardWorklistsData
}
```

#### `src/features/dashboard/api/getDashboardWorklists.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardWorklists } from '@/features/dashboard/api/getDashboardWorklists'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardWorklists', () => {
  it('calls get_dashboard_worklists with timeZone and limit', async () => {
    const row = { understaffed_count: 1, understaffed_items: [] }
    const client = { rpc: vi.fn().mockResolvedValue({ data: [row], error: null }) }
    const res = await getDashboardWorklists(
      client as unknown as AppSupabaseClient,
      'America/Edmonton',
      5,
    )
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_worklists', {
      p_time_zone: 'America/Edmonton',
      p_limit: 5,
    })
    expect(res).toEqual(row)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'failed' } }) }
    await expect(
      getDashboardWorklists(client as unknown as AppSupabaseClient, 'UTC'),
    ).rejects.toThrow('failed')
  })
})
```

#### `src/features/dashboard/api/getDashboardJobsWeekByStatus.ts`

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type JobsWeekByStatusRow =
  Database['public']['Functions']['get_dashboard_jobs_week_by_status']['Returns'][number]

/** Fetches current week daily job counts broken down by cleaning status. */
export async function getDashboardJobsWeekByStatus(
  client: AppSupabaseClient,
  timeZone: string,
): Promise<JobsWeekByStatusRow[]> {
  const { data, error } = await client.rpc('get_dashboard_jobs_week_by_status', {
    p_time_zone: timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardJobsWeekByStatus.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardJobsWeekByStatus } from '@/features/dashboard/api/getDashboardJobsWeekByStatus'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardJobsWeekByStatus', () => {
  it('calls get_dashboard_jobs_week_by_status with p_time_zone', async () => {
    const rows = [{ day: '2026-12-28', status_name: 'Booked', job_count: 2 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardJobsWeekByStatus(
      client as unknown as AppSupabaseClient,
      'America/Edmonton',
    )
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_jobs_week_by_status', {
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardJobsWeekByStatus(client as unknown as AppSupabaseClient, 'UTC'),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardBookedHoursVsCapacity.ts`

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type BookedHoursVsCapacityRow =
  Database['public']['Functions']['get_dashboard_booked_hours_vs_capacity']['Returns'][number]

/** Fetches booked cleaner-hours vs total capacity for the next 14 days. */
export async function getDashboardBookedHoursVsCapacity(
  client: AppSupabaseClient,
  timeZone: string,
): Promise<BookedHoursVsCapacityRow[]> {
  const { data, error } = await client.rpc('get_dashboard_booked_hours_vs_capacity', {
    p_time_zone: timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardBookedHoursVsCapacity.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardBookedHoursVsCapacity } from '@/features/dashboard/api/getDashboardBookedHoursVsCapacity'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardBookedHoursVsCapacity', () => {
  it('calls get_dashboard_booked_hours_vs_capacity with p_time_zone', async () => {
    const rows = [{ day: '2026-12-29', booked_hours: 12, capacity_hours: 40 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardBookedHoursVsCapacity(
      client as unknown as AppSupabaseClient,
      'America/Edmonton',
    )
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_booked_hours_vs_capacity', {
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardBookedHoursVsCapacity(client as unknown as AppSupabaseClient, 'UTC'),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardCleanerUtilization.ts`

```ts
import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type CleanerUtilizationRow =
  Database['public']['Functions']['get_dashboard_cleaner_utilization']['Returns'][number]

/** Fetches uncapped cleaner utilization percentages over [dateFrom, dateTo]. */
export async function getDashboardCleanerUtilization(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<CleanerUtilizationRow[]> {
  const { data, error } = await client.rpc('get_dashboard_cleaner_utilization', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardCleanerUtilization.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardCleanerUtilization } from '@/features/dashboard/api/getDashboardCleanerUtilization'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardCleanerUtilization', () => {
  it('calls get_dashboard_cleaner_utilization with range and timeZone', async () => {
    const rows = [{ cleaner_id: 'c1', cleaner_name: 'Aimee', utilization_percent: 112.5 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardCleanerUtilization(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_cleaner_utilization', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardCleanerUtilization(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardStatusFunnel.ts`

```ts
import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type StatusFunnelRow =
  Database['public']['Functions']['get_dashboard_status_funnel']['Returns'][number]

/** Fetches counts of jobs reaching each non-cancelled status during [dateFrom, dateTo]. */
export async function getDashboardStatusFunnel(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<StatusFunnelRow[]> {
  const { data, error } = await client.rpc('get_dashboard_status_funnel', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardStatusFunnel.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardStatusFunnel } from '@/features/dashboard/api/getDashboardStatusFunnel'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardStatusFunnel', () => {
  it('calls get_dashboard_status_funnel with range and timeZone', async () => {
    const rows = [{ status_name: 'Booked', job_count: 10 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardStatusFunnel(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_status_funnel', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardStatusFunnel(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardJobsByCleaningType.ts`

```ts
import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type JobsByCleaningTypeRow =
  Database['public']['Functions']['get_dashboard_jobs_by_cleaning_type']['Returns'][number]

/** Fetches active job counts per cleaning type over [dateFrom, dateTo]. */
export async function getDashboardJobsByCleaningType(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<JobsByCleaningTypeRow[]> {
  const { data, error } = await client.rpc('get_dashboard_jobs_by_cleaning_type', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardJobsByCleaningType.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardJobsByCleaningType } from '@/features/dashboard/api/getDashboardJobsByCleaningType'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardJobsByCleaningType', () => {
  it('calls get_dashboard_jobs_by_cleaning_type with range and timeZone', async () => {
    const rows = [{ type_name: 'Regular', job_count: 15 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardJobsByCleaningType(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_jobs_by_cleaning_type', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardJobsByCleaningType(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardRecurringVsOneOff.ts`

```ts
import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type RecurringVsOneOffRow =
  Database['public']['Functions']['get_dashboard_recurring_vs_one_off']['Returns'][number]

/** Fetches active job counts grouped into One-off and recurring cadences. */
export async function getDashboardRecurringVsOneOff(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<RecurringVsOneOffRow[]> {
  const { data, error } = await client.rpc('get_dashboard_recurring_vs_one_off', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardRecurringVsOneOff.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardRecurringVsOneOff } from '@/features/dashboard/api/getDashboardRecurringVsOneOff'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardRecurringVsOneOff', () => {
  it('calls get_dashboard_recurring_vs_one_off with range and timeZone', async () => {
    const rows = [{ category: 'Weekly', job_count: 8 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardRecurringVsOneOff(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_recurring_vs_one_off', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardRecurringVsOneOff(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardCancellationsByMonth.ts`

```ts
import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type CancellationsByMonthRow =
  Database['public']['Functions']['get_dashboard_cancellations_by_month']['Returns'][number]

/** Fetches monthly cancelled counts (rescheduled vs not rescheduled) and cancellation rate. */
export async function getDashboardCancellationsByMonth(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<CancellationsByMonthRow[]> {
  const { data, error } = await client.rpc('get_dashboard_cancellations_by_month', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardCancellationsByMonth.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardCancellationsByMonth } from '@/features/dashboard/api/getDashboardCancellationsByMonth'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardCancellationsByMonth', () => {
  it('calls get_dashboard_cancellations_by_month with range and timeZone', async () => {
    const rows = [
      {
        month_start: '2026-12-01',
        rescheduled_count: 1,
        not_rescheduled_count: 1,
        cancellation_rate: 5,
      },
    ]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardCancellationsByMonth(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_cancellations_by_month', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardCancellationsByMonth(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardInvoicedVsCollected.ts`

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type InvoicedVsCollectedRow =
  Database['public']['Functions']['get_dashboard_invoiced_vs_collected']['Returns'][number]

export interface DashboardDatePairArgs {
  dateFrom: string
  dateTo: string
}

/** Fetches monthly invoiced subtotal vs cash collected over [dateFrom, dateTo]. */
export async function getDashboardInvoicedVsCollected(
  client: AppSupabaseClient,
  args: DashboardDatePairArgs,
): Promise<InvoicedVsCollectedRow[]> {
  const { data, error } = await client.rpc('get_dashboard_invoiced_vs_collected', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardInvoicedVsCollected.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardInvoicedVsCollected } from '@/features/dashboard/api/getDashboardInvoicedVsCollected'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardInvoicedVsCollected', () => {
  it('calls get_dashboard_invoiced_vs_collected with date range', async () => {
    const rows = [{ month_start: '2026-12-01', invoiced_amount: 1000, collected_amount: 800 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardInvoicedVsCollected(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_invoiced_vs_collected', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardInvoicedVsCollected(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardReceivablesAging.ts`

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type ReceivablesAgingRow =
  Database['public']['Functions']['get_dashboard_receivables_aging']['Returns'][number]

/** Fetches live open receivables bucketed by overdue days. */
export async function getDashboardReceivablesAging(
  client: AppSupabaseClient,
  timeZone: string,
): Promise<ReceivablesAgingRow[]> {
  const { data, error } = await client.rpc('get_dashboard_receivables_aging', {
    p_time_zone: timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardReceivablesAging.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardReceivablesAging } from '@/features/dashboard/api/getDashboardReceivablesAging'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardReceivablesAging', () => {
  it('calls get_dashboard_receivables_aging with p_time_zone', async () => {
    const rows = [{ bucket: 'Not due', amount: 500, invoice_count: 2 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardReceivablesAging(
      client as unknown as AppSupabaseClient,
      'America/Edmonton',
    )
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_receivables_aging', {
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardReceivablesAging(client as unknown as AppSupabaseClient, 'UTC'),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardRevenueByCompany.ts`

```ts
import type { DashboardDatePairArgs } from '@/features/dashboard/api/getDashboardInvoicedVsCollected'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type RevenueByCompanyRow =
  Database['public']['Functions']['get_dashboard_revenue_by_company']['Returns'][number]

/** Fetches invoiced subtotal grouped by bill-to company vs direct clients. */
export async function getDashboardRevenueByCompany(
  client: AppSupabaseClient,
  args: DashboardDatePairArgs,
): Promise<RevenueByCompanyRow[]> {
  const { data, error } = await client.rpc('get_dashboard_revenue_by_company', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardRevenueByCompany.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardRevenueByCompany } from '@/features/dashboard/api/getDashboardRevenueByCompany'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardRevenueByCompany', () => {
  it('calls get_dashboard_revenue_by_company with date range', async () => {
    const rows = [{ company_name: 'Maids in Pink', revenue: 600 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardRevenueByCompany(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_revenue_by_company', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardRevenueByCompany(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardRevenueByCleaningType.ts`

```ts
import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type RevenueByCleaningTypeRow =
  Database['public']['Functions']['get_dashboard_revenue_by_cleaning_type']['Returns'][number]

/** Fetches active job rate revenue split evenly across each job's cleaning types. */
export async function getDashboardRevenueByCleaningType(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<RevenueByCleaningTypeRow[]> {
  const { data, error } = await client.rpc('get_dashboard_revenue_by_cleaning_type', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardRevenueByCleaningType.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardRevenueByCleaningType } from '@/features/dashboard/api/getDashboardRevenueByCleaningType'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardRevenueByCleaningType', () => {
  it('calls get_dashboard_revenue_by_cleaning_type with range and timeZone', async () => {
    const rows = [{ type_name: 'Deep', revenue: 450 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardRevenueByCleaningType(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_revenue_by_cleaning_type', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardRevenueByCleaningType(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardNewClientsByMonth.ts`

```ts
import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type NewClientsByMonthRow =
  Database['public']['Functions']['get_dashboard_new_clients_by_month']['Returns'][number]

/** Fetches monthly new client counts grouped by company. */
export async function getDashboardNewClientsByMonth(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<NewClientsByMonthRow[]> {
  const { data, error } = await client.rpc('get_dashboard_new_clients_by_month', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardNewClientsByMonth.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardNewClientsByMonth } from '@/features/dashboard/api/getDashboardNewClientsByMonth'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardNewClientsByMonth', () => {
  it('calls get_dashboard_new_clients_by_month with range and timeZone', async () => {
    const rows = [{ month_start: '2026-12-01', company_name: 'The Tidy Team', client_count: 3 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardNewClientsByMonth(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_new_clients_by_month', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardNewClientsByMonth(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardNewVsReturningRevenue.ts`

```ts
import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type NewVsReturningRevenueRow =
  Database['public']['Functions']['get_dashboard_new_vs_returning_revenue']['Returns'][number]

/** Fetches monthly invoiced subtotal split into New vs Returning clients. */
export async function getDashboardNewVsReturningRevenue(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<NewVsReturningRevenueRow[]> {
  const { data, error } = await client.rpc('get_dashboard_new_vs_returning_revenue', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardNewVsReturningRevenue.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardNewVsReturningRevenue } from '@/features/dashboard/api/getDashboardNewVsReturningRevenue'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardNewVsReturningRevenue', () => {
  it('calls get_dashboard_new_vs_returning_revenue with range and timeZone', async () => {
    const rows = [{ month_start: '2026-12-01', segment: 'New', revenue: 400 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardNewVsReturningRevenue(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_new_vs_returning_revenue', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardNewVsReturningRevenue(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardDaysToPayAndInvoice.ts`

```ts
import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type DaysToPayAndInvoiceRow =
  Database['public']['Functions']['get_dashboard_days_to_pay_and_invoice']['Returns'][number]

/** Fetches monthly average days from Sent -> Paid and Done -> Sent. */
export async function getDashboardDaysToPayAndInvoice(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<DaysToPayAndInvoiceRow[]> {
  const { data, error } = await client.rpc('get_dashboard_days_to_pay_and_invoice', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardDaysToPayAndInvoice.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardDaysToPayAndInvoice } from '@/features/dashboard/api/getDashboardDaysToPayAndInvoice'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardDaysToPayAndInvoice', () => {
  it('calls get_dashboard_days_to_pay_and_invoice with range and timeZone', async () => {
    const rows = [{ month_start: '2026-12-01', avg_days_to_pay: 5.5, avg_days_to_invoice: 2 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardDaysToPayAndInvoice(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_days_to_pay_and_invoice', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardDaysToPayAndInvoice(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardPaymentMethodMix.ts`

```ts
import type { DashboardDatePairArgs } from '@/features/dashboard/api/getDashboardInvoicedVsCollected'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type PaymentMethodMixRow =
  Database['public']['Functions']['get_dashboard_payment_method_mix']['Returns'][number]

/** Fetches payment totals grouped by payment_method over [dateFrom, dateTo]. */
export async function getDashboardPaymentMethodMix(
  client: AppSupabaseClient,
  args: DashboardDatePairArgs,
): Promise<PaymentMethodMixRow[]> {
  const { data, error } = await client.rpc('get_dashboard_payment_method_mix', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardPaymentMethodMix.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardPaymentMethodMix } from '@/features/dashboard/api/getDashboardPaymentMethodMix'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardPaymentMethodMix', () => {
  it('calls get_dashboard_payment_method_mix with date range', async () => {
    const rows = [{ payment_method: 'E-transfer', amount: 500, payment_count: 2 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardPaymentMethodMix(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_payment_method_mix', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardPaymentMethodMix(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
      }),
    ).rejects.toThrow('err')
  })
})
```

#### `src/features/dashboard/api/getDashboardLostVsSavedRevenue.ts`

```ts
import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type LostVsSavedRevenueRow =
  Database['public']['Functions']['get_dashboard_lost_vs_saved_revenue']['Returns'][number]

/** Fetches monthly cancelled job rates split into rescheduled (saved) vs lost revenue. */
export async function getDashboardLostVsSavedRevenue(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<LostVsSavedRevenueRow[]> {
  const { data, error } = await client.rpc('get_dashboard_lost_vs_saved_revenue', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
```

#### `src/features/dashboard/api/getDashboardLostVsSavedRevenue.test.ts`

```ts
import { describe, expect, it, vi } from 'vitest'
import { getDashboardLostVsSavedRevenue } from '@/features/dashboard/api/getDashboardLostVsSavedRevenue'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardLostVsSavedRevenue', () => {
  it('calls get_dashboard_lost_vs_saved_revenue with range and timeZone', async () => {
    const rows = [{ month_start: '2026-12-01', saved_revenue: 150, lost_revenue: 200 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardLostVsSavedRevenue(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_lost_vs_saved_revenue', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardLostVsSavedRevenue(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
```

- **Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm test -- src/features/dashboard/api`
  - **Expect:** All 18 test files under `src/features/dashboard/api/` pass.

### Step 7: Create dashboard hooks and tests (`src/features/dashboard/hooks/`)

Create each file below in full.

#### `src/features/dashboard/hooks/useDashboardUrlQuery.ts`

```ts
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import {
  resolveDashboardWindow,
  type DashboardQuery,
  type ResolvedDateWindow,
} from '@/features/dashboard/utils/dashboardPeriod'
import {
  parseDashboardQuery,
  serializeDashboardQuery,
} from '@/features/dashboard/utils/dashboardUrlQuery'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

/** Keeps the dashboard period filter in URL search params and resolves concrete date bounds. */
export function useDashboardUrlQuery(): {
  query: DashboardQuery
  window: ResolvedDateWindow
  timeZone: string
  setQuery: (next: DashboardQuery) => void
} {
  const [searchParams, setSearchParams] = useSearchParams()
  const { timeZone } = usePreferredTimeZone()

  const query = useMemo(() => parseDashboardQuery(searchParams), [searchParams])
  const window = useMemo(() => resolveDashboardWindow(query, timeZone), [query, timeZone])

  const setQuery = useCallback(
    (next: DashboardQuery) => {
      setSearchParams(serializeDashboardQuery(next), { replace: true })
    },
    [setSearchParams],
  )

  return { query, window, timeZone, setQuery }
}
```

#### `src/features/dashboard/hooks/useDashboardUrlQuery.test.tsx`

```tsx
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardUrlQuery } from '@/features/dashboard/hooks/useDashboardUrlQuery'

vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'America/Edmonton', isLoaded: true }),
}))

function wrapper({ children }: { children: ReactNode }) {
  return <MemoryRouter initialEntries={['/?period=this_week']}>{children}</MemoryRouter>
}

describe('useDashboardUrlQuery', () => {
  it('reads period from URL and updates URL when setQuery is called', () => {
    const { result } = renderHook(() => useDashboardUrlQuery(), { wrapper })
    expect(result.current.query.period).toBe('this_week')
    expect(result.current.timeZone).toBe('America/Edmonton')

    act(() => {
      result.current.setQuery({ period: 'last_3_months', dateFrom: null, dateTo: null })
    })
    expect(result.current.query.period).toBe('last_3_months')
  })
})
```

#### `src/features/dashboard/hooks/useDashboardKpis.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardKpis } from '@/features/dashboard/api/getDashboardKpis'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries the 6 dashboard KPIs and previous-period deltas. */
export function useDashboardKpis(dateFrom: string, dateTo: string, timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.kpis(dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardKpis(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardKpis.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardKpis } from '@/features/dashboard/hooks/useDashboardKpis'

const getDashboardKpis = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardKpis', () => ({
  getDashboardKpis: (...args: unknown[]) => getDashboardKpis(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardKpis', () => {
  it('fetches dashboard KPIs with date range and timeZone', async () => {
    getDashboardKpis.mockResolvedValue({ invoiced_revenue: 1200 })
    const { result } = renderHook(
      () => useDashboardKpis('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(getDashboardKpis).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
```

#### `src/features/dashboard/hooks/useDashboardWorklists.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardWorklists } from '@/features/dashboard/api/getDashboardWorklists'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries the 4 live operational worklist queues. */
export function useDashboardWorklists(timeZone: string, limit = 5) {
  return useQuery({
    queryKey: dashboardKeys.worklists(timeZone, limit),
    queryFn: () => getDashboardWorklists(supabase, timeZone, limit),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardWorklists.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardWorklists } from '@/features/dashboard/hooks/useDashboardWorklists'

const getDashboardWorklists = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardWorklists', () => ({
  getDashboardWorklists: (...args: unknown[]) => getDashboardWorklists(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardWorklists', () => {
  it('fetches live worklists with timeZone and limit', async () => {
    getDashboardWorklists.mockResolvedValue({ understaffed_count: 2 })
    const { result } = renderHook(() => useDashboardWorklists('America/Edmonton', 5), { wrapper })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(getDashboardWorklists).toHaveBeenCalledWith({}, 'America/Edmonton', 5)
  })
})
```

#### `src/features/dashboard/hooks/useDashboardJobsWeekByStatus.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardJobsWeekByStatus } from '@/features/dashboard/api/getDashboardJobsWeekByStatus'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries current week jobs by status for the Jobs This Week chart. */
export function useDashboardJobsWeekByStatus(timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('jobs-week-by-status', timeZone),
    queryFn: () => getDashboardJobsWeekByStatus(supabase, timeZone),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardJobsWeekByStatus.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardJobsWeekByStatus } from '@/features/dashboard/hooks/useDashboardJobsWeekByStatus'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardJobsWeekByStatus', () => ({
  getDashboardJobsWeekByStatus: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardJobsWeekByStatus', () => {
  it('calls getDashboardJobsWeekByStatus', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(() => useDashboardJobsWeekByStatus('America/Edmonton'), {
      wrapper,
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith({}, 'America/Edmonton')
  })
})
```

#### `src/features/dashboard/hooks/useDashboardBookedHoursVsCapacity.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardBookedHoursVsCapacity } from '@/features/dashboard/api/getDashboardBookedHoursVsCapacity'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries booked cleaner-hours vs capacity for the next 14 days. */
export function useDashboardBookedHoursVsCapacity(timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('booked-hours-vs-capacity', timeZone),
    queryFn: () => getDashboardBookedHoursVsCapacity(supabase, timeZone),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardBookedHoursVsCapacity.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardBookedHoursVsCapacity } from '@/features/dashboard/hooks/useDashboardBookedHoursVsCapacity'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardBookedHoursVsCapacity', () => ({
  getDashboardBookedHoursVsCapacity: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardBookedHoursVsCapacity', () => {
  it('calls getDashboardBookedHoursVsCapacity', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(() => useDashboardBookedHoursVsCapacity('America/Edmonton'), {
      wrapper,
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith({}, 'America/Edmonton')
  })
})
```

#### `src/features/dashboard/hooks/useDashboardCleanerUtilization.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardCleanerUtilization } from '@/features/dashboard/api/getDashboardCleanerUtilization'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries uncapped cleaner utilization for the selected period. */
export function useDashboardCleanerUtilization(dateFrom: string, dateTo: string, timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('cleaner-utilization', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardCleanerUtilization(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardCleanerUtilization.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardCleanerUtilization } from '@/features/dashboard/hooks/useDashboardCleanerUtilization'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardCleanerUtilization', () => ({
  getDashboardCleanerUtilization: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardCleanerUtilization', () => {
  it('calls getDashboardCleanerUtilization', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardCleanerUtilization('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
```

#### `src/features/dashboard/hooks/useDashboardStatusFunnel.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardStatusFunnel } from '@/features/dashboard/api/getDashboardStatusFunnel'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries status funnel counts for the selected period. */
export function useDashboardStatusFunnel(dateFrom: string, dateTo: string, timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('status-funnel', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardStatusFunnel(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardStatusFunnel.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardStatusFunnel } from '@/features/dashboard/hooks/useDashboardStatusFunnel'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardStatusFunnel', () => ({
  getDashboardStatusFunnel: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardStatusFunnel', () => {
  it('calls getDashboardStatusFunnel', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardStatusFunnel('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
```

#### `src/features/dashboard/hooks/useDashboardJobsByCleaningType.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardJobsByCleaningType } from '@/features/dashboard/api/getDashboardJobsByCleaningType'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries job counts grouped by cleaning type. */
export function useDashboardJobsByCleaningType(dateFrom: string, dateTo: string, timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('jobs-by-cleaning-type', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardJobsByCleaningType(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardJobsByCleaningType.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardJobsByCleaningType } from '@/features/dashboard/hooks/useDashboardJobsByCleaningType'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardJobsByCleaningType', () => ({
  getDashboardJobsByCleaningType: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardJobsByCleaningType', () => {
  it('calls getDashboardJobsByCleaningType', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardJobsByCleaningType('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
```

#### `src/features/dashboard/hooks/useDashboardRecurringVsOneOff.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardRecurringVsOneOff } from '@/features/dashboard/api/getDashboardRecurringVsOneOff'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries recurring vs one-off job counts. */
export function useDashboardRecurringVsOneOff(dateFrom: string, dateTo: string, timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('recurring-vs-one-off', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardRecurringVsOneOff(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardRecurringVsOneOff.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardRecurringVsOneOff } from '@/features/dashboard/hooks/useDashboardRecurringVsOneOff'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardRecurringVsOneOff', () => ({
  getDashboardRecurringVsOneOff: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardRecurringVsOneOff', () => {
  it('calls getDashboardRecurringVsOneOff', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardRecurringVsOneOff('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
```

#### `src/features/dashboard/hooks/useDashboardCancellationsByMonth.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardCancellationsByMonth } from '@/features/dashboard/api/getDashboardCancellationsByMonth'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries monthly cancellations and cancellation rate. */
export function useDashboardCancellationsByMonth(
  dateFrom: string,
  dateTo: string,
  timeZone: string,
) {
  return useQuery({
    queryKey: dashboardKeys.chart('cancellations-by-month', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardCancellationsByMonth(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardCancellationsByMonth.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardCancellationsByMonth } from '@/features/dashboard/hooks/useDashboardCancellationsByMonth'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardCancellationsByMonth', () => ({
  getDashboardCancellationsByMonth: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardCancellationsByMonth', () => {
  it('calls getDashboardCancellationsByMonth', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardCancellationsByMonth('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
```

#### `src/features/dashboard/hooks/useDashboardInvoicedVsCollected.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardInvoicedVsCollected } from '@/features/dashboard/api/getDashboardInvoicedVsCollected'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries monthly invoiced subtotal vs cash collected. */
export function useDashboardInvoicedVsCollected(dateFrom: string, dateTo: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('invoiced-vs-collected', dateFrom, dateTo),
    queryFn: () => getDashboardInvoicedVsCollected(supabase, { dateFrom, dateTo }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardInvoicedVsCollected.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardInvoicedVsCollected } from '@/features/dashboard/hooks/useDashboardInvoicedVsCollected'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardInvoicedVsCollected', () => ({
  getDashboardInvoicedVsCollected: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardInvoicedVsCollected', () => {
  it('calls getDashboardInvoicedVsCollected', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardInvoicedVsCollected('2026-12-01', '2026-12-31'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith({}, { dateFrom: '2026-12-01', dateTo: '2026-12-31' })
  })
})
```

#### `src/features/dashboard/hooks/useDashboardReceivablesAging.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardReceivablesAging } from '@/features/dashboard/api/getDashboardReceivablesAging'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries live open receivables aging buckets. */
export function useDashboardReceivablesAging(timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('receivables-aging', timeZone),
    queryFn: () => getDashboardReceivablesAging(supabase, timeZone),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardReceivablesAging.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardReceivablesAging } from '@/features/dashboard/hooks/useDashboardReceivablesAging'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardReceivablesAging', () => ({
  getDashboardReceivablesAging: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardReceivablesAging', () => {
  it('calls getDashboardReceivablesAging', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(() => useDashboardReceivablesAging('America/Edmonton'), {
      wrapper,
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith({}, 'America/Edmonton')
  })
})
```

#### `src/features/dashboard/hooks/useDashboardRevenueByCompany.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardRevenueByCompany } from '@/features/dashboard/api/getDashboardRevenueByCompany'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries invoiced revenue grouped by bill-to company. */
export function useDashboardRevenueByCompany(dateFrom: string, dateTo: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('revenue-by-company', dateFrom, dateTo),
    queryFn: () => getDashboardRevenueByCompany(supabase, { dateFrom, dateTo }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardRevenueByCompany.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardRevenueByCompany } from '@/features/dashboard/hooks/useDashboardRevenueByCompany'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardRevenueByCompany', () => ({
  getDashboardRevenueByCompany: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardRevenueByCompany', () => {
  it('calls getDashboardRevenueByCompany', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(() => useDashboardRevenueByCompany('2026-12-01', '2026-12-31'), {
      wrapper,
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith({}, { dateFrom: '2026-12-01', dateTo: '2026-12-31' })
  })
})
```

#### `src/features/dashboard/hooks/useDashboardRevenueByCleaningType.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardRevenueByCleaningType } from '@/features/dashboard/api/getDashboardRevenueByCleaningType'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries active job rate revenue grouped by cleaning type. */
export function useDashboardRevenueByCleaningType(
  dateFrom: string,
  dateTo: string,
  timeZone: string,
) {
  return useQuery({
    queryKey: dashboardKeys.chart('revenue-by-cleaning-type', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardRevenueByCleaningType(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardRevenueByCleaningType.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardRevenueByCleaningType } from '@/features/dashboard/hooks/useDashboardRevenueByCleaningType'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardRevenueByCleaningType', () => ({
  getDashboardRevenueByCleaningType: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardRevenueByCleaningType', () => {
  it('calls getDashboardRevenueByCleaningType', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardRevenueByCleaningType('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
```

#### `src/features/dashboard/hooks/useDashboardNewClientsByMonth.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardNewClientsByMonth } from '@/features/dashboard/api/getDashboardNewClientsByMonth'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries monthly new client counts grouped by company. */
export function useDashboardNewClientsByMonth(dateFrom: string, dateTo: string, timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('new-clients-by-month', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardNewClientsByMonth(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardNewClientsByMonth.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardNewClientsByMonth } from '@/features/dashboard/hooks/useDashboardNewClientsByMonth'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardNewClientsByMonth', () => ({
  getDashboardNewClientsByMonth: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardNewClientsByMonth', () => {
  it('calls getDashboardNewClientsByMonth', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardNewClientsByMonth('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
```

#### `src/features/dashboard/hooks/useDashboardNewVsReturningRevenue.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardNewVsReturningRevenue } from '@/features/dashboard/api/getDashboardNewVsReturningRevenue'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries monthly invoiced subtotal split into New vs Returning clients. */
export function useDashboardNewVsReturningRevenue(
  dateFrom: string,
  dateTo: string,
  timeZone: string,
) {
  return useQuery({
    queryKey: dashboardKeys.chart('new-vs-returning-revenue', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardNewVsReturningRevenue(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardNewVsReturningRevenue.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardNewVsReturningRevenue } from '@/features/dashboard/hooks/useDashboardNewVsReturningRevenue'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardNewVsReturningRevenue', () => ({
  getDashboardNewVsReturningRevenue: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardNewVsReturningRevenue', () => {
  it('calls getDashboardNewVsReturningRevenue', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardNewVsReturningRevenue('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
```

#### `src/features/dashboard/hooks/useDashboardDaysToPayAndInvoice.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardDaysToPayAndInvoice } from '@/features/dashboard/api/getDashboardDaysToPayAndInvoice'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries monthly average days to pay and days to invoice. */
export function useDashboardDaysToPayAndInvoice(
  dateFrom: string,
  dateTo: string,
  timeZone: string,
) {
  return useQuery({
    queryKey: dashboardKeys.chart('days-to-pay-and-invoice', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardDaysToPayAndInvoice(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardDaysToPayAndInvoice.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardDaysToPayAndInvoice } from '@/features/dashboard/hooks/useDashboardDaysToPayAndInvoice'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardDaysToPayAndInvoice', () => ({
  getDashboardDaysToPayAndInvoice: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardDaysToPayAndInvoice', () => {
  it('calls getDashboardDaysToPayAndInvoice', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(
      () => useDashboardDaysToPayAndInvoice('2026-12-01', '2026-12-31', 'America/Edmonton'),
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
```

#### `src/features/dashboard/hooks/useDashboardPaymentMethodMix.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardPaymentMethodMix } from '@/features/dashboard/api/getDashboardPaymentMethodMix'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries payment totals grouped by payment_method. */
export function useDashboardPaymentMethodMix(dateFrom: string, dateTo: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('payment-method-mix', dateFrom, dateTo),
    queryFn: () => getDashboardPaymentMethodMix(supabase, { dateFrom, dateTo }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardPaymentMethodMix.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardPaymentMethodMix } from '@/features/dashboard/hooks/useDashboardPaymentMethodMix'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardPaymentMethodMix', () => ({
  getDashboardPaymentMethodMix: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardPaymentMethodMix', () => {
  it('calls getDashboardPaymentMethodMix', async () => {
    fn.mockResolvedValue([])
    const { result } = renderHook(() => useDashboardPaymentMethodMix('2026-12-01', '2026-12-31'), {
      wrapper,
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith({}, { dateFrom: '2026-12-01', dateTo: '2026-12-31' })
  })
})
```

#### `src/features/dashboard/hooks/useDashboardLostVsSavedRevenue.ts`

```ts
import { useQuery } from '@tanstack/react-query'
import { getDashboardLostVsSavedRevenue } from '@/features/dashboard/api/getDashboardLostVsSavedRevenue'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries monthly cancelled revenue split into saved (rescheduled) vs lost. */
export function useDashboardLostVsSavedRevenue(
  dateFrom: string,
  dateTo: string,
  timeZone: string,
  enabled = true,
) {
  return useQuery({
    queryKey: dashboardKeys.chart('lost-vs-saved-revenue', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardLostVsSavedRevenue(supabase, { dateFrom, dateTo, timeZone }),
    enabled,
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
```

#### `src/features/dashboard/hooks/useDashboardLostVsSavedRevenue.test.tsx`

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDashboardLostVsSavedRevenue } from '@/features/dashboard/hooks/useDashboardLostVsSavedRevenue'

const fn = vi.fn()
vi.mock('@/features/dashboard/api/getDashboardLostVsSavedRevenue', () => ({
  getDashboardLostVsSavedRevenue: (...args: unknown[]) => fn(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useDashboardLostVsSavedRevenue', () => {
  it('fetches when enabled and skips when disabled', async () => {
    const disabled = renderHook(
      () => useDashboardLostVsSavedRevenue('2026-12-01', '2026-12-31', 'UTC', false),
      { wrapper },
    )
    expect(disabled.result.current.fetchStatus).toBe('idle')
    expect(fn).not.toHaveBeenCalled()

    fn.mockResolvedValue([])
    const enabled = renderHook(
      () => useDashboardLostVsSavedRevenue('2026-12-01', '2026-12-31', 'America/Edmonton', true),
      { wrapper },
    )
    await waitFor(() => {
      expect(enabled.result.current.isSuccess).toBe(true)
    })
    expect(fn).toHaveBeenCalledWith(
      {},
      { dateFrom: '2026-12-01', dateTo: '2026-12-31', timeZone: 'America/Edmonton' },
    )
  })
})
```

- **Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm test -- src/features/dashboard/hooks`
  - **Expect:** All 19 test files under `src/features/dashboard/hooks/` pass.

### Step 8: Create dashboard components and tests (`src/features/dashboard/components/`)

Create each file below in full.

#### `src/features/dashboard/components/DashboardFilterBar.css`

```css
/* The period selector is a segmented control from tablet width up, and a dropdown below it. */
.ant-select.dashboard-dates-narrow {
  display: none;
}

@media (max-width: 767.98px) {
  .dashboard-dates-wide {
    display: none;
  }

  .ant-select.dashboard-dates-narrow {
    display: inline-block;
  }

  .dashboard-range-popup .ant-picker-panels {
    flex-direction: column;
  }
}
```

#### `src/features/dashboard/components/DashboardFilterBar.tsx`

```tsx
import { DatePicker, Flex, Segmented, Select, Typography } from 'antd'
import dayjs from 'dayjs'
import '@/features/dashboard/components/DashboardFilterBar.css'
import {
  DASHBOARD_PERIOD_KEYS,
  DASHBOARD_PERIOD_LABELS,
  formatComparisonCaption,
  type DashboardPeriodKey,
  type DashboardQuery,
  type ResolvedDateWindow,
} from '@/features/dashboard/utils/dashboardPeriod'

interface Props {
  query: DashboardQuery
  window: ResolvedDateWindow
  onChange: (next: DashboardQuery) => void
}

const DATE_FORMAT = 'YYYY-MM-DD'
const PERIOD_OPTIONS = DASHBOARD_PERIOD_KEYS.map((key) => ({
  value: key,
  label: DASHBOARD_PERIOD_LABELS[key],
}))

/** URL-synced dashboard period toggle (Segmented on wide screens, Select on phones) + comparison label. */
export function DashboardFilterBar({ query, window, onChange }: Props) {
  const choosePeriod = (period: DashboardPeriodKey) => {
    if (period === 'custom') {
      onChange({
        period: 'custom',
        dateFrom: query.dateFrom ?? window.dateFrom,
        dateTo: query.dateTo ?? window.dateTo,
      })
      return
    }
    onChange({ period, dateFrom: null, dateTo: null })
  }

  return (
    <Flex vertical gap={6} style={{ marginBottom: 16 }}>
      <Flex wrap gap="small" align="center">
        <div className="dashboard-dates-wide" style={{ maxWidth: '100%', overflowX: 'auto' }}>
          <Segmented<DashboardPeriodKey>
            aria-label="Dashboard period"
            value={query.period}
            options={PERIOD_OPTIONS}
            onChange={choosePeriod}
          />
        </div>
        <Select<DashboardPeriodKey>
          className="dashboard-dates-narrow"
          aria-label="Dashboard period"
          value={query.period}
          options={PERIOD_OPTIONS}
          style={{ width: '100%' }}
          onChange={choosePeriod}
        />
        {query.period === 'custom' && (
          <DatePicker.RangePicker
            aria-label="Custom dashboard date range"
            allowClear={false}
            classNames={{ popup: { root: 'dashboard-range-popup' } }}
            value={[dayjs(query.dateFrom ?? window.dateFrom), dayjs(query.dateTo ?? window.dateTo)]}
            onChange={(dates) => {
              const dateFrom = dates?.[0]?.format(DATE_FORMAT) ?? null
              const dateTo = dates?.[1]?.format(DATE_FORMAT) ?? null
              if (dateFrom && dateTo) {
                onChange({ period: 'custom', dateFrom, dateTo })
              }
            }}
          />
        )}
      </Flex>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {formatComparisonCaption(window)}
      </Typography.Text>
    </Flex>
  )
}
```

#### `src/features/dashboard/components/DashboardFilterBar.test.tsx`

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DashboardFilterBar } from '@/features/dashboard/components/DashboardFilterBar'

const WINDOW = {
  dateFrom: '2026-12-01',
  dateTo: '2026-12-31',
  prevFrom: '2026-10-31',
  prevTo: '2026-11-30',
}

describe('DashboardFilterBar', () => {
  it('renders comparison caption and switches period on click', async () => {
    const onChange = vi.fn()
    render(
      <DashboardFilterBar
        query={{ period: 'this_month', dateFrom: null, dateTo: null }}
        window={WINDOW}
        onChange={onChange}
      />,
    )

    expect(screen.getByText(/Comparing Dec 1, 2026 – Dec 31, 2026/)).toBeInTheDocument()
    await userEvent.click(screen.getByText('This week'))
    expect(onChange).toHaveBeenCalledWith({ period: 'this_week', dateFrom: null, dateTo: null })
  })

  it('shows the custom RangePicker when period is custom', () => {
    render(
      <DashboardFilterBar
        query={{ period: 'custom', dateFrom: '2026-12-01', dateTo: '2026-12-15' }}
        window={WINDOW}
        onChange={vi.fn()}
      />,
    )
    expect(screen.getByPlaceholderText('Start date')).toBeInTheDocument()
  })
})
```

#### `src/features/dashboard/components/DashboardKpiRow.tsx`

```tsx
import { Alert, Card, Col, Row, Skeleton, Statistic, Tag, Typography } from 'antd'
import { Link } from 'react-router'
import { useDashboardKpis } from '@/features/dashboard/hooks/useDashboardKpis'
import { formatPercentDelta } from '@/features/dashboard/utils/dashboardFormat'
import { DASHBOARD_LINKS } from '@/features/dashboard/utils/dashboardLinks'
import type { ResolvedDateWindow } from '@/features/dashboard/utils/dashboardPeriod'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'

interface Props {
  window: ResolvedDateWindow
  timeZone: string
}

interface KpiCardSpec {
  key: string
  title: string
  value: string
  badge: string
  badgeColor?: string
  delta?: { label: string; direction: 'up' | 'down' | 'flat' }
  footer?: string
  to: string
}

function deltaColor(direction: 'up' | 'down' | 'flat'): string | undefined {
  if (direction === 'up') return 'var(--ant-color-success, #0b6b7a)'
  if (direction === 'down') return 'var(--ant-color-error, #b3260b)'
  return undefined
}

/** Top row of 6 KPI cards: 3 period-filtered with previous-period deltas + 3 live snapshots. */
export function DashboardKpiRow({ window, timeZone }: Props) {
  const { data, isLoading, error } = useDashboardKpis(window.dateFrom, window.dateTo, timeZone)

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        title="Could not load dashboard KPIs"
        description={error.message}
        style={{ marginBottom: 16 }}
      />
    )
  }

  if (isLoading || !data) {
    return (
      <Row gutter={[12, 12]} style={{ marginBottom: 24 }}>
        {Array.from({ length: 6 }).map((_, idx) => (
          <Col key={idx} xs={24} sm={12} lg={8} xl={4}>
            <Card size="small">
              <Skeleton active paragraph={{ rows: 1 }} />
            </Card>
          </Col>
        ))}
      </Row>
    )
  }

  const cards: KpiCardSpec[] = [
    {
      key: 'invoiced',
      title: 'Invoiced revenue',
      value: formatCad(data.invoiced_revenue),
      badge: 'Period',
      delta: formatPercentDelta(data.invoiced_revenue, data.prev_invoiced_revenue),
      to: DASHBOARD_LINKS.invoicesList,
    },
    {
      key: 'collected',
      title: 'Cash collected',
      value: formatCad(data.cash_collected),
      badge: 'Period',
      delta: formatPercentDelta(data.cash_collected, data.prev_cash_collected),
      to: DASHBOARD_LINKS.invoicesList,
    },
    {
      key: 'new-clients',
      title: 'New clients',
      value: String(data.new_clients),
      badge: 'Period',
      delta: formatPercentDelta(data.new_clients, data.prev_new_clients),
      to: DASHBOARD_LINKS.clientsList,
    },
    {
      key: 'outstanding',
      title: 'Outstanding receivables',
      value: formatCad(data.outstanding_receivables),
      badge: 'Snapshot',
      badgeColor: 'blue',
      footer: 'Sent & Partially Paid',
      to: DASHBOARD_LINKS.openReceivablesInvoices,
    },
    {
      key: 'overdue',
      title: 'Overdue receivables',
      value: formatCad(data.overdue_receivables),
      badge: 'Snapshot',
      badgeColor: data.overdue_receivables > 0 ? 'red' : 'default',
      footer: 'Past due date',
      to: DASHBOARD_LINKS.openReceivablesInvoices,
    },
    {
      key: 'unbilled',
      title: 'Unbilled revenue',
      value: formatCad(data.unbilled_revenue),
      badge: 'Snapshot',
      badgeColor: data.unbilled_job_count > 0 ? 'orange' : 'default',
      footer: `${String(data.unbilled_job_count)} Done ${data.unbilled_job_count === 1 ? 'job' : 'jobs'}`,
      to: DASHBOARD_LINKS.doneNotInvoicedJobs,
    },
  ]

  return (
    <Row gutter={[12, 12]} style={{ marginBottom: 24 }}>
      {cards.map((card) => (
        <Col key={card.key} xs={24} sm={12} lg={8} xl={4}>
          <Link to={card.to} style={{ display: 'block', height: '100%' }}>
            <Card size="small" hoverable style={{ height: '100%' }}>
              <Statistic
                title={
                  <span style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                    <span>{card.title}</span>
                    <Tag color={card.badgeColor} style={{ marginInlineEnd: 0 }}>
                      {card.badge}
                    </Tag>
                  </span>
                }
                value={card.value}
                styles={{ content: { fontSize: 20, fontWeight: 700 } }}
              />
              {card.delta ? (
                <Typography.Text
                  style={{
                    fontSize: 12,
                    color: deltaColor(card.delta.direction),
                  }}
                >
                  {card.delta.label} vs previous
                </Typography.Text>
              ) : (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {card.footer}
                </Typography.Text>
              )}
            </Card>
          </Link>
        </Col>
      ))}
    </Row>
  )
}
```

#### `src/features/dashboard/components/DashboardKpiRow.test.tsx`

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { DashboardKpiRow } from '@/features/dashboard/components/DashboardKpiRow'

const useDashboardKpis = vi.fn()
vi.mock('@/features/dashboard/hooks/useDashboardKpis', () => ({
  useDashboardKpis: (...args: unknown[]) => useDashboardKpis(...args) as unknown,
}))

const WINDOW = {
  dateFrom: '2026-12-01',
  dateTo: '2026-12-31',
  prevFrom: '2026-10-31',
  prevTo: '2026-11-30',
}

describe('DashboardKpiRow', () => {
  it('renders all 6 KPI cards with formatted totals and drill-down links', () => {
    useDashboardKpis.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        prev_from: '2026-10-31',
        prev_to: '2026-11-30',
        invoiced_revenue: 1500,
        prev_invoiced_revenue: 1000,
        cash_collected: 900,
        prev_cash_collected: 1000,
        new_clients: 4,
        prev_new_clients: 2,
        outstanding_receivables: 600,
        overdue_receivables: 250,
        unbilled_revenue: 400,
        unbilled_job_count: 2,
      },
    })

    render(
      <MemoryRouter>
        <DashboardKpiRow window={WINDOW} timeZone="America/Edmonton" />
      </MemoryRouter>,
    )

    expect(screen.getByText('Invoiced revenue')).toBeInTheDocument()
    expect(screen.getByText('$1,500.00')).toBeInTheDocument()
    expect(screen.getByText('+50% vs previous')).toBeInTheDocument()
    expect(screen.getByText('2 Done jobs')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Unbilled revenue/i })).toHaveAttribute(
      'href',
      expect.stringContaining('payment=no_invoice'),
    )
  })
})
```

#### `src/features/dashboard/components/DashboardWorklists.tsx`

```tsx
import { Alert, Badge, Card, Col, Empty, Flex, Row, Skeleton, Tag, Typography } from 'antd'
import { Link } from 'react-router'
import { useDashboardWorklists } from '@/features/dashboard/hooks/useDashboardWorklists'
import { DASHBOARD_LINKS } from '@/features/dashboard/utils/dashboardLinks'
import { toColorMotif } from '@/shared/color-motif/colorMotif'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import { formatSchedule } from '@/shared/time-zone/timeZone'

interface Props {
  timeZone: string
}

/** 4 live Operations action-queue cards with item links to CleaningJobShow and list drill-downs. */
export function DashboardWorklists({ timeZone }: Props) {
  const { data, isLoading, error } = useDashboardWorklists(timeZone, 5)

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        title="Could not load operations worklists"
        description={error.message}
        style={{ marginBottom: 16 }}
      />
    )
  }

  if (isLoading || !data) {
    return (
      <Row gutter={[12, 12]} style={{ marginBottom: 24 }}>
        {Array.from({ length: 4 }).map((_, idx) => (
          <Col key={idx} xs={24} md={12} xl={6}>
            <Card size="small">
              <Skeleton active paragraph={{ rows: 3 }} />
            </Card>
          </Col>
        ))}
      </Row>
    )
  }

  return (
    <Row gutter={[12, 12]} style={{ marginBottom: 24 }}>
      <Col xs={24} md={12} xl={6}>
        <Card
          size="small"
          title="Understaffed upcoming"
          extra={
            <Flex gap={8} align="center">
              <Badge count={data.understaffed_count} showZero color="#fa8c16" />
              <Link to={DASHBOARD_LINKS.understaffedJobs}>View all</Link>
            </Flex>
          }
          style={{ height: '100%' }}
        >
          {data.understaffed_items.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="All upcoming jobs staffed" />
          ) : (
            <Flex vertical gap={8}>
              {data.understaffed_items.map((item) => (
                <Flex key={item.id} justify="space-between" gap={8} align="baseline">
                  <div style={{ minWidth: 0 }}>
                    <Link to={DASHBOARD_LINKS.cleaningJobShow(item.id)}>
                      <Typography.Text strong ellipsis style={{ display: 'block' }}>
                        {item.client_name}
                      </Typography.Text>
                    </Link>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {formatSchedule(item.schedule, timeZone)}
                    </Typography.Text>
                  </div>
                  <Tag color="orange" style={{ marginInlineEnd: 0 }}>
                    {item.assigned_count}/{item.cleaners_needed}
                  </Tag>
                </Flex>
              ))}
            </Flex>
          )}
        </Card>
      </Col>

      <Col xs={24} md={12} xl={6}>
        <Card
          size="small"
          title="Past jobs not Done"
          extra={
            <Flex gap={8} align="center">
              <Badge count={data.past_not_done_count} showZero color="#cf1322" />
              <Link to={DASHBOARD_LINKS.pastNotDoneJobs}>View all</Link>
            </Flex>
          }
          style={{ height: '100%' }}
        >
          {data.past_not_done_items.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No overdue open jobs" />
          ) : (
            <Flex vertical gap={8}>
              {data.past_not_done_items.map((item) => (
                <Flex key={item.id} justify="space-between" gap={8} align="baseline">
                  <div style={{ minWidth: 0 }}>
                    <Link to={DASHBOARD_LINKS.cleaningJobShow(item.id)}>
                      <Typography.Text strong ellipsis style={{ display: 'block' }}>
                        {item.client_name}
                      </Typography.Text>
                    </Link>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {formatSchedule(item.schedule, timeZone)}
                    </Typography.Text>
                  </div>
                  <Tag color={toColorMotif(item.status_color)} style={{ marginInlineEnd: 0 }}>
                    {item.status_name}
                  </Tag>
                </Flex>
              ))}
            </Flex>
          )}
        </Card>
      </Col>

      <Col xs={24} md={12} xl={6}>
        <Card
          size="small"
          title={`Done, not invoiced (${formatCad(data.done_not_invoiced_total)})`}
          extra={
            <Flex gap={8} align="center">
              <Badge count={data.done_not_invoiced_count} showZero color="#0b6b7a" />
              <Link to={DASHBOARD_LINKS.doneNotInvoicedJobs}>View all</Link>
            </Flex>
          }
          style={{ height: '100%' }}
        >
          {data.done_not_invoiced_items.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="All Done jobs invoiced" />
          ) : (
            <Flex vertical gap={8}>
              {data.done_not_invoiced_items.map((item) => (
                <Flex key={item.id} justify="space-between" gap={8} align="baseline">
                  <div style={{ minWidth: 0 }}>
                    <Link to={DASHBOARD_LINKS.cleaningJobShow(item.id)}>
                      <Typography.Text strong ellipsis style={{ display: 'block' }}>
                        {item.client_name}
                      </Typography.Text>
                    </Link>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {formatSchedule(item.schedule, timeZone)}
                    </Typography.Text>
                  </div>
                  <Typography.Text strong>{formatCad(item.rate)}</Typography.Text>
                </Flex>
              ))}
            </Flex>
          )}
        </Card>
      </Col>

      <Col xs={24} md={12} xl={6}>
        <Card
          size="small"
          title="Cancelled, not rescheduled"
          extra={
            <Flex gap={8} align="center">
              <Badge count={data.cancelled_not_rescheduled_count} showZero color="#cf1322" />
              <Link to={DASHBOARD_LINKS.cancelledJobs}>View all</Link>
            </Flex>
          }
          style={{ height: '100%' }}
        >
          {data.cancelled_not_rescheduled_items.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="No un-rescheduled cancellations"
            />
          ) : (
            <Flex vertical gap={8}>
              {data.cancelled_not_rescheduled_items.map((item) => (
                <Flex key={item.id} justify="space-between" gap={8} align="baseline">
                  <div style={{ minWidth: 0 }}>
                    <Link to={DASHBOARD_LINKS.cleaningJobShow(item.id)}>
                      <Typography.Text strong ellipsis style={{ display: 'block' }}>
                        {item.client_name}
                      </Typography.Text>
                    </Link>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }} ellipsis>
                      {item.cancellation_reason ?? formatSchedule(item.schedule, timeZone)}
                    </Typography.Text>
                  </div>
                  <Typography.Text type="secondary">{formatCad(item.rate)}</Typography.Text>
                </Flex>
              ))}
            </Flex>
          )}
        </Card>
      </Col>
    </Row>
  )
}
```

#### `src/features/dashboard/components/DashboardWorklists.test.tsx`

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { DashboardWorklists } from '@/features/dashboard/components/DashboardWorklists'

const useDashboardWorklists = vi.fn()
vi.mock('@/features/dashboard/hooks/useDashboardWorklists', () => ({
  useDashboardWorklists: (...args: unknown[]) => useDashboardWorklists(...args) as unknown,
}))

describe('DashboardWorklists', () => {
  it('renders all 4 worklist cards with job links and empty fallbacks', () => {
    useDashboardWorklists.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        understaffed_count: 1,
        understaffed_items: [
          {
            id: 'j1',
            schedule: '2026-12-30T16:00:00Z',
            client_name: 'Harbour View',
            assigned_count: 1,
            cleaners_needed: 2,
          },
        ],
        past_not_done_count: 0,
        past_not_done_items: [],
        done_not_invoiced_count: 1,
        done_not_invoiced_total: 240,
        done_not_invoiced_items: [
          { id: 'j2', schedule: '2026-12-20T16:00:00Z', client_name: 'Patel Home', rate: 240 },
        ],
        cancelled_not_rescheduled_count: 1,
        cancelled_not_rescheduled_items: [
          {
            id: 'j3',
            schedule: '2026-12-21T16:00:00Z',
            client_name: 'Granville Suites',
            cancellation_reason: 'Client out of town',
            rate: 180,
          },
        ],
      },
    })

    render(
      <MemoryRouter>
        <DashboardWorklists timeZone="America/Edmonton" />
      </MemoryRouter>,
    )

    expect(screen.getByText('Harbour View')).toBeInTheDocument()
    expect(screen.getByText('1/2')).toBeInTheDocument()
    expect(screen.getByText('No overdue open jobs')).toBeInTheDocument()
    expect(screen.getByText('Done, not invoiced ($240.00)')).toBeInTheDocument()
    expect(screen.getByText('Client out of town')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Harbour View' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j1',
    )
  })
})
```

#### `src/features/dashboard/components/DashboardChartCard.tsx`

```tsx
import { Alert, Card, Empty, Skeleton, Tag, Typography } from 'antd'
import type { ReactNode } from 'react'

interface Props {
  title: string
  subtitle: string
  snapshot?: boolean
  isLoading: boolean
  error: Error | null
  isEmpty: boolean
  emptyText?: string
  children: ReactNode
}

/** Shared wrapper for every dashboard chart: uniform header, snapshot tag, loading, error and empty states. */
export function DashboardChartCard({
  title,
  subtitle,
  snapshot = false,
  isLoading,
  error,
  isEmpty,
  emptyText = 'No data in this period',
  children,
}: Props) {
  return (
    <Card
      size="small"
      title={title}
      extra={snapshot ? <Tag color="blue">Snapshot</Tag> : undefined}
      style={{ height: '100%' }}
    >
      <Typography.Text
        type="secondary"
        style={{ display: 'block', fontSize: 12, marginBottom: 12 }}
      >
        {subtitle}
      </Typography.Text>
      {error ? (
        <Alert type="error" showIcon title="Chart failed to load" description={error.message} />
      ) : isLoading ? (
        <Skeleton active paragraph={{ rows: 5 }} />
      ) : isEmpty ? (
        <div
          style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />
        </div>
      ) : (
        <div style={{ height: 240 }}>{children}</div>
      )}
    </Card>
  )
}
```

#### `src/features/dashboard/components/DashboardPulseCharts.tsx`

```tsx
import { Area, Bar, Column, DualAxes } from '@ant-design/charts'
import { Col, Row } from 'antd'
import { DashboardChartCard } from '@/features/dashboard/components/DashboardChartCard'
import { useDashboardBookedHoursVsCapacity } from '@/features/dashboard/hooks/useDashboardBookedHoursVsCapacity'
import { useDashboardCleanerUtilization } from '@/features/dashboard/hooks/useDashboardCleanerUtilization'
import { useDashboardInvoicedVsCollected } from '@/features/dashboard/hooks/useDashboardInvoicedVsCollected'
import { useDashboardJobsWeekByStatus } from '@/features/dashboard/hooks/useDashboardJobsWeekByStatus'
import { useDashboardReceivablesAging } from '@/features/dashboard/hooks/useDashboardReceivablesAging'
import { useDashboardStatusFunnel } from '@/features/dashboard/hooks/useDashboardStatusFunnel'
import {
  formatMonthDayLabel,
  formatMonthLabel,
  formatShortDayLabel,
  motifHex,
} from '@/features/dashboard/utils/dashboardFormat'
import type { ResolvedDateWindow } from '@/features/dashboard/utils/dashboardPeriod'
import { useResolvedTheme } from '@/shared/theme/useResolvedTheme'

interface Props {
  window: ResolvedDateWindow
  timeZone: string
}

function JobsWeekChart({ timeZone, mode }: { timeZone: string; mode: 'light' | 'dark' }) {
  const { data, isLoading, error } = useDashboardJobsWeekByStatus(timeZone)
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    day: formatShortDayLabel(row.day),
    status: row.status_name,
    jobs: row.job_count,
    motif: row.color_motif,
  }))
  const statuses = Array.from(new Map(chartData.map((r) => [r.status, r.motif])).entries())
  const totalJobs = chartData.reduce((sum, r) => sum + r.jobs, 0)

  return (
    <DashboardChartCard
      title="Jobs this week by status"
      subtitle="Current Monday–Sunday schedule in your time zone"
      snapshot
      isLoading={isLoading}
      error={error}
      isEmpty={totalJobs === 0}
      emptyText="No jobs scheduled this week"
    >
      <Column
        data={chartData}
        xField="day"
        yField="jobs"
        colorField="status"
        stack
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: statuses.map(([name]) => name),
            range: statuses.map(([, motif]) => motifHex(motif, mode)),
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

function InvoicedVsCollectedChart({
  window,
  mode,
}: {
  window: ResolvedDateWindow
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardInvoicedVsCollected(window.dateFrom, window.dateTo)
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const rows = data ?? []
  const chartData = rows.flatMap((row) => {
    const month = formatMonthLabel(row.month_start)
    return [
      { month, kind: 'Invoiced', amount: row.invoiced_amount },
      { month, kind: 'Collected', amount: row.collected_amount },
    ]
  })
  const hasAny = rows.some((r) => r.invoiced_amount > 0 || r.collected_amount > 0)

  return (
    <DashboardChartCard
      title="Invoiced vs collected per month"
      subtitle="Pre-tax invoiced subtotal vs cash payments received"
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
    >
      <Column
        data={chartData}
        xField="month"
        yField="amount"
        colorField="kind"
        group
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: ['Invoiced', 'Collected'],
            range: ['#b61f47', mode === 'dark' ? '#3fb8c9' : '#0b6b7a'],
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

function BookedHoursChart({ timeZone, mode }: { timeZone: string; mode: 'light' | 'dark' }) {
  const { data, isLoading, error } = useDashboardBookedHoursVsCapacity(timeZone)
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    day: formatMonthDayLabel(row.day),
    booked: row.booked_hours,
    capacity: row.capacity_hours,
  }))
  const hasAny = chartData.some((r) => r.booked > 0 || r.capacity > 0)

  return (
    <DashboardChartCard
      title="Booked hours vs capacity (next 14 days)"
      subtitle="Cleaner-hours booked per day vs daily average of weekly capacity"
      snapshot
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
    >
      {chartData.every((r) => r.capacity === 0) ? (
        <Area
          data={chartData}
          xField="day"
          yField="booked"
          shapeField="smooth"
          height={240}
          theme={theme}
        />
      ) : (
        <DualAxes
          data={chartData}
          xField="day"
          height={240}
          theme={theme}
          children={[
            {
              type: 'area',
              yField: 'booked',
              shapeField: 'smooth',
              style: { fillOpacity: 0.25, stroke: '#b61f47', fill: '#b61f47' },
            },
            {
              type: 'line',
              yField: 'capacity',
              style: {
                stroke: mode === 'dark' ? '#3fb8c9' : '#0b6b7a',
                lineWidth: 2,
                lineDash: [5, 4],
              },
            },
          ]}
        />
      )}
    </DashboardChartCard>
  )
}

function ReceivablesAgingChart({ timeZone, mode }: { timeZone: string; mode: 'light' | 'dark' }) {
  const { data, isLoading, error } = useDashboardReceivablesAging(timeZone)
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    bucket: row.bucket,
    amount: row.amount,
  }))
  const hasAny = chartData.some((r) => r.amount > 0)

  return (
    <DashboardChartCard
      title="Receivables aging"
      subtitle="Open Sent & Partially Paid balances by days overdue"
      snapshot
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
      emptyText="No open receivables"
    >
      <Column
        data={chartData}
        xField="bucket"
        yField="amount"
        colorField="bucket"
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: ['Not due', '0–30 days', '31–60 days', '61–90 days', '90+ days'],
            range: [
              mode === 'dark' ? '#3fb8c9' : '#0b6b7a',
              '#faad14',
              '#fa8c16',
              '#cf1322',
              '#820014',
            ],
          },
        }}
        legend={false}
      />
    </DashboardChartCard>
  )
}

function CleanerUtilizationChart({
  window,
  timeZone,
  mode,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardCleanerUtilization(
    window.dateFrom,
    window.dateTo,
    timeZone,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? [])
    .filter((row) => row.utilization_percent !== null || row.booked_hours > 0)
    .map((row) => {
      const pct = row.utilization_percent ?? 0
      return {
        cleaner: row.cleaner_name,
        utilization: pct,
        band: pct > 100 ? 'Over 100%' : pct >= 85 ? '85–100%' : 'Normal',
      }
    })

  return (
    <DashboardChartCard
      title="Cleaner utilisation"
      subtitle="Booked hours as % of period capacity (over 100% highlighted red)"
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
    >
      <Bar
        data={chartData}
        xField="cleaner"
        yField="utilization"
        colorField="band"
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: ['Normal', '85–100%', 'Over 100%'],
            range: [
              mode === 'dark' ? '#3fb8c9' : '#0b6b7a',
              '#fa8c16',
              mode === 'dark' ? '#ff4d4f' : '#cf1322',
            ],
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

function StatusFunnelChart({
  window,
  timeZone,
  mode,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardStatusFunnel(
    window.dateFrom,
    window.dateTo,
    timeZone,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    status: row.status_name,
    jobs: row.job_count,
    motif: row.color_motif,
  }))
  const hasAny = chartData.some((r) => r.jobs > 0)

  return (
    <DashboardChartCard
      title="Status funnel"
      subtitle="Distinct jobs reaching each status in the period"
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
    >
      <Bar
        data={chartData}
        xField="status"
        yField="jobs"
        colorField="status"
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: chartData.map((r) => r.status),
            range: chartData.map((r) => motifHex(r.motif, mode)),
          },
        }}
        legend={false}
      />
    </DashboardChartCard>
  )
}

/** Renders the 6 wide pulse, cash flow, capacity, and team charts in balanced 2-column rows. */
export function DashboardPulseCharts({ window, timeZone }: Props) {
  const mode = useResolvedTheme()

  return (
    <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
      <Col xs={24} lg={12}>
        <JobsWeekChart timeZone={timeZone} mode={mode} />
      </Col>
      <Col xs={24} lg={12}>
        <InvoicedVsCollectedChart window={window} mode={mode} />
      </Col>
      <Col xs={24} lg={12}>
        <BookedHoursChart timeZone={timeZone} mode={mode} />
      </Col>
      <Col xs={24} lg={12}>
        <ReceivablesAgingChart timeZone={timeZone} mode={mode} />
      </Col>
      <Col xs={24} lg={12}>
        <CleanerUtilizationChart window={window} timeZone={timeZone} mode={mode} />
      </Col>
      <Col xs={24} lg={12}>
        <StatusFunnelChart window={window} timeZone={timeZone} mode={mode} />
      </Col>
    </Row>
  )
}
```

#### `src/features/dashboard/components/DashboardPulseCharts.test.tsx`

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DashboardPulseCharts } from '@/features/dashboard/components/DashboardPulseCharts'

vi.mock('@ant-design/charts', () => ({
  Column: (p: { xField: string }) => <div data-testid="chart-column" data-x={p.xField} />,
  Bar: (p: { xField: string }) => <div data-testid="chart-bar" data-x={p.xField} />,
  Area: (p: { xField: string }) => <div data-testid="chart-area" data-x={p.xField} />,
  DualAxes: (p: { xField: string }) => <div data-testid="chart-dual" data-x={p.xField} />,
}))
vi.mock('@/shared/theme/useResolvedTheme', () => ({ useResolvedTheme: () => 'light' }))
vi.mock('@/features/dashboard/hooks/useDashboardJobsWeekByStatus', () => ({
  useDashboardJobsWeekByStatus: () => ({
    isLoading: false,
    error: null,
    data: [
      {
        day: '2026-12-28',
        status_id: 's1',
        status_name: 'Booked',
        color_motif: 'blue',
        sort_order: 1,
        job_count: 2,
      },
    ],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardInvoicedVsCollected', () => ({
  useDashboardInvoicedVsCollected: () => ({
    isLoading: false,
    error: null,
    data: [{ month_start: '2026-12-01', invoiced_amount: 1000, collected_amount: 800 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardBookedHoursVsCapacity', () => ({
  useDashboardBookedHoursVsCapacity: () => ({
    isLoading: false,
    error: null,
    data: [{ day: '2026-12-29', booked_hours: 12, capacity_hours: 40 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardReceivablesAging', () => ({
  useDashboardReceivablesAging: () => ({
    isLoading: false,
    error: null,
    data: [{ bucket: 'Not due', sort_order: 1, amount: 400, invoice_count: 1 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardCleanerUtilization', () => ({
  useDashboardCleanerUtilization: () => ({
    isLoading: false,
    error: null,
    data: [
      {
        cleaner_id: 'c1',
        cleaner_name: 'Aimee Calloway',
        booked_hours: 45,
        capacity_hours: 40,
        utilization_percent: 112.5,
      },
    ],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardStatusFunnel', () => ({
  useDashboardStatusFunnel: () => ({
    isLoading: false,
    error: null,
    data: [
      {
        status_id: 's1',
        status_name: 'Booked',
        color_motif: 'blue',
        sort_order: 1,
        job_count: 10,
      },
    ],
  }),
}))

const WINDOW = {
  dateFrom: '2026-12-01',
  dateTo: '2026-12-31',
  prevFrom: '2026-10-31',
  prevTo: '2026-11-30',
}

describe('DashboardPulseCharts', () => {
  it('renders all 6 wide pulse and capacity charts', () => {
    render(<DashboardPulseCharts window={WINDOW} timeZone="America/Edmonton" />)

    expect(screen.getByText('Jobs this week by status')).toBeInTheDocument()
    expect(screen.getByText('Invoiced vs collected per month')).toBeInTheDocument()
    expect(screen.getByText('Booked hours vs capacity (next 14 days)')).toBeInTheDocument()
    expect(screen.getByText('Receivables aging')).toBeInTheDocument()
    expect(screen.getByText('Cleaner utilisation')).toBeInTheDocument()
    expect(screen.getByText('Status funnel')).toBeInTheDocument()
  })
})
```

#### `src/features/dashboard/components/DashboardBreakdownCharts.tsx`

```tsx
import { Column, DualAxes, Line, Pie } from '@ant-design/charts'
import { Col, Collapse, Row } from 'antd'
import { useState } from 'react'
import { DashboardChartCard } from '@/features/dashboard/components/DashboardChartCard'
import { useDashboardCancellationsByMonth } from '@/features/dashboard/hooks/useDashboardCancellationsByMonth'
import { useDashboardDaysToPayAndInvoice } from '@/features/dashboard/hooks/useDashboardDaysToPayAndInvoice'
import { useDashboardJobsByCleaningType } from '@/features/dashboard/hooks/useDashboardJobsByCleaningType'
import { useDashboardLostVsSavedRevenue } from '@/features/dashboard/hooks/useDashboardLostVsSavedRevenue'
import { useDashboardNewClientsByMonth } from '@/features/dashboard/hooks/useDashboardNewClientsByMonth'
import { useDashboardNewVsReturningRevenue } from '@/features/dashboard/hooks/useDashboardNewVsReturningRevenue'
import { useDashboardPaymentMethodMix } from '@/features/dashboard/hooks/useDashboardPaymentMethodMix'
import { useDashboardRecurringVsOneOff } from '@/features/dashboard/hooks/useDashboardRecurringVsOneOff'
import { useDashboardRevenueByCleaningType } from '@/features/dashboard/hooks/useDashboardRevenueByCleaningType'
import { useDashboardRevenueByCompany } from '@/features/dashboard/hooks/useDashboardRevenueByCompany'
import { formatMonthLabel, motifHex } from '@/features/dashboard/utils/dashboardFormat'
import type { ResolvedDateWindow } from '@/features/dashboard/utils/dashboardPeriod'
import { useResolvedTheme } from '@/shared/theme/useResolvedTheme'

interface Props {
  window: ResolvedDateWindow
  timeZone: string
}

function RevenueByCompanyChart({
  window,
  mode,
}: {
  window: ResolvedDateWindow
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardRevenueByCompany(window.dateFrom, window.dateTo)
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    company: row.company_name,
    revenue: row.revenue,
    motif: row.color_motif,
  }))

  return (
    <DashboardChartCard
      title="Revenue by bill-to company"
      subtitle="Invoiced subtotal across parent companies and direct clients"
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
    >
      <Pie
        data={chartData}
        angleField="revenue"
        colorField="company"
        innerRadius={0.6}
        radius={0.85}
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: chartData.map((r) => r.company),
            range: chartData.map((r) => motifHex(r.motif, mode)),
          },
        }}
        legend={{ color: { position: 'right' } }}
      />
    </DashboardChartCard>
  )
}

function RevenueByCleaningTypeChart({
  window,
  timeZone,
  mode,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardRevenueByCleaningType(
    window.dateFrom,
    window.dateTo,
    timeZone,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    type: row.type_name,
    revenue: row.revenue,
    motif: row.color_motif,
  }))

  return (
    <DashboardChartCard
      title="Revenue by cleaning type"
      subtitle="Active job rates split evenly across each job's cleaning types"
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
    >
      <Pie
        data={chartData}
        angleField="revenue"
        colorField="type"
        innerRadius={0.6}
        radius={0.85}
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: chartData.map((r) => r.type),
            range: chartData.map((r) => motifHex(r.motif, mode)),
          },
        }}
        legend={{ color: { position: 'right' } }}
      />
    </DashboardChartCard>
  )
}

function PaymentMethodMixChart({
  window,
  mode,
}: {
  window: ResolvedDateWindow
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardPaymentMethodMix(window.dateFrom, window.dateTo)
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    method: row.payment_method,
    amount: row.amount,
  }))

  return (
    <DashboardChartCard
      title="Payment method mix"
      subtitle="Cash collected by payment method"
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
    >
      <Pie
        data={chartData}
        angleField="amount"
        colorField="method"
        innerRadius={0.6}
        radius={0.85}
        height={240}
        theme={theme}
        legend={{ color: { position: 'right' } }}
      />
    </DashboardChartCard>
  )
}

function JobsByTypeChart({
  window,
  timeZone,
  mode,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardJobsByCleaningType(
    window.dateFrom,
    window.dateTo,
    timeZone,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    type: row.type_name,
    jobs: row.job_count,
    motif: row.color_motif,
  }))

  return (
    <DashboardChartCard
      title="Jobs by cleaning type"
      subtitle="Active jobs scheduled in period (multi-type jobs count per type)"
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
    >
      <Pie
        data={chartData}
        angleField="jobs"
        colorField="type"
        innerRadius={0.6}
        radius={0.85}
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: chartData.map((r) => r.type),
            range: chartData.map((r) => motifHex(r.motif, mode)),
          },
        }}
        legend={{ color: { position: 'right' } }}
      />
    </DashboardChartCard>
  )
}

function RecurringVsOneOffChart({
  window,
  timeZone,
  mode,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardRecurringVsOneOff(
    window.dateFrom,
    window.dateTo,
    timeZone,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const chartData = (data ?? []).map((row) => ({
    category: row.category,
    jobs: row.job_count,
    motif: row.color_motif,
  }))

  return (
    <DashboardChartCard
      title="Recurring vs one-off jobs"
      subtitle="Active jobs by recurrence cadence"
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
    >
      <Pie
        data={chartData}
        angleField="jobs"
        colorField="category"
        innerRadius={0.6}
        radius={0.85}
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: chartData.map((r) => r.category),
            range: chartData.map((r) => motifHex(r.motif, mode)),
          },
        }}
        legend={{ color: { position: 'right' } }}
      />
    </DashboardChartCard>
  )
}

function NewClientsChart({
  window,
  timeZone,
  mode,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardNewClientsByMonth(
    window.dateFrom,
    window.dateTo,
    timeZone,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const rows = data ?? []
  const chartData = rows.map((row) => ({
    month: formatMonthLabel(row.month_start),
    company: row.company_name,
    clients: row.client_count,
    motif: row.color_motif,
  }))
  const companies = Array.from(new Map(chartData.map((r) => [r.company, r.motif])).entries())
  const hasAny = rows.some((r) => r.client_count > 0)

  return (
    <DashboardChartCard
      title="New clients per month"
      subtitle="New client accounts created, by company"
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
    >
      <Column
        data={chartData}
        xField="month"
        yField="clients"
        colorField="company"
        stack
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: companies.map(([name]) => name),
            range: companies.map(([, motif]) => motifHex(motif, mode)),
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

function NewVsReturningChart({
  window,
  timeZone,
  mode,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardNewVsReturningRevenue(
    window.dateFrom,
    window.dateTo,
    timeZone,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const rows = data ?? []
  const chartData = rows.map((row) => ({
    month: formatMonthLabel(row.month_start),
    segment: row.segment,
    revenue: row.revenue,
  }))
  const hasAny = rows.some((r) => r.revenue > 0)

  return (
    <DashboardChartCard
      title="Revenue from new vs returning clients"
      subtitle="Clients created in the same month as the invoice vs returning/company accounts"
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
    >
      <Column
        data={chartData}
        xField="month"
        yField="revenue"
        colorField="segment"
        stack
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: ['Returning', 'New'],
            range: [mode === 'dark' ? '#3fb8c9' : '#0b6b7a', '#faad14'],
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

function DaysToPayAndInvoiceChart({
  window,
  timeZone,
  mode,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardDaysToPayAndInvoice(
    window.dateFrom,
    window.dateTo,
    timeZone,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const rows = data ?? []
  const chartData = rows.flatMap((row) => {
    const month = formatMonthLabel(row.month_start)
    const points: { month: string; metric: string; days: number }[] = []
    if (row.avg_days_to_pay !== null) {
      points.push({ month, metric: 'Days to pay (Sent → Paid)', days: row.avg_days_to_pay })
    }
    if (row.avg_days_to_invoice !== null) {
      points.push({ month, metric: 'Days to invoice (Done → Sent)', days: row.avg_days_to_invoice })
    }
    return points
  })

  return (
    <DashboardChartCard
      title="Days to pay and days to invoice"
      subtitle="Average turnaround from status history (skips pre-history rows)"
      isLoading={isLoading}
      error={error}
      isEmpty={chartData.length === 0}
    >
      <Line
        data={chartData}
        xField="month"
        yField="days"
        colorField="metric"
        shapeField="smooth"
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: ['Days to pay (Sent → Paid)', 'Days to invoice (Done → Sent)'],
            range: ['#b61f47', mode === 'dark' ? '#3fb8c9' : '#0b6b7a'],
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

function CancellationsChart({
  window,
  timeZone,
  mode,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
}) {
  const { data, isLoading, error } = useDashboardCancellationsByMonth(
    window.dateFrom,
    window.dateTo,
    timeZone,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const rows = data ?? []
  const barData = rows.flatMap((row) => {
    const month = formatMonthLabel(row.month_start)
    return [
      { month, outcome: 'Rescheduled', count: row.rescheduled_count },
      { month, outcome: 'Not rescheduled', count: row.not_rescheduled_count },
    ]
  })
  const lineData = rows.map((row) => ({
    month: formatMonthLabel(row.month_start),
    rate: row.cancellation_rate,
  }))
  const hasAny = rows.some(
    (r) => r.rescheduled_count > 0 || r.not_rescheduled_count > 0 || r.cancellation_rate > 0,
  )

  return (
    <DashboardChartCard
      title="Cancellations per month"
      subtitle="Rescheduled vs lost cancellations, with cancellation rate (%)"
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
      emptyText="No cancellations in this period"
    >
      <DualAxes
        xField="month"
        height={240}
        theme={theme}
        children={[
          {
            data: barData,
            type: 'interval',
            yField: 'count',
            colorField: 'outcome',
            stack: true,
            scale: {
              color: {
                domain: ['Rescheduled', 'Not rescheduled'],
                range: [
                  mode === 'dark' ? '#3fb8c9' : '#0b6b7a',
                  mode === 'dark' ? '#ff4d4f' : '#cf1322',
                ],
              },
            },
          },
          {
            data: lineData,
            type: 'line',
            yField: 'rate',
            shapeField: 'smooth',
            axis: { y: { position: 'right', title: 'Rate %' } },
            style: { stroke: '#b61f47', lineWidth: 2 },
          },
        ]}
      />
    </DashboardChartCard>
  )
}

function LostVsSavedRevenueChart({
  window,
  timeZone,
  mode,
  enabled,
}: {
  window: ResolvedDateWindow
  timeZone: string
  mode: 'light' | 'dark'
  enabled: boolean
}) {
  const { data, isLoading, error } = useDashboardLostVsSavedRevenue(
    window.dateFrom,
    window.dateTo,
    timeZone,
    enabled,
  )
  const theme = mode === 'dark' ? 'classicDark' : 'classic'
  const rows = data ?? []
  const chartData = rows.flatMap((row) => {
    const month = formatMonthLabel(row.month_start)
    return [
      { month, outcome: 'Saved (rescheduled)', revenue: row.saved_revenue },
      { month, outcome: 'Lost', revenue: row.lost_revenue },
    ]
  })
  const hasAny = rows.some((r) => r.saved_revenue > 0 || r.lost_revenue > 0)

  return (
    <DashboardChartCard
      title="Lost vs saved revenue from cancellations"
      subtitle="Cancelled job rates split into rescheduled (saved) vs not rescheduled (lost)"
      isLoading={isLoading}
      error={error}
      isEmpty={!hasAny}
      emptyText="No cancelled revenue in this period"
    >
      <Column
        data={chartData}
        xField="month"
        yField="revenue"
        colorField="outcome"
        stack
        height={240}
        theme={theme}
        scale={{
          color: {
            domain: ['Saved (rescheduled)', 'Lost'],
            range: [
              mode === 'dark' ? '#3fb8c9' : '#0b6b7a',
              mode === 'dark' ? '#ff4d4f' : '#cf1322',
            ],
          },
        }}
        legend={{ color: { position: 'top' } }}
      />
    </DashboardChartCard>
  )
}

/** Renders the 9 breakdown & trend charts in balanced 3-column rows plus optional cancellation revenue. */
export function DashboardBreakdownCharts({ window, timeZone }: Props) {
  const mode = useResolvedTheme()
  const [showOptional, setShowOptional] = useState(false)

  return (
    <>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} lg={8}>
          <RevenueByCompanyChart window={window} mode={mode} />
        </Col>
        <Col xs={24} lg={8}>
          <RevenueByCleaningTypeChart window={window} timeZone={timeZone} mode={mode} />
        </Col>
        <Col xs={24} lg={8}>
          <PaymentMethodMixChart window={window} mode={mode} />
        </Col>
        <Col xs={24} lg={8}>
          <JobsByTypeChart window={window} timeZone={timeZone} mode={mode} />
        </Col>
        <Col xs={24} lg={8}>
          <RecurringVsOneOffChart window={window} timeZone={timeZone} mode={mode} />
        </Col>
        <Col xs={24} lg={8}>
          <NewClientsChart window={window} timeZone={timeZone} mode={mode} />
        </Col>
        <Col xs={24} lg={8}>
          <NewVsReturningChart window={window} timeZone={timeZone} mode={mode} />
        </Col>
        <Col xs={24} lg={8}>
          <DaysToPayAndInvoiceChart window={window} timeZone={timeZone} mode={mode} />
        </Col>
        <Col xs={24} lg={8}>
          <CancellationsChart window={window} timeZone={timeZone} mode={mode} />
        </Col>
      </Row>
      <Collapse
        activeKey={showOptional ? ['lost-saved'] : []}
        onChange={(keys) => {
          setShowOptional(keys.includes('lost-saved'))
        }}
        items={[
          {
            key: 'lost-saved',
            label: 'Additional insights: Lost vs saved revenue from cancellations',
            children: (
              <LostVsSavedRevenueChart
                window={window}
                timeZone={timeZone}
                mode={mode}
                enabled={showOptional}
              />
            ),
          },
        ]}
      />
    </>
  )
}
```

#### `src/features/dashboard/components/DashboardBreakdownCharts.test.tsx`

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DashboardBreakdownCharts } from '@/features/dashboard/components/DashboardBreakdownCharts'

vi.mock('@ant-design/charts', () => ({
  Column: (p: { xField: string }) => <div data-testid="chart-column" data-x={p.xField} />,
  Line: (p: { xField: string }) => <div data-testid="chart-line" data-x={p.xField} />,
  Pie: (p: { angleField: string }) => <div data-testid="chart-pie" data-angle={p.angleField} />,
  DualAxes: (p: { xField: string }) => <div data-testid="chart-dual" data-x={p.xField} />,
}))
vi.mock('@/shared/theme/useResolvedTheme', () => ({ useResolvedTheme: () => 'light' }))
vi.mock('@/features/dashboard/hooks/useDashboardRevenueByCompany', () => ({
  useDashboardRevenueByCompany: () => ({
    isLoading: false,
    error: null,
    data: [
      { company_id: null, company_name: 'Direct clients', color_motif: 'default', revenue: 500 },
    ],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardRevenueByCleaningType', () => ({
  useDashboardRevenueByCleaningType: () => ({
    isLoading: false,
    error: null,
    data: [{ cleaning_type_id: 't1', type_name: 'Deep', color_motif: 'purple', revenue: 300 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardPaymentMethodMix', () => ({
  useDashboardPaymentMethodMix: () => ({
    isLoading: false,
    error: null,
    data: [{ payment_method: 'E-transfer', amount: 800, payment_count: 2 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardJobsByCleaningType', () => ({
  useDashboardJobsByCleaningType: () => ({
    isLoading: false,
    error: null,
    data: [{ cleaning_type_id: 't1', type_name: 'Regular', color_motif: 'lime', job_count: 8 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardRecurringVsOneOff', () => ({
  useDashboardRecurringVsOneOff: () => ({
    isLoading: false,
    error: null,
    data: [{ category: 'Weekly', color_motif: 'blue', sort_order: 1, job_count: 6 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardNewClientsByMonth', () => ({
  useDashboardNewClientsByMonth: () => ({
    isLoading: false,
    error: null,
    data: [
      {
        month_start: '2026-12-01',
        company_id: 'b1',
        company_name: 'The Tidy Team',
        color_motif: 'red',
        client_count: 2,
      },
    ],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardNewVsReturningRevenue', () => ({
  useDashboardNewVsReturningRevenue: () => ({
    isLoading: false,
    error: null,
    data: [{ month_start: '2026-12-01', segment: 'New', revenue: 400 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardDaysToPayAndInvoice', () => ({
  useDashboardDaysToPayAndInvoice: () => ({
    isLoading: false,
    error: null,
    data: [{ month_start: '2026-12-01', avg_days_to_pay: 4, avg_days_to_invoice: 2 }],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardCancellationsByMonth', () => ({
  useDashboardCancellationsByMonth: () => ({
    isLoading: false,
    error: null,
    data: [
      {
        month_start: '2026-12-01',
        rescheduled_count: 1,
        not_rescheduled_count: 1,
        cancellation_rate: 5.5,
      },
    ],
  }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardLostVsSavedRevenue', () => ({
  useDashboardLostVsSavedRevenue: () => ({
    isLoading: false,
    error: null,
    data: [{ month_start: '2026-12-01', saved_revenue: 150, lost_revenue: 0 }],
  }),
}))

const WINDOW = {
  dateFrom: '2026-12-01',
  dateTo: '2026-12-31',
  prevFrom: '2026-10-31',
  prevTo: '2026-11-30',
}

describe('DashboardBreakdownCharts', () => {
  it('renders all 9 breakdown & trend charts and expands optional lost vs saved chart', async () => {
    render(<DashboardBreakdownCharts window={WINDOW} timeZone="America/Edmonton" />)

    expect(screen.getByText('Revenue by bill-to company')).toBeInTheDocument()
    expect(screen.getByText('Revenue by cleaning type')).toBeInTheDocument()
    expect(screen.getByText('Payment method mix')).toBeInTheDocument()
    expect(screen.getByText('Jobs by cleaning type')).toBeInTheDocument()
    expect(screen.getByText('Recurring vs one-off jobs')).toBeInTheDocument()
    expect(screen.getByText('New clients per month')).toBeInTheDocument()
    expect(screen.getByText('Revenue from new vs returning clients')).toBeInTheDocument()
    expect(screen.getByText('Days to pay and days to invoice')).toBeInTheDocument()
    expect(screen.getByText('Cancellations per month')).toBeInTheDocument()

    await userEvent.click(
      screen.getByText('Additional insights: Lost vs saved revenue from cancellations'),
    )
    expect(screen.getByText('Lost vs saved revenue from cancellations')).toBeInTheDocument()
  })
})
```

- **Gate:** `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm test -- src/features/dashboard/components`
  - **Expect:** All 5 component test files under `src/features/dashboard/components/` pass.

### Step 9: Update `DashboardPage.tsx`, add `DashboardPage.test.tsx` and `routes.test.tsx`

#### Replace `src/features/dashboard/pages/DashboardPage.tsx`

```tsx
import { useGetIdentity } from '@refinedev/core'
import { Flex, Typography } from 'antd'
import { DashboardBreakdownCharts } from '@/features/dashboard/components/DashboardBreakdownCharts'
import { DashboardFilterBar } from '@/features/dashboard/components/DashboardFilterBar'
import { DashboardKpiRow } from '@/features/dashboard/components/DashboardKpiRow'
import { DashboardPulseCharts } from '@/features/dashboard/components/DashboardPulseCharts'
import { DashboardWorklists } from '@/features/dashboard/components/DashboardWorklists'
import { useDashboardUrlQuery } from '@/features/dashboard/hooks/useDashboardUrlQuery'

interface Identity {
  name?: string
}

export function DashboardPage() {
  const { data: identity } = useGetIdentity<Identity>()
  const { query, window, timeZone, setQuery } = useDashboardUrlQuery()

  return (
    <div>
      <Flex justify="space-between" align="baseline" wrap gap={8} style={{ marginBottom: 16 }}>
        <div>
          <Typography.Title level={3} style={{ margin: 0 }}>
            Dashboard
          </Typography.Title>
          <Typography.Text type="secondary">
            Welcome{identity?.name ? `, ${identity.name}` : ''}
          </Typography.Text>
        </div>
      </Flex>

      <DashboardFilterBar query={query} window={window} onChange={setQuery} />
      <DashboardKpiRow window={window} timeZone={timeZone} />
      <DashboardWorklists timeZone={timeZone} />
      <DashboardPulseCharts window={window} timeZone={timeZone} />
      <DashboardBreakdownCharts window={window} timeZone={timeZone} />
    </div>
  )
}
```

#### Create `src/features/dashboard/pages/DashboardPage.test.tsx`

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage'

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => ({ data: { name: 'Carol Admin' } }),
}))
vi.mock('@/features/dashboard/hooks/useDashboardUrlQuery', () => ({
  useDashboardUrlQuery: () => ({
    query: { period: 'this_month', dateFrom: null, dateTo: null },
    window: {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      prevFrom: '2026-10-31',
      prevTo: '2026-11-30',
    },
    timeZone: 'America/Edmonton',
    setQuery: vi.fn(),
  }),
}))
vi.mock('@/features/dashboard/components/DashboardKpiRow', () => ({
  DashboardKpiRow: () => <div data-testid="kpi-row" />,
}))
vi.mock('@/features/dashboard/components/DashboardWorklists', () => ({
  DashboardWorklists: () => <div data-testid="worklists" />,
}))
vi.mock('@/features/dashboard/components/DashboardPulseCharts', () => ({
  DashboardPulseCharts: () => <div data-testid="pulse-charts" />,
}))
vi.mock('@/features/dashboard/components/DashboardBreakdownCharts', () => ({
  DashboardBreakdownCharts: () => <div data-testid="breakdown-charts" />,
}))

describe('DashboardPage', () => {
  it('renders one unified dashboard with period filter, KPIs, worklists and charts', () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByText('Welcome, Carol Admin')).toBeInTheDocument()
    expect(screen.getByTestId('kpi-row')).toBeInTheDocument()
    expect(screen.getByTestId('worklists')).toBeInTheDocument()
    expect(screen.getByTestId('pulse-charts')).toBeInTheDocument()
    expect(screen.getByTestId('breakdown-charts')).toBeInTheDocument()
  })
})
```

#### Create `src/features/dashboard/routes.test.tsx`

```tsx
import { render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { MemoryRouter, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { dashboardFeature } from '@/features/dashboard/routes'

vi.mock('@/features/dashboard/pages/DashboardPage', () => ({
  DashboardPage: () => <h1>Dashboard screen</h1>,
}))

describe('dashboard routes', () => {
  it('declares the dashboard resource and mounts DashboardPage at /', async () => {
    expect(dashboardFeature.resource).toMatchObject({
      name: 'dashboard',
      list: '/',
      meta: { label: 'Dashboard' },
    })

    render(
      <MemoryRouter initialEntries={['/']}>
        <Suspense fallback={null}>
          <Routes>{dashboardFeature.routes}</Routes>
        </Suspense>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Dashboard screen' })).toBeInTheDocument()
  })
})
```

- **Gate:** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm test`
  - **Expect:** ESLint passes with zero errors, `tsc -b` passes with zero errors, and all Vitest tests pass without `.env.local`.

---

## Phase 3: E2E, Docs & Architecture Decision (`T3C-B131`, `T3C-F131`)

### Step 10: Add Playwright E2E spec `e2e/dashboard.spec.ts`

Create `e2e/dashboard.spec.ts` with the exact content below:

```ts
import { expect, test } from '@playwright/test'
import { AUTH } from './constants'

test.use({ storageState: AUTH.user })

test.describe('Dashboard', () => {
  test('renders KPIs, worklists and charts for User role, and keeps period in URL', async ({
    page,
  }) => {
    await page.goto('/')

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
    await expect(page.getByText(/Welcome/i)).toBeVisible()

    // 6 KPI cards and 4 Operations worklists render
    await expect(page.getByText('Invoiced revenue')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Cash collected')).toBeVisible()
    await expect(page.getByText('Outstanding receivables')).toBeVisible()
    await expect(page.getByText('Understaffed upcoming')).toBeVisible()

    // @ant-design/charts canvases render on the unified dashboard
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 15_000 })

    // Changing the period updates the URL and survives a page reload
    await page.locator('.dashboard-dates-wide').getByText('Last 3 months').click()
    await expect(page).toHaveURL(/period=last_3_months/)
    await page.reload()
    await expect(page).toHaveURL(/period=last_3_months/)

    // Clicking a worklist drill-down navigates to Cleaning Jobs with status filter active
    await page.getByRole('link', { name: 'View all' }).first().click()
    await expect(page).toHaveURL(/\/cleaning-jobs\?status=/)
  })
})
```

- **Gate:** `pnpm test:e2e -- e2e/dashboard.spec.ts`
  - **Expect:** `e2e/dashboard.spec.ts` passes against the local Supabase stack and Vite preview/dev server.

### Step 11: Update user docs summary and add ADR `docs/architecture/0029-Dashboard-Metrics.md`

1. Edit `docs-site/src/content/docs/index.md`:
   - Find:
     ```markdown
     | **Dashboard** | Welcome home screen | [Roles & Permissions](/getting-started/roles-and-permissions/) |
     ```
   - Replace with:
     ```markdown
     | **Dashboard** | Operations worklists, KPIs, and revenue charts | [Roles & Permissions](/getting-started/roles-and-permissions/) |
     ```

2. Create `docs/architecture/0029-Dashboard-Metrics.md` with the exact content below:

```markdown
# 0029 Dashboard metrics, per-chart RPCs, and `@ant-design/charts`

- Ticket: T3C-B131 (backend), T3C-F131 (frontend)
- Plans: `.agents/plans/T3C-F100-Dashboard-Metrics-Research.md`, `.agents/plans/T3C-B131-F131-Dashboard.md`
- Date: 2026-12-29
- Status: implemented
- Builds on: [0001 Role-based access](0001-Role-Based-Access.md), [0005 Preferred time zone](0005-Preferred-Time-Zone.md), [0014 List state in the URL](0014-List-State-In-URL.md), [0023 Route code splitting](0023-Route-Code-Splitting.md), [0026 Invoice payments](0026-Invoice-Payments.md), [0027 Status updates and lifecycle stepper](0027-Cleaning-Job-And-Invoice-Status-Updates.md), [0028 Cancelled status and reschedule](0028-Cancelled-Cleaning-Job-And-Reschedule.md)

## Decisions

1. **Separate `security invoker` RPC per chart (18 RPCs in `0104_dashboard_rpcs.sql`):**
   - `get_dashboard_kpis`, `get_dashboard_worklists`, 7 scheduling/capacity/cancellations chart RPCs, and 9 revenue/receivables/client-growth chart RPCs each execute independently in parallel via React Query, keeping RLS (`has_permission`) intact and preventing period changes from re-querying live snapshot widgets (`jobs_week_by_status`, `booked_hours_vs_capacity`, `receivables_aging`, `worklists`).
   - All KPIs, live attention worklists, and charts render on one cohesive dashboard page without splitting into separate Operations vs Business owner views.
   - Eight partial/covering indexes (`cleaning_jobs_active_schedule_idx`, `cleaning_jobs_cancelled_unrescheduled_idx`, `cleaning_jobs_cancelled_schedule_idx`, `invoices_billed_date_idx`, `invoices_open_receivables_idx`, `payments_paid_on_idx`, `cleaning_job_updates_status_created_idx`, `invoices_updates_status_created_idx`) avoid sequential scans as job and invoice volume grows.
2. **Chart library (`@ant-design/charts` v2):**
   - Installed solely for the lazy-loaded `src/features/dashboard/` chunk (ADR 0023) so other feature bundles remain unaffected. Theme follows `useResolvedTheme()` (`classic` / `classicDark`).
3. **Revenue & job-counting rules:**
   - **Invoiced revenue** uses `invoices.subtotal` (pre-GST, pre-tip) by `invoice_date`, excluding `Draft` and `Void`.
   - **Cash collected** uses `payments.amount` by `paid_on`.
   - **Receivables** (outstanding, overdue, aging) use `invoices.total − paid_amount` on `Sent` and `Partially Paid`.
   - **Unbilled revenue** uses `cleaning_jobs.rate` on `Done` jobs with no non-`Void` invoice.
   - **Cancelled** jobs are excluded from utilization, type breakdowns, and recurring share, and appear explicitly in `jobs_week_by_status`, `cancellations_by_month`, `lost_vs_saved_revenue`, and the `Cancelled, not rescheduled` worklist.
   - Multi-type jobs count once per type in `jobs_by_cleaning_type` and split `rate` evenly across assigned types in `revenue_by_cleaning_type`.
4. **URL-synced period selector:**
   - `DashboardFilterBar` keeps `period` (`this_week`, `this_month`, `last_3_months`, `last_6_months`, `this_year`, `custom`), `from`, and `to` in URL query parameters (`parseDashboardQuery` / `serializeDashboardQuery`).
```

3. Edit `AGENTS.md` to link ADR 0029:
   - Find:
     ```markdown
     - Recurring cleaning jobs: [0025 Recurring cleaning jobs](docs/architecture/0025-Recurring-Cleaning-Jobs.md).
     ```
   - Replace with:
     ```markdown
     - Recurring cleaning jobs: [0025 Recurring cleaning jobs](docs/architecture/0025-Recurring-Cleaning-Jobs.md).
     - Dashboard metrics: [0029 Dashboard metrics](docs/architecture/0029-Dashboard-Metrics.md).
     ```

- **Gate:** `pnpm docs:build`
  - **Expect:** Astro Starlight builds with exit code `0`.

### Step 12: Final full verification gate

1. Format all touched files:
   `./node_modules/.bin/prettier --write src/features/dashboard e2e/dashboard.spec.ts docs/architecture/0029-Dashboard-Metrics.md docs-site/src/content/docs/index.md AGENTS.md`
2. Run the full verification suite:
   `pnpm format:check && pnpm test:all`

- **Gate:** `pnpm format:check && pnpm test:all`
  - **Expect:** Prettier check, ESLint, TypeScript check, Vitest (`VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY=`), pgTAP (`pnpm test:db`), Deno tests, and all Playwright E2E specs pass with exit code `0`.

---

## Rollback

- **Database:** Write a down migration dropping all 18 `get_dashboard_*` functions, `dashboard_validate_range`, `dashboard_validate_tz`, and the 8 indexes added in `0104_dashboard_rpcs.sql`, then run `pnpm db:reset`.
- **Frontend & Docs:** `git checkout main -- src/features/dashboard/pages/DashboardPage.tsx package.json pnpm-lock.yaml docs-site/src/content/docs/index.md AGENTS.md` and remove added files under `src/features/dashboard/`, `e2e/dashboard.spec.ts`, and `docs/architecture/0029-Dashboard-Metrics.md`.

---

## Conventional commits

Branch name: `feat/T3C-B131-F131-Dashboard`
PR title: `feat(web,db): implement cohesive dashboard metrics and charts`

1. `feat(db): add dashboard indexes and 18 per-chart security-invoker RPCs`
   - Stage: `supabase/migrations/0104_dashboard_rpcs.sql`, `src/types/database.types.ts`
   - Footer: `Refs: T3C-B131`
2. `test(db): add pgTAP tests for dashboard RPCs and indexes`
   - Stage: `supabase/tests/database/dashboard_rpcs.test.sql`
   - Footer: `Refs: T3C-B131`
3. `build(web): add @ant-design/charts for dashboard visualizations`
   - Stage: `package.json`, `pnpm-lock.yaml`
   - Footer: `Refs: T3C-F131`
4. `feat(web): add dashboard utils, per-chart APIs, and React Query hooks`
   - Stage: `src/features/dashboard/utils/*.ts` (excluding `*.test.ts`), `src/features/dashboard/api/*.ts` (excluding `*.test.ts`), `src/features/dashboard/hooks/*.ts` (excluding `*.test.tsx`)
   - Footer: `Refs: T3C-F131`
5. `feat(web): build dashboard KPIs, worklists, charts, and DashboardPage`
   - Stage: `src/features/dashboard/components/*.{ts,tsx,css}` (excluding `*.test.tsx`), `src/features/dashboard/pages/DashboardPage.tsx`
   - Footer: `Refs: T3C-F131`
6. `test(web): add unit and component tests for dashboard feature`
   - Stage: `src/features/dashboard/**/*.test.{ts,tsx}`
   - Footer: `Refs: T3C-F131`
7. `test(e2e): add Playwright spec for dashboard KPIs, charts, and URL period`
   - Stage: `e2e/dashboard.spec.ts`
   - Footer: `Refs: T3C-F131`
8. `docs(agents,user-guide): document dashboard metrics ADR 0029 and guide`
   - Stage: `docs/architecture/0029-Dashboard-Metrics.md`, `AGENTS.md`, `docs-site/src/content/docs/index.md`
   - Footer: `Refs: T3C-B131, T3C-F131`
