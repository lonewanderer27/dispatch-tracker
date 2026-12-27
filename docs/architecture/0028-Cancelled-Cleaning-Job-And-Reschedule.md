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
