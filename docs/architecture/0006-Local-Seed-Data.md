# 0006 Local seed data

- Ticket: T3C-F35
- Plan: none (decided during the seed work on the T3C-F35 branch)
- Date: 2026-11-27
- Status: implemented

## Summary

`pnpm db:reset` loads everything a developer needs from six ordered files in `supabase/seeds/`,
including 48 demo cleaning jobs for 10 clients built from an anonymised copy of the real schedule.
On 2026-12-03 the seed was downsized from 239 clients and 432 jobs, because that many rows was hard
to follow in a demo.

## How it works

- `supabase/seed.sql` was split into `01_users.sql`, `02_reference_data.sql`, `03_roster.sql`,
  `04_cleaning_jobs.sql`, `05_cleaning_job_areas_items.sql` and `06_preferred_cleaners.sql`. `seed.sql_paths` in
  `supabase/config.jsonc` lists them in order, because they depend on each other. New reference data
  goes in `02_reference_data.sql`.
- `04_cleaning_jobs.sql` holds 10 clients, 13 contacts, 36 properties and 48 jobs with their 79 assignments, 48
  cleaning types and 12 feedbacks (it held 239 clients, 327 properties and 432 jobs before it was
  downsized on 2026-12-03). With the two clients in `03_roster.sql` the local database has 12
  clients and 17 contacts, and every client has at least one contact (Harbour Build Pty Ltd has
  three; Parker Bexley, Quinn Hartwell and Uma Hadley have two). The kept clients cover every status (Booked, Confirmed, In Progress, Done), every company
  and a client with many properties. Names and addresses are generated, notes are rewritten from fixed phrases and no
  phone number or email is kept. Cleaners are spread over the ten roster cleaners. Jobs before
  2026-11-27 are Done. All ids are fixed, so the files can run more than once.
- The real workbook contains personal data, so it is not stored in the repo. Only the anonymised
  output is committed.
- `05_cleaning_job_areas_items.sql` fills `cleaning_job_areas` and `cleaning_job_items`. Areas follow
  the cleaning type of each job (Regular, Deep, Move-In, Move-Out, Construction, Diamond Cleaning),
  with Kitchen and Bathroom as priorities on the thorough cleans, plus the Basement where the notes
  ask for it. Items are the ones named in the notes (oven, fridge, cabinets, windows, baseboards,
  walls, carpet) and are flagged as priorities. The areas are typical for the type, not copied from
  the original schedule, which does not list rooms per job.
- `06_preferred_cleaners.sql` gives three seeded clients preferred cleaners: Harbour Build four, Parker
  Bexley two, Drew Stanhope one. Every other client has none, so the empty state is covered.
- pgTAP tests that count whole tables delete the seeded rows inside their own rolled-back
  transaction, and the e2e specs open the clients list with a large page size and search inside
  dropdowns. Both were written when the seed had hundreds of clients and still hold after the
  downsize.

## Known limits

- The dates are absolute (August to December 2026), so relative filters such as "current week" show
  data only around those dates.
- The anonymised copy was made once; there is no script in the repo to regenerate it.
- Local use only. Never run the seeds against a hosted project.
