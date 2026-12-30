# 0029 Dashboard metrics, per-chart RPCs, and `@ant-design/charts`

- Ticket: T3C-B131 (backend), T3C-F131 (frontend)
- Plans: `.agents/plans/T3C-F100-Dashboard-Metrics-Research.md`, `.agents/plans/T3C-B131-F131-Dashboard.md`
- Date: 2026-12-29
- Status: implemented
- Builds on: [0001 Role-based access](0001-Role-Based-Access.md), [0005 Preferred time zone](0005-Preferred-Time-Zone.md), [0014 List state in the URL](0014-List-State-In-URL.md), [0023 Route code splitting](0023-Route-Code-Splitting.md), [0026 Invoice payments](0026-Invoice-Payments.md), [0027 Status updates and lifecycle stepper](0027-Cleaning-Job-And-Invoice-Status-Updates.md), [0028 Cancelled status and reschedule](0028-Cancelled-Cleaning-Job-And-Reschedule.md)

## Decisions

1. **Separate `security invoker` RPC per chart (14 RPCs in `0104_dashboard_rpcs.sql`):**
   - `get_dashboard_kpis`, `get_dashboard_worklists`, 6 core Operations & cash-flow chart RPCs, and 6 collapsed breakdown/trend chart RPCs each execute independently via React Query, keeping RLS (`has_permission`) intact, preventing period changes from re-querying live snapshot widgets (`jobs_week_by_status`, `booked_hours_vs_capacity`, `receivables_aging`, `worklists`), and deferring collapsed breakdown queries until expanded.
   - All KPIs, live attention worklists, and charts render on one cohesive dashboard page with `Action queue` and `Operations & cash flow` section headings and a collapsed `Business breakdowns & trends` panel.
   - Eight partial/covering indexes (`cleaning_jobs_active_schedule_idx`, `cleaning_jobs_cancelled_unrescheduled_idx`, `cleaning_jobs_cancelled_schedule_idx`, `invoices_billed_date_idx`, `invoices_open_receivables_idx`, `payments_paid_on_idx`, `cleaning_job_updates_status_created_idx`, `invoices_updates_status_created_idx`) avoid sequential scans as job and invoice volume grows.
2. **Chart library (`@ant-design/charts` v2):**
   - Installed solely for the lazy-loaded `src/features/dashboard/` chunk (ADR 0023) so other feature bundles remain unaffected. Theme follows `useResolvedTheme()` (`classic` / `classicDark`).
3. **Revenue, cancellation & comparison rules:**
   - **Invoiced revenue** uses `invoices.subtotal` (pre-tax, pre-tip) by `invoice_date`, excluding `Draft` and `Void`.
   - **Cash collected** uses `payments.amount` (incl. GST & tip) by `paid_on`.
   - **Receivables** (outstanding, overdue, aging) use `invoices.total − paid_amount` on `Sent` and `Partially Paid`.
   - **Unbilled revenue** uses `cleaning_jobs.total_rate` on `Done` jobs with no non-`Void` invoice.
   - **Cancellations** use `cancels / (cancels + active_jobs)` across all non-cancelled scheduled jobs in the month, and `lost_vs_saved_revenue` splits cancelled job `total_rate` values by `rescheduled_to_job_id`.
   - Full calendar-month presets (`this_month`, `last_3_months`, `last_6_months`, `this_year`) compare against the prior matching calendar months (e.g., Dec 1–31 vs Nov 1–30); monthly trend charts expand single-month filters to a 6-month trailing window (`resolveMonthlyTrendRange`).
4. **URL-synced period selector:**
   - `DashboardFilterBar` keeps `period` (`this_week`, `this_month`, `last_3_months`, `last_6_months`, `this_year`, `custom`), `from`, and `to` in URL query parameters (`parseDashboardQuery` / `serializeDashboardQuery`).
