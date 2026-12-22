# T3C-B34 Optional last name and contact number, new Messenger and WhatsApp fields on contacts

> **Status: DRAFT (2026-12-05).**
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## User story

As an admin, I want to save a contact with only a first name, and add a Messenger link and a WhatsApp number to a contact, so that I can record contacts who have no surname or phone number and reach them on the channel they actually use.

| Story ID | Feature | Sub-Feature | Priority | Status | Pre-requisites | Story Points |
|---|---|---|---|---|---|---|
| T3C-B34 | Backend | New Contact Fields | High | Not Started | None (the UI story that shows these fields depends on this one) | 2 |

## Why

- Some contacts have no surname or no phone number today, but `last_name` and `contact_no` are `not null`, so they cannot be saved.
- Contacts are reached on Messenger and WhatsApp, and the table has nowhere to store those.
- This plan is the **database part only**. The forms, list columns and the create-job RPCs keep working as they do today.

## Facts (verified 2026-12-05)

1. Branch `main`. Latest migration is `supabase/migrations/0062_set_client_preferred_cleaner.sql`; the next free number is `0063`.
2. `supabase/migrations/0008_contacts.sql` lines 3 to 9 define the table:
   ```sql
   create table public.contacts (
     id         uuid primary key default gen_random_uuid(),
     client_id  uuid not null references public.clients (id) on delete cascade,
     first_name text not null check (char_length(trim(first_name)) > 0),
     last_name  text not null check (char_length(trim(last_name)) > 0),
     contact_no text not null check (char_length(trim(contact_no)) > 0)
   );
   ```
   The `check` on `last_name` and `contact_no` passes when the value is NULL, so dropping `not null` is enough: a NULL is allowed, a blank string is still rejected.
3. `supabase/migrations/0047_create_cleaning_job_checks.sql` lines 11 and 12 create the unique index:
   ```sql
   create unique index contacts_client_person_key
     on public.contacts (client_id, lower(btrim(first_name)), lower(btrim(last_name)), btrim(contact_no));
   ```
   Postgres treats NULLs as distinct in a unique index, so after this change two contacts with the same first name and a NULL `last_name` or `contact_no` would both be accepted. The index must be rebuilt with `coalesce`.
4. The index name `contacts_client_person_key` is used by `src/app/providers/duplicateMessages.ts` (and its test) and `docs/architecture/0011-Create-Cleaning-Job-Function.md`. **Keep the name.**
5. `create_cleaning_job` is last defined in `supabase/migrations/0051_create_cleaning_job_pets.sql`. For a new contact it raises `The contact name and number are required` (errcode `22023`) when `first_name`, `last_name` or `contact_no` is blank (lines 129 to 133), and its duplicate check compares `last_name` and `contact_no` with `=` (lines 141 to 148). `update_cleaning_job` (0050) only checks that an existing contact belongs to the client. **These functions are not changed by this plan.**
6. RLS, grants and `app_permissions` for `contacts` are in `0008_contacts.sql` lines 14 to 40. Adding columns to the table does not change them.
7. `src/types/database.types.ts` is generated (`pnpm db:types`, run by `pnpm db:reset`). Today the `contacts` Row has `contact_no: string` and `last_name: string`. Never hand-edit it.
8. Existing pgTAP tests for contacts: `supabase/tests/database/contacts.test.sql` (plan of 18, RLS and access) and `seed_contacts.test.sql`. This plan adds a **new** test file and does not touch those.
9. The seeded contacts (`supabase/seeds/09_contacts.sql`) all have a last name and a number. They need no change.
10. Scripts (`package.json`): `db:reset` (resets the DB and regenerates types), `test:db` (`supabase test db`), `typecheck` (`tsc -b`), `lint`, `test` (vitest). The local stack needs Docker (`pnpm db:start`).

## Decisions already made (do not reopen)

- `first_name` stays required. `last_name` and `contact_no` become nullable. Their non-empty `check`s stay as they are.
- New columns are `messenger_link text` and `whatsapp text`, both nullable, no default, no `check`, no length limit. The name is `whatsapp` (as requested).
- The unique index keeps its name and is rebuilt so that NULL `last_name` or `contact_no` count as empty: duplicates stay blocked.
- No new table, so no new `app_permissions` rows and no new policies.
- One migration file, `0063_contacts_optional_fields.sql`. One new pgTAP file.
- Not a major architectural change, so no new `docs/architecture` file.

**Open question (does not block):** should `messenger_link` and `whatsapp` get a format check (a URL, a phone number)? Not now; the UI story can validate.

## Out of scope

- UI: `ContactCreate`, `ContactEdit`, `ContactList` and the create-job form keep requiring last name and number, and do not show the new fields. Showing the new fields and rendering a missing name or number is a follow-up story. Until then, nothing in the UI can write a NULL.
- Changing `create_cleaning_job` and `update_cleaning_job` to accept a contact without a last name or number.
- Seed data for the new columns.
- Format validation of the Messenger link or WhatsApp number.

## Steps

### Step 0: Baseline

Gate:

```bash
pnpm db:start && pnpm test:db
```

Expect: the stack starts and all pgTAP files pass. If not, **stop and report**.

### Step 1: Migration (new file, full content)

Create `supabase/migrations/0063_contacts_optional_fields.sql`:

```sql
-- 0063_contacts_optional_fields (T3C-B34): last name and contact number become optional, and a contact
-- gets a Messenger link and a WhatsApp number.
--
-- The existing checks on last_name and contact_no ("not blank") stay: a NULL passes them, a blank string
-- is still rejected. first_name stays required.

alter table public.contacts
  alter column last_name  drop not null,
  alter column contact_no drop not null,
  add column messenger_link text,
  add column whatsapp      text;

-- A contact is unique within its client: same first name, last name and number, ignoring case and
-- surrounding spaces. A missing last name or number counts as empty, so two contacts that both lack
-- them still collide (a plain NULL would never collide in a unique index).
drop index public.contacts_client_person_key;

create unique index contacts_client_person_key
  on public.contacts (
    client_id,
    lower(btrim(first_name)),
    coalesce(lower(btrim(last_name)), ''),
    coalesce(btrim(contact_no), '')
  );
```

Gate:

```bash
pnpm db:reset
```

Expect: the reset finishes with no error, and `src/types/database.types.ts` is regenerated.

### Step 2: Check the regenerated types

Gate:

```bash
git diff --stat -- src/types/database.types.ts && grep -n '"messenger_link"' src/types/database.types.ts | head -3
```

Expect: `database.types.ts` shows changes. The `contacts` Row has `"last_name": string | null`, `"contact_no": string | null`, `"messenger_link": string | null` and `"whatsapp": string | null`. Insert and Update have the two new columns as optional.

### Step 3: pgTAP test (new file, full content)

Create `supabase/tests/database/contacts_optional_fields.test.sql`:

```sql
-- pgTAP: contacts optional last name and number, Messenger link and WhatsApp number (T3C-B34).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Fixture rows, inserted as the table owner (bypasses RLS). The whole file rolls back.
insert into public.companies (id, name) values ('c0000000-0000-0000-0000-000000000001', 'Test Co');
insert into public.clients (id, company_id, name) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Test Client');

-- Columns.
select col_is_null('public', 'contacts', 'last_name',      'last_name is optional');
select col_is_null('public', 'contacts', 'contact_no',     'contact_no is optional');
select col_is_null('public', 'contacts', 'messenger_link', 'messenger_link exists and is optional');
select col_is_null('public', 'contacts', 'whatsapp',      'whatsapp exists and is optional');

-- A contact with only a first name.
select lives_ok(
  $$insert into public.contacts (client_id, first_name) values ('c1000000-0000-0000-0000-000000000001', 'Solo')$$,
  'a contact can be saved with only a first name'
);

-- Blank (not NULL) values are still rejected.
select throws_ok(
  $$insert into public.contacts (client_id, first_name, last_name) values ('c1000000-0000-0000-0000-000000000001', 'Blank', '  ')$$,
  '23514',
  null,
  'a blank last_name is still rejected'
);

select throws_ok(
  $$insert into public.contacts (client_id, first_name, contact_no) values ('c1000000-0000-0000-0000-000000000001', 'Blank', '')$$,
  '23514',
  null,
  'a blank contact_no is still rejected'
);

-- first_name stays required.
select throws_ok(
  $$insert into public.contacts (client_id, last_name) values ('c1000000-0000-0000-0000-000000000001', 'NoFirst')$$,
  '23502',
  null,
  'first_name is still required'
);

-- The new columns store text.
insert into public.contacts (client_id, first_name, messenger_link, whatsapp)
values ('c1000000-0000-0000-0000-000000000001', 'Chatty', 'https://m.me/chatty', '+61 412 345 678');

select is(
  (select messenger_link || ' | ' || whatsapp from public.contacts where first_name = 'Chatty'),
  'https://m.me/chatty | +61 412 345 678',
  'messenger_link and whatsapp are stored'
);

-- A second contact with the same first name and no last name or number is a duplicate.
select throws_ok(
  $$insert into public.contacts (client_id, first_name) values ('c1000000-0000-0000-0000-000000000001', ' solo ')$$,
  '23505',
  null,
  'the unique index still blocks a duplicate that has no last name or number'
);

-- The same name with a different number is allowed.
select lives_ok(
  $$insert into public.contacts (client_id, first_name, contact_no) values ('c1000000-0000-0000-0000-000000000001', 'Solo', '0400 000 000')$$,
  'the same first name with a number is not a duplicate'
);

select * from finish();
rollback;
```

Gate:

```bash
pnpm test:db
```

Expect: every pgTAP file passes, including `contacts_optional_fields.test.sql` (11 tests) and the untouched `contacts.test.sql`, `seed_contacts.test.sql`, `create_cleaning_job.test.sql`, `create_cleaning_job_pets.test.sql` and `rbac.test.sql`.

### Step 4: App gates

Gate:

```bash
pnpm lint && pnpm typecheck && pnpm test
```

Expect: all three pass. If `typecheck` reports an error because `last_name` or `contact_no` is now `string | null`, **stop and report** the file and line; do not patch it here.

Then check that the tests do not need `.env.local`:

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
```

Expect: passes.

### Step 5: Full gate

Gate:

```bash
pnpm test:all
```

Expect: lint, typecheck, vitest, pgTAP, Deno and Playwright all pass.

## Acceptance criteria (QA)

1. A contact can be inserted with only `client_id` and `first_name`.
2. A contact can be inserted with `last_name` and `contact_no` set to NULL.
3. An empty or whitespace-only `last_name` or `contact_no` is rejected (`23514`).
4. A NULL or empty `first_name` is rejected.
5. `messenger_link` and `whatsapp` accept NULL and any text.
6. Existing contacts keep their data. The new columns are NULL for them.
7. The same client, first name (ignoring case and spaces), last name and number cannot be saved twice, including when last name and number are both missing.
8. `create_cleaning_job` and `update_cleaning_job` behave as before (their pgTAP tests pass unchanged).
9. RLS, grants and permissions on `contacts` are unchanged (`contacts.test.sql` and `rbac.test.sql` pass).
10. `src/types/database.types.ts` is regenerated and shows the nullable and new columns. `pnpm test:all` is green.

## Rollback

Before this is merged: delete `supabase/migrations/0063_contacts_optional_fields.sql` and `supabase/tests/database/contacts_optional_fields.test.sql`, then run `pnpm db:reset` (this also restores `database.types.ts`).

After it has run on a shared database, add a new migration (never edit 0063). It can only restore `not null` on `last_name` and `contact_no` if no row has a NULL there, so first fill or delete those rows. Then drop `messenger_link` and `whatsapp`, which loses any data in them, and recreate the 0047 index.

## Conventional commits

Branch: `feat/T3C-B34-New-Contact-Fields` (from `main`).

1. `feat(db): make contact last name and number optional`
   - Stage: `supabase/migrations/0063_contacts_optional_fields.sql`
   - Footer: `Refs: T3C-B34`
2. `chore(web): regenerate database types for contact fields`
   - Stage: `src/types/database.types.ts`
   - Footer: `Refs: T3C-B34`
3. `test(db): cover optional contact fields`
   - Stage: `supabase/tests/database/contacts_optional_fields.test.sql`
   - Footer: `Refs: T3C-B34`
4. `docs(plans): record the new contact fields plan`
   - Stage: `.claude/plans/T3C-B34-New-Contact-Fields.md`
   - Footer: `Refs: T3C-B34`

Each commit ends with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Commit 2 may be squashed into commit 1 if the types file is the only change that keeps the suites green.

PR title: `feat(db): optional contact last name and number, new contact fields`
