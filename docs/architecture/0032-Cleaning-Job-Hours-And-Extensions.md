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
- **Effective hours across queries & UI:** `get_cleaning_jobs` returns `hours`, `effective_hours` (latest `new_hours` or `hours`), and `extension_count`, and supports sorting by `hours`. `get_cleaners_hours` and `get_dashboard_cleaner_utilization` split `coalesce(latest.new_hours, j.hours::numeric)` evenly across the job's assigned cleaners (`effective_hours / assigned_count`, so a solo assigned cleaner receives all of the job's hours), while `get_dashboard_booked_hours_vs_capacity` sums `coalesce(latest.new_hours, j.hours::numeric)` directly (`0108`). Duplicating (`schedule_next_cleaning_job`) and rescheduling (`reschedule_cancelled_cleaning_job`) copy the original `hours`.
- **UI:** `CleaningJobList` displays the `Hours` column; clicking it on an `In Progress` job (when authorized) opens `ExtendHoursModal` with suggested increments, an arbitrary hours input, preset reasons + `Custom` textbox, and extension history. `CleaningJobShow` displays `Hours` (plus original hours when extended) and the `Hour extensions` history card.
