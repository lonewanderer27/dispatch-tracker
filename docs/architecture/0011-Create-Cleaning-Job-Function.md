# 0011 Create cleaning job: one database function, one call

- Ticket: T3C-F45, T3C-F46, T3C-F47, T3C-F48
- Plans: `.claude/plans/T3C-F45-Create-Cleaning-Job-Existing-Clients.md`, `T3C-F46-Create-Cleaning-Job-New-Clients.md`, `T3C-F47-Create-Cleaning-Job-Assign-Cleaners.md`, `T3C-F48-Create-Cleaning-Job-Save.md`
- Date: 2026-12-01
- Status: implemented
- Builds on: [0003 Cleaning job data model](0003-Cleaning-Job-Data-Model.md), [0004 Cleaning jobs list function](0004-Cleaning-Jobs-List-Function.md)

## Summary

The Create Cleaning Job screen saves through one database function, `create_cleaning_job(p_payload jsonb)`. It creates the job and, for a new client, the client, contact and property, and it assigns the chosen cleaners. The browser never inserts into these tables directly.

## Why

A job for a new client touches up to six tables (clients, contacts, properties, cleaning_jobs, cleaning_job_cleaning_types, cleaning_job_assignments). Separate inserts from the browser could leave a client with no job if the second call failed. One plpgsql function runs as one transaction, so all of it is saved or none.

## How it works

- Input is one `jsonb` payload (shape in the comment above the function in `supabase/migrations/0045_create_cleaning_job.sql`). `client`, `contact` and `property` are each either `{ id }` (existing) or the new values.
- Existing client: the client must belong to the chosen company, and the contact and property must belong to the client, or the call fails with `23503`. New client: the client is created under the chosen company. The form's first and last name become the client's name (joined with a space) and the contact's name.
- Cleaners are optional. With none, the job is created with no assignments. `cleaners_needed` is set to the number of cleaners given, at least 1. Every cleaner must work for the chosen company (a `company_cleaners` link), or the call fails with `23503`.
- Errors: `22023` for missing or invalid input, `23503` for ids that do not exist or do not match, `42501` when the caller may not create (from the table policies).
- `security invoker`: RLS and `has_permission` on every table decide, as in [0001](0001-Role-Based-Access.md). Admin and Super Admin can create; User cannot. `execute` is granted to `authenticated` only.
- `cleaning_jobs.contact_id` is new (nullable, `on delete set null`): the form asks for a contact, so the job records it. Jobs created before this have none.
- Web: `buildCreateJobPayload` (`src/features/cleaning-jobs/createJobPayload.ts`) turns the form values into the payload and reads the picked date and time in the user's preferred time zone (see [0005](0005-Preferred-Time-Zone.md)); `createCleaningJob` in `api.ts` calls the function; `useCreateCleaningJob` in `hooks.ts` wraps it and refreshes the cached job lists. Save is disabled until every required field is valid.

## Known limits

- The Cleaning Jobs list does not show the contact yet.
- Cleaners cannot be assigned after the job is created, and jobs cannot be edited, from this screen.
- The screen offers only the chosen company's cleaners, so a cleaner who works for several companies appears under each.
