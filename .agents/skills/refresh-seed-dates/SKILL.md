---
name: refresh-seed-dates
description: >-
  Shifts the dates in local seed data (13_cleaning_jobs.sql, 23_invoices.sql,
  and 26_recurring_cleaning_jobs.sql) relative to today so Cleaning Jobs filters
  for This week and Next month show realistic jobs and invoices reflect the
  shifted Done jobs. Use when the user asks to refresh, update, or shift seed
  dates for demos, presentations, This week, or Next month.
---

# Refresh Seed Dates

Update `supabase/seeds/13_cleaning_jobs.sql`, `supabase/seeds/23_invoices.sql`,
and `supabase/seeds/26_recurring_cleaning_jobs.sql` so **This week** and **Next
month** in Cleaning Jobs always contain scheduled jobs, invoices reflect the
shifted `Done` jobs, and all 38 `Done` jobs, recurring series bounds,
`25_cleaners_hours.sql`, and pgTAP / Playwright E2E invariants stay intact.

## Steps

1. **Preview the date shift first** (local today by default, or pass
   `--date YYYY-MM-DD` if the user requests a specific presentation date):

   ```bash
   node .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs --dry-run
   ```

2. **Apply the update to the seed files**:

   ```bash
   node .agents/skills/refresh-seed-dates/scripts/refresh-seed-dates.mjs
   ```

   Inspect `git diff supabase/seeds/` to confirm only `13_cleaning_jobs.sql`,
   `23_invoices.sql`, and `26_recurring_cleaning_jobs.sql` changed.

3. **Reload the local database** (note: `pnpm db:reset` replaces local
   database state with the seeds; check `supabase status` first or ask the user
   if they have unsaved local test data):

   ```bash
   pnpm db:reset
   ```

4. **Verify all database tests pass**:

   ```bash
   pnpm test:db
   ```

5. **Report what is ready to present**: list the updated **This week** (3–5 jobs
   across `Done`, `In Progress`, and `Booked`), **Next month** (3 jobs: `0001`,
   `0002`, `0003`), and invoice summary (`23_invoices.sql`), and note that
   `supabase/seeds/` has uncommitted local changes (do not commit them unless
   the user asks).
