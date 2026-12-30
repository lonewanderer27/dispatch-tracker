# 0025 Recurring cleaning jobs and post-Done scheduling

- Ticket: T3C-B111, T3C-F112, T3C-F113
- Plans: `.agents/plans/T3C-B111-Recurring-Cleaning-Jobs.md`, `.agents/plans/T3C-F112-Recurring-Jobs-And-Post-Done-Checks.md`, `.agents/plans/T3C-F113-Cleaning-Jobs-Recurring-Column-And-Filter.md`
- Date: 2026-12-22
- Status: implemented
- Builds on: [0003 Cleaning job data model](0003-Cleaning-Job-Data-Model.md), [0004 Cleaning jobs list function](0004-Cleaning-Jobs-List-Function.md), [0005 Preferred time zone](0005-Preferred-Time-Zone.md), [0007 Color motifs](0007-Color-Motifs.md), [0011 Create cleaning job function](0011-Create-Cleaning-Job-Function.md), [0014 List state in the URL](0014-List-State-In-URL.md)

## Summary

Recurring cleans are stored as concrete `cleaning_jobs` rows linked via `recurring_cleaning_jobs`
(`series_id` + `next_cleaning_job_id`) rather than synthesized as virtual future occurrences or
managed through a separate parent `recurring_series` contract table. A shared component in
`src/shared/recurring-job/` handles duplicating a recurring job to its suggested next date from the
Show/Edit screens and from an automated post-Done check modal.

## Why Option A (`series_id` + `next_cleaning_job_id` on `recurring_cleaning_jobs`)

- **Real rows over virtual projections:** Every upcoming clean needs its own status (`Booked`,
  `Confirmed`, `In Progress`, `Done`), cleaner assignments, notes, feedback, cleaner hours, and
  invoice links. Generating real rows avoids synthetic-row complexity in `get_cleaning_jobs`.
- **Per-job recurrence metadata + `series_id` over a parent `recurring_series` table:**
  - `series_id` (UUID copied forward by `schedule_next_cleaning_job`) groups all occurrences of a
    recurring chain in one indexed column (`WHERE series_id = ...`).
  - `next_cleaning_job_id` enforces a strict 1:1 follow-up link per occurrence so concurrent or
    repeated scheduling cannot create duplicates, even if a follow-up visit is moved to an earlier
    date.
  - Keeping `recurring_type_id` and `effective_period` on each `recurring_cleaning_jobs` row lets a
    dispatcher change cadence (`Weekly` → `Bi-Weekly`) or extend `effective_period` from the Edit
    page without mutating past `Done` jobs or adding series-forking UI.

## How it works

### Database & RPCs (`T3C-B111`)

- `recurring_types` (`0091`): seeded with fixed IDs, `code`, `name`, `sort_order`, and
  `color_motif` checked against `public.color_motifs()`:
  - `Recurring` (`recurring`, `gold`) — repeat customer with no definite next date
  - `Weekly` (`weekly`, `cyan`)
  - `Bi-Weekly` (`bi_weekly`, `geekblue`)
  - `Monthly` (`monthly`, `purple`)
- `recurring_cleaning_jobs` (`0091`): at most one row per `cleaning_job_id` (`on delete cascade`),
  storing `series_id` (auto-generated on initial tag, copied forward on duplication),
  `recurring_type_id`, nullable `effective_period` (`daterange`), and nullable
  `next_cleaning_job_id` (`on delete set null`).
- `create_cleaning_job` and `update_cleaning_job` (`0092`): persist, update (preserving `series_id`
  and `next_cleaning_job_id`), or delete the job's `recurring_cleaning_jobs` row atomically.
- `schedule_next_cleaning_job(p_source_job_id, p_schedule)` (`0092`): atomically creates the next
  `Booked` cleaning job (copying client, contact, property, cleaning types, hours, total_rate, pets, and
  notes, leaving cleaners unassigned with `cleaners_needed = 1`), copies `series_id`,
  `recurring_type_id`, and `effective_period` to the new job, and links `next_cleaning_job_id` on
  the source row.
- `get_cleaning_jobs` (`0092`): accepts `p_recurring_type_ids uuid[]` and returns
  `recurring_type_id`, `recurring_type_name`, and `recurring_type_color`.

### Frontend, post-Done checks, and list (`T3C-F112`, `T3C-F113`)

- PostgreSQL `daterange` helpers live in `src/shared/date-range/dateRange.ts`, shared by cleaners
  capacity hours and recurring jobs.
- `src/shared/recurring-job/` provides `ScheduleNextCleaningJob` (reusable across features and
  the post-Done stepper modal; pre-fills `+7 days`, `+14 days`, `+1 month` calendar date in
  preferred `timeZone`, or blank for `recurring`, and links to `/cleaning-jobs/edit/<nextId>`).
- `src/shared/post-done-checks/` provides `usePostDoneChecks` and `PostDoneChecksModal` (an Ant
  Design stepper modal). When a job transitions into `Done` from `CleaningJobList`
  (`CleaningJobStatusSelect`) or `CleaningJobEdit`, it prompts to generate an invoice (unless a
  Sent/Paid invoice already exists or the user lacks `invoices:create`) and, when recurring and
  within `effective_period` without a `next_cleaning_job_id`, prompts to schedule the next clean.
- `CleaningJobList` and `CleaningJobFilterBar` (`T3C-F113`) display the `Recurring` `ColorMotifTag`
  column and persist the `recurring` filter in the URL query.
