# 0011 Create cleaning job: one database function, one call

- Ticket: T3C-F45, T3C-F46, T3C-F47, T3C-F48
- Plans: `.agents/plans/T3C-F45-Create-Cleaning-Job-Existing-Clients.md`, `T3C-F46-Create-Cleaning-Job-New-Clients.md`, `T3C-F47-Create-Cleaning-Job-Assign-Cleaners.md`, `T3C-F48-Create-Cleaning-Job-Save.md`
- Date: 2026-12-01
- Status: implemented
- Builds on: [0003 Cleaning job data model](0003-Cleaning-Job-Data-Model.md), [0004 Cleaning jobs list function](0004-Cleaning-Jobs-List-Function.md)

## Summary

The Create Cleaning Job screen saves through one database function, `create_cleaning_job(p_payload jsonb)`. It creates the job and, where needed, the client, contact and property, and it assigns the chosen cleaners. The browser never inserts into these tables directly.

## Why

A job for a new client touches up to six tables (clients, contacts, properties, cleaning_jobs, cleaning_job_cleaning_types, cleaning_job_assignments). Separate inserts from the browser could leave a client with no job if the second call failed. One plpgsql function runs as one transaction, so all of it is saved or none.

## Current definition

The current definition is in `supabase/migrations/0047_create_cleaning_job_checks.sql`. It replaces the function from `0046`, which replaced `0045`. The earlier migrations are kept as committed. The signature and grants are the same in all three.

## How it works

- Input is one `jsonb` payload (shape in the comment above the function in `0047`). `client`, `contact` and `property` are each either `{ id }` (an existing row) or the new values.
- **Client:** an existing client must belong to the chosen company. A new client is created under the chosen company. The form's first and last name become the client's name (joined with a space) and the contact's name.
- **Contact and property, for an existing client:** either the chosen one (`{ id }`, which must belong to the client) or a new one typed in with **New contact** / **New property**, created under that client. A new client always gets a new contact and property.
- **No duplicates:** a client name is unique within its company, ignoring case and surrounding spaces (`clients_company_name_key`). A contact is unique within its client by first name, last name and number, ignoring case and spaces (`contacts_client_person_key`). The same name with a different number is allowed. The function checks both first and returns a plain message; the indexes are the backstop.
- **Cleaners** are optional. With none, the job is created with no assignments. `cleaners_needed` is set to the number of distinct cleaners given, at least 1. Every cleaner must work for the chosen company (a `company_cleaners` link), and the link rows are locked until the transaction ends.
- **Limits** (the form enforces the same): designated hours (`hours`, renamed from `est_hours` in `0107`) are whole numbers from 1 to 24; `total_rate` (renamed from `rate` in `0111`, flat job rate in CAD, not hourly) is from 0 to 99999999.99; square feet are from 1 to 1000000; text lengths match the form (notes 2000, names 100, address lines 200, city and province 100, postal code 20, parking 1000, contact number 50).
- **Errors:** the function raises plain English messages with no ids. `42501` no permission (checked first); `22023` invalid or missing input; `23503` an item no longer exists or does not match (client, contact, property, cleaning type, cleaner, company); `23505` a duplicate client or contact.
- **Web error handling:** `createJobError.ts` keeps the Postgres code on `CreateJobError`. Messages from the function are shown as they are. Any other database wording, or anything that contains a uuid, is replaced with a sentence that says what to do.
- `security invoker`: RLS and `has_permission` on every table decide, as in [0001](0001-Role-Based-Access.md). Admin and Super Admin can create; User cannot. `execute` is granted to `authenticated` only.
- `cleaning_jobs.contact_id` is new (nullable, `on delete set null`) from `0045`: the form asks for a contact, so the job records it. Jobs created before this have none.
- **Time zone:** the picked date and time is read as wall-clock time in the user's preferred zone (see [0005](0005-Preferred-Time-Zone.md)) and sent as a UTC instant. Save stays off until the preferred zone has loaded. The conversion uses the runtime's `Intl` zone data, through dayjs. For a zone with daylight saving (America/Denver in the tests), a time that does not exist (2:30 AM on the spring-forward day) becomes 3:30 AM, and a time that happens twice (1:30 AM on the fall-back day) takes the later, standard-time instance. These are pinned in `createJobPayload.test.ts`. The tests use Denver rather than Edmonton because of the Alberta change below.
- **Web:** `buildCreateJobPayload` (`src/features/cleaning-jobs/createJobPayload.ts`) turns the form values into the payload. `createCleaningJob` in `api.ts` calls the function. `useCreateCleaningJob` in `hooks.ts` wraps it and refreshes the cached job lists. `useSaveReady` decides when Save is enabled; it ignores a validation result that finishes after a newer one. A second click or Enter while a save is running does nothing.
- **Access:** the create route is wrapped in `CanAccess` (`routes.tsx`) and sends anyone without create access back to the list. The list also hides the Create button. The database check is the real rule; the route guard only keeps the form from showing.

## Known limits

- The Cleaning Jobs list does not show the contact yet.
- Cleaners cannot be assigned after the job is created, and jobs cannot be edited, from this screen.
- The screen offers only the chosen company's cleaners, so a cleaner who works for several companies appears under each.
- `cleaners_needed` counts the cleaners assigned at save time. It is not the number of cleaners the job needs. Changing that is a product decision.
- The Clients and Contacts screens do not yet show the duplicate message. A duplicate created there gets the database's own message.
- Clients are unique per company. Two companies may each have a client with the same name.
- **Alberta has stopped changing clocks.** The IANA tz database (release 2026c) makes America/Edmonton (DEFAULT_TIME_ZONE) a permanent UTC-6 from 1 November 2026. Times are converted by the runtime's zone data, so a machine or browser with older zone data shows and saves Edmonton times an hour out from that date. CI's Node (tzdata 2026e) is correct; a local Node 24.15 with tzdata 2026a is not. Keep Node and the OS up to date. The tests do not depend on Edmonton's offset.
