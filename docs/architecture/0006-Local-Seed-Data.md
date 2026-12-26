# 0006 Local seed data

- Ticket: T3C-F35
- Plan: none (decided during the seed work on the T3C-F35 branch)
- Date: 2026-11-27
- Status: implemented

## Summary

`pnpm db:reset` loads everything a developer needs from 24 ordered files in `supabase/seeds/`, one
per table,
including 44 demo cleaning jobs for 9 clients built from an anonymised copy of the real schedule.
Each demo job has one of its client's contacts, so the Cleaning Jobs list shows a contact and an
invoice billed to a client prints one.
On 2026-12-03 the seed was downsized from 239 clients and 432 jobs, because that many rows was hard
to follow in a demo.

## How it works

- `supabase/seed.sql` was split into ordered files, and on 2026-12-03 split again so each file holds
  one table. `seed.sql_paths` in `supabase/config.jsonc` lists them in this order, which follows the
  foreign keys:
  1. `01_users.sql`: auth users and their profiles.
  2. Reference data: `02_companies.sql`, `03_cleaning_types.sql`, `04_cleaning_statuses.sql`,
     `05_property_types.sql`, `06_areas.sql`, `07_items.sql`.
  3. Roster: `08_clients.sql`, `09_contacts.sql`, `10_cleaners.sql`, `11_company_cleaners.sql`.
  4. Demo jobs: `12_properties.sql`, `13_cleaning_jobs.sql`, `14_cleaning_job_assignments.sql`,
     `15_cleaning_job_cleaning_types.sql`, `16_cleaning_feedbacks.sql`.
  5. Job areas and items: `17_cleaning_job_areas.sql`, `18_cleaning_job_items.sql`.
  6. `19_preferred_cleaners.sql`.
  7. `20_invoice_statuses.sql`: the invoice statuses Draft, Sent, Paid and Void, with fixed ids.
  8. `21_invoice_templates.sql`: one starting invoice template per company, from the pages in `supabase/seeds/invoice_templates/`.
  9. `22_company_billing_details.sql`: each company's billing name (The Tidy Team seeded as `Dally Summers`), invoice email, GST rate, address and contact details: one company fully filled, one partly, one empty.
  10. `24_invoice_template_styles.sql`: The Tidy Team's four invoice styles (`classic`, `modern`, `two-tone`, `bold-header`) from `supabase/seeds/invoice_templates/tidy-team-<variant>.html` and its Maids in Pink billed-to template (`tidy-team-to-maids-in-pink.html`); it gives the classic row, made by `21_invoice_templates.sql`, its new page (T3C-F79, T3C-S86).
  11. `23_invoices.sql`: four demo invoices issued by The Tidy Team, one per status (T3C-B73). The Sent one, billed to Maids in Pink, covers two Done jobs of Wren Whitcombe (T3C-F81, T3C-S84) and uses the Maids in Pink billed-to template.
  12. `25_cleaners_hours.sql` and `26_recurring_cleaning_jobs.sql`: capacity hours for the ten roster cleaners and 16 recurring job links across all four `recurring_types` (including linked series chains and unscheduled `Done`/upcoming jobs, T3C-S114).
  13. `supabase/seeds/invoice_assets/<company id>/`: Storage objects uploaded into the `invoice-assets` bucket by `supabase start` and `supabase db reset --yes` via `storage.buckets."invoice-assets".objects_path` in `supabase/config.jsonc` (The Tidy Team's `logo.png` and `Figtree-Variable.woff2`, plus Maids in Pink's `logo.png`; Diamond MIP has no `logo.png` so the no-icon path stays exercised, T3C-B82/F83).

  New rows go in the file of their table; a new table gets its own file, numbered after the
  tables it references, and a line in `seed.sql_paths`.

- `08_clients.sql` and `09_contacts.sql` hold all 11 clients and their 16 contacts; `10_cleaners.sql`
  and `11_company_cleaners.sql` hold the ten cleaners and their company (The Tidy Team). Every client has at least
  one contact (Harbour Build Pty Ltd has three; Parker Bexley, Quinn Hartwell and Uma Hadley have
  two). Sam Newbie and Harbour Build are the roster clients; the other nine are the demo clients (one
  company and its client were removed in T3C-S84).
- `12_properties.sql` to `16_cleaning_feedbacks.sql` hold 33 properties and 44 jobs with their 71
  assignments, 44 cleaning types and 11 feedbacks, for the 9 demo clients (the demo held 239
  clients, 327 properties and 432 jobs before it was downsized on 2026-12-03). The kept clients cover every status (Booked, Confirmed, In
  Progress, Done), every company and a client with many properties. Names and addresses are generated, notes are rewritten from fixed phrases and no
  phone number or email is kept. Cleaners are spread over the ten roster cleaners. Jobs before
  2026-11-27 are Done. All ids are fixed, so the files can run more than once. `13_cleaning_jobs.sql`
  gives every job its client's first contact (the lowest contact id) when it has none; the jobs are
  inserted without a contact, so the file needs `09_contacts.sql` first and a second run changes
  nothing.
- The real workbook contains personal data, so it is not stored in the repo. Only the anonymised
  output is committed.
- `17_cleaning_job_areas.sql` and `18_cleaning_job_items.sql` fill `cleaning_job_areas` and
  `cleaning_job_items`. Areas follow
  the cleaning type of each job (Regular, Deep, Move-In, Move-Out, Construction),
  with Kitchen and Bathroom as priorities on the thorough cleans, plus the Basement where the notes
  ask for it. Items are the ones named in the notes (oven, fridge, cabinets, windows, baseboards,
  walls, carpet) and are flagged as priorities. The areas are typical for the type, not copied from
  the original schedule, which does not list rooms per job.
- `19_preferred_cleaners.sql` gives three seeded clients preferred cleaners: Harbour Build four, Parker
  Bexley two, Drew Stanhope one. Every other client has none, so the empty state is covered.
- pgTAP tests that count whole tables delete the seeded rows inside their own rolled-back
  transaction, and the e2e specs open the clients list with a large page size and search inside
  dropdowns. Both still hold after the downsize (now 11 clients, T3C-S84).

## Known limits

- The committed seed dates are absolute (August to December 2026), so relative filters such as
  "This week" and "Next month" only show data around those dates unless refreshed locally using
  the `refresh-seed-dates` skill (`.agents/skills/refresh-seed-dates/SKILL.md`).
- The anonymised copy was made once; there is no script in the repo to regenerate it.
- Local use only. Never run the seeds against a hosted project.
