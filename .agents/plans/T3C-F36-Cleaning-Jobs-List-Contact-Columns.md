# T3C-F36 get_cleaning_jobs returns the job's contact number, WhatsApp and Messenger link

> **Status: DRAFT (2026-12-05).**
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.
>
> **Depends on:** `T3C-B34-New-Contact-Fields.md` (migration `0063_contacts_optional_fields.sql`, which adds `contacts.whatsapp` and `contacts.messenger_link`) must be merged first. Step 0 checks this. **Used by:** T3C-F57 (the "Contact" column on the Cleaning Jobs list).

## User story

| Story ID | Feature | Sub-Feature | Priority | Status | Pre-requisites | Story Points |
|---|---|---|---|---|---|---|
| T3C-F36 | Backend | Cleaning Jobs List - Contact Columns | Medium | Not Started | T3C-B34 | 2 |

As a dispatcher, I want the cleaning jobs list to return each job's contact number, WhatsApp number and Messenger link, so that the list can show how to reach the contact for a job without opening it.

**Scope:** extend `get_cleaning_jobs` with three return columns, `contact_no`, `whatsapp` and `messenger_link`, taken from the job's contact (`cleaning_jobs.contact_id`). A job with no contact, or a contact with a missing or blank value, returns NULL for that column.

**Acceptance criteria (QA):**
1. `get_cleaning_jobs` returns `contact_no`, `whatsapp` and `messenger_link` for every row.
2. For a job whose contact has all three, each column holds that contact's value.
3. For a job whose contact lacks a value, that column is NULL. A blank or whitespace-only value is also returned as NULL, and a value is returned trimmed.
4. For a job with no contact, all three columns are NULL.
5. The values are those of the contact on that job, not of the client's other contacts.
6. A job still appears once (the join does not duplicate rows), and `total_count`, paging, filters, search and sorting behave as before. The new columns are not searchable or sortable.
7. Arguments, grants (`authenticated` only, not `anon` or `public`) and RLS are unchanged. The function stays `security invoker`.
8. `src/types/database.types.ts` is regenerated, and `CleaningJobListRow` types the three columns as `string | null`.
9. `pnpm test:all` is green.

## Why

- The Cleaning Jobs list reads one page from `get_cleaning_jobs` and shows only what the function returns. It has no contact data today (checked: no `contact` anywhere in `0060_get_cleaning_jobs_company_id.sql`), so a new "Contact" column cannot be built without this change.
- The function does the joins for the whole page in one call; reading each job's contact from the browser would be one extra request per row.

## Facts (verified 2026-12-05)

1. Branch `main`. Latest migration on `main` is `supabase/migrations/0062_set_client_preferred_cleaner.sql`; B34 adds `0063_contacts_optional_fields.sql`. The next free number after B34 is **`0064`**.
2. `get_cleaning_jobs` was last defined in `supabase/migrations/0060_get_cleaning_jobs_company_id.sql` (earlier: 0028, 0029, 0036, 0044, 0052, 0057, 0058). 0060 starts with a `drop function if exists public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer, text);` because a function cannot change its return columns in place, then `create or replace function` with the same arguments, and ends with a `revoke execute ... from public, anon;` and `grant execute ... to authenticated;` on the same signature. The function is `language plpgsql`, `stable`, `security invoker`, `set search_path = public`, and starts its body with `#variable_conflict use_column`.
3. In 0060 the `returns table (...)` list has, in this order, `... company_color text, status_color text, address text, cleaners jsonb, cleaning_types jsonb, feedbacks jsonb, avg_rating numeric, status_id uuid, total_count bigint`. The final select lists the same columns in the **same order**; `address` is `public.get_complete_address_for_property_id(j.property_id),` and is followed by the `cleaners` subquery.
4. The final select reads `from ranked r join public.cleaning_jobs j on j.id = r.id join public.clients c on c.id = j.client_id join public.companies co on co.id = c.company_id join public.cleaning_statuses s on s.id = j.cleaning_status_id where r.pos > v_offset and r.pos <= v_offset + v_size order by r.pos;`.
5. `cleaning_jobs.contact_id` is a nullable `uuid references public.contacts (id) on delete set null` (added in `0045_create_cleaning_job.sql`). **No seeded job has a contact** (`supabase/seeds/13_cleaning_jobs.sql` has no `contact_id`), so the pgTAP test below creates its own contacts.
6. The alias `ct` is used inside the `cleaning_types` subquery of the final select, so the contacts join uses the alias **`k`**.
7. `contacts` RLS: every role (Admin, User, Super Admin) can read it (`has_permission('contacts', 'read')`, `0008_contacts.sql`). The function is `security invoker`, so a role that could not read contacts would simply get NULLs.
8. `src/types/db.ts` lines 40 to 51 build `CleaningJobListRow` from the generated return type, overriding only `cleaners`, `cleaning_types`, `feedbacks` and `avg_rating`. The generated type types every returned text column as non-null (for example `"address": string`), so the three new columns must be overridden to `string | null`.
9. `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx` lines 106 to 130: the `job()` helper builds a full `CleaningJobListRow` (it has `address:` then `cleaners:`). A full row now needs the three new keys, or `pnpm typecheck` fails. `FeedbackModal.test.tsx` uses a cast and needs no change.
10. `supabase/tests/database/get_cleaning_jobs.test.sql` (plan of 20), `get_cleaning_jobs_pets.test.sql`, `_search`, `_status`, `_date_range`, `_status_sort` exist and call `get_cleaning_jobs(...)` by column name; they should pass unchanged. Seeded jobs `e3000000-0000-0000-0000-000000000001` and `...0002` exist (used by `get_cleaning_jobs_pets.test.sql`).
11. `docs/architecture/0004-Cleaning-Jobs-List-Function.md` ("How it works") describes what the function returns.
12. Scripts: `pnpm db:reset` (resets and regenerates `src/types/database.types.ts`), `pnpm test:db`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:all`. The local stack needs Docker (`pnpm db:start`).

## Decisions already made (do not reopen)

- New return columns, in this order, right after `address`: `contact_no text`, `whatsapp text`, `messenger_link text`.
- Each value is returned as `nullif(btrim(<value>), '')`: trimmed, and NULL when missing or blank.
- A **left** join to `contacts` (`k.id = j.contact_id`), because a job may have no contact. It joins on the primary key, so it cannot duplicate rows. It is added to the **final select only**, not to the `ranked` CTE: the new columns are not filterable, searchable or sortable.
- The new migration is a copy of 0060 with four edits (header, return columns, select list, join). Everything else, including the `drop function`, the grants and the arguments, stays identical.
- Not a major architectural change, so no new `docs/architecture` file; the existing 0004 doc gets one sentence.
- The frontend column is **not** in this plan (T3C-F57).

**Open question (does not block):** should the search box (`p_search`) also match the new values? Not now.

## Out of scope

- The Contact column on the list page and any change to `CleaningJobList.tsx` (T3C-F57).
- Search, filter or sort on the new columns.
- Changing `create_cleaning_job`, `update_cleaning_job` or any contact table.
- Seed data for Messenger and WhatsApp.

## Steps

### Step 0: Baseline

Gate:

```bash
git checkout -b feat/T3C-F36-Cleaning-Jobs-List-Contact-Columns && ls supabase/migrations | tail -1 && grep -c '"messenger_link"' src/types/database.types.ts && pnpm db:start && pnpm test:db
```

Expect: `ls` prints `0063_contacts_optional_fields.sql` (B34 is applied; if a different file is last, **stop and report**: the number of the new migration depends on it). The grep prints `3` or more. The stack starts and all pgTAP files pass.

### Step 1: Migration (a copy of 0060 with four edits)

Create the file as a copy, then edit the copy. Do **not** edit 0060.

```bash
cp supabase/migrations/0060_get_cleaning_jobs_company_id.sql supabase/migrations/0064_get_cleaning_jobs_contact.sql
```

Then make these four edits in `supabase/migrations/0064_get_cleaning_jobs_contact.sql`. Each old text must occur exactly once; if not, **stop and report**.

**Edit 1** (the header comment). Find:

```sql
-- 0060_get_cleaning_jobs_company_id: the list returns each job's company id, so the assignee popup
-- can offer only the cleaners who work for that company. get_cleaning_jobs gains company_id as a
-- return column, so it is dropped and created again (same arguments and grants as 0058).
```

Replace with:

```sql
-- 0064_get_cleaning_jobs_contact (T3C-F36): the list returns each job's contact number, WhatsApp
-- number and Messenger link, taken from the job's contact (cleaning_jobs.contact_id). A job with no
-- contact, or a contact with a missing or blank value, returns NULL for that column. The function
-- gains return columns, so it is dropped and created again (same arguments and grants as 0060).
```

**Edit 2** (the return columns). Find:

```sql
  address        text,
  cleaners       jsonb,
```

Replace with:

```sql
  address        text,
  contact_no     text,
  whatsapp       text,
  messenger_link text,
  cleaners       jsonb,
```

**Edit 3** (the select list, same position). Find:

```sql
    public.get_complete_address_for_property_id(j.property_id),
```

Replace with:

```sql
    public.get_complete_address_for_property_id(j.property_id),
    nullif(btrim(k.contact_no), ''),
    nullif(btrim(k.whatsapp), ''),
    nullif(btrim(k.messenger_link), ''),
```

**Edit 4** (the join, final select only). Find:

```sql
  join public.companies co on co.id = c.company_id
  join public.cleaning_statuses s on s.id = j.cleaning_status_id
  where r.pos > v_offset and r.pos <= v_offset + v_size
```

Replace with:

```sql
  join public.companies co on co.id = c.company_id
  join public.cleaning_statuses s on s.id = j.cleaning_status_id
  left join public.contacts k on k.id = j.contact_id
  where r.pos > v_offset and r.pos <= v_offset + v_size
```

Gate:

```bash
diff supabase/migrations/0060_get_cleaning_jobs_company_id.sql supabase/migrations/0064_get_cleaning_jobs_contact.sql | grep -c '^[<>]'; pnpm db:reset
```

Expect: the `diff` count is **14** (3 header lines removed and 4 added, 3 return columns added, 3 select lines added, 1 join line added). If it is not 14, **stop and report**. `pnpm db:reset` finishes with no error, and `src/types/database.types.ts` is regenerated.

### Step 2: Types and the test fixture

**2a.** Edit `src/types/db.ts`. Find:

```ts
  'cleaners' | 'cleaning_types' | 'feedbacks' | 'avg_rating'
> & {
  avg_rating: number | null
```

Replace with:

```ts
  | 'cleaners'
  | 'cleaning_types'
  | 'feedbacks'
  | 'avg_rating'
  | 'contact_no'
  | 'whatsapp'
  | 'messenger_link'
> & {
  avg_rating: number | null
  // The job's contact (0064_get_cleaning_jobs_contact.sql). Null when the job has no contact, or
  // the value is missing or blank.
  contact_no: string | null
  whatsapp: string | null
  messenger_link: string | null
```

**2b.** Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`. Find:

```tsx
    address: '12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA',
    cleaners: [{ cleaner_id: 'k1', full_name: 'Zed Adams' }],
```

Replace with:

```tsx
    address: '12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA',
    contact_no: null,
    whatsapp: null,
    messenger_link: null,
    cleaners: [{ cleaner_id: 'k1', full_name: 'Zed Adams' }],
```

Gate:

```bash
grep -c '"contact_no"' src/types/database.types.ts && pnpm exec prettier --write src/types/db.ts src/features/cleaning-jobs/pages/CleaningJobList.test.tsx && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs
```

Expect: the grep prints `4` or more (the function's return type now lists `contact_no`, together with the contacts table's Row, Insert and Update); prettier lists both files; typecheck passes; vitest passes.

### Step 3: pgTAP test (new file, full content)

Create `supabase/tests/database/get_cleaning_jobs_contact.test.sql`:

```sql
-- pgTAP: get_cleaning_jobs returns the job's contact number, WhatsApp number and Messenger link
-- (T3C-F36). NULL when the job has no contact or the value is missing or blank.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- No seeded job has a contact, so give two of them one. Run as the table owner (bypasses RLS);
-- the whole file rolls back.
-- Job ...0001: a contact with all three, one value with spaces around it.
insert into public.contacts (id, client_id, first_name, last_name, contact_no, whatsapp, messenger_link)
select 'c2000000-0000-0000-0000-0000000000a1', client_id, 'Ada', 'Lovelace',
       '780-555-0100', ' +61 400 000 000 ', 'https://m.me/ada'
  from public.cleaning_jobs where id = 'e3000000-0000-0000-0000-000000000001';
update public.cleaning_jobs set contact_id = 'c2000000-0000-0000-0000-0000000000a1'
 where id = 'e3000000-0000-0000-0000-000000000001';

-- Job ...0002: a contact with only a number, no last name, and a blank Messenger link.
insert into public.contacts (id, client_id, first_name, last_name, contact_no, whatsapp, messenger_link)
select 'c2000000-0000-0000-0000-0000000000a2', client_id, 'Bob', null,
       '780-555-0101', null, '   '
  from public.cleaning_jobs where id = 'e3000000-0000-0000-0000-000000000002';
update public.cleaning_jobs set contact_id = 'c2000000-0000-0000-0000-0000000000a2'
 where id = 'e3000000-0000-0000-0000-000000000002';

select is(
  (select contact_no from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  '780-555-0100',
  'a job returns its contact number'
);

select is(
  (select whatsapp from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  '+61 400 000 000',
  'a job returns its contact WhatsApp number, trimmed'
);

select is(
  (select messenger_link from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  'https://m.me/ada',
  'a job returns its contact Messenger link'
);

select is(
  (select contact_no from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000002'),
  '780-555-0101',
  'a contact with only a number returns the number'
);

select is(
  (select whatsapp from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000002'),
  null::text,
  'a missing WhatsApp number returns null'
);

select is(
  (select messenger_link from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000002'),
  null::text,
  'a blank Messenger link returns null'
);

-- A seeded job that still has no contact.
select is(
  (select count(*) from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000003'
      and contact_no is null and whatsapp is null and messenger_link is null),
  1::bigint,
  'a job with no contact returns null for all three'
);

select is(
  (select count(*) from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  1::bigint,
  'a job with a contact still appears once'
);

select * from finish();
rollback;
```

Gate:

```bash
pnpm test:db
```

Expect: every pgTAP file passes, including `get_cleaning_jobs_contact.test.sql` (8 tests) and the untouched `get_cleaning_jobs.test.sql`, `get_cleaning_jobs_pets.test.sql`, `get_cleaning_jobs_search.test.sql`, `get_cleaning_jobs_status.test.sql`, `get_cleaning_jobs_date_range.test.sql`, `get_cleaning_jobs_status_sort.test.sql` and `rbac.test.sql`. If test 7 fails because seeded job `...0003` does not exist, **stop and report**; do not change the id.

### Step 4: Document the change

Edit `docs/architecture/0004-Cleaning-Jobs-List-Function.md`. Find:

```
It returns one page with every display column and the total count.
```

Replace with:

```
It returns one page with every display column and the total count. The display columns include the job's contact number, WhatsApp number and Messenger link, read from its contact with a left join in the final select (NULL when the job has no contact or the value is blank); they cannot be filtered, searched or sorted.
```

Gate:

```bash
git diff --stat -- docs/architecture/0004-Cleaning-Jobs-List-Function.md
```

Expect: one file changed, 1 insertion and 1 deletion.

### Step 5: Full gate

Gate:

```bash
pnpm lint && pnpm typecheck && pnpm test && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm test:all
```

Expect: lint, typecheck, both vitest runs and the whole of `test:all` (pgTAP, Deno and Playwright included) pass.

## Rollback

Before this is merged: delete `supabase/migrations/0064_get_cleaning_jobs_contact.sql` and `supabase/tests/database/get_cleaning_jobs_contact.test.sql`, restore the three edited files with `git checkout -- src/types/db.ts src/features/cleaning-jobs/pages/CleaningJobList.test.tsx docs/architecture/0004-Cleaning-Jobs-List-Function.md`, then run `pnpm db:reset` (this also restores `database.types.ts`).

After it has run on a shared database, add a new migration (never edit 0064) that drops the function and recreates it from `0060_get_cleaning_jobs_company_id.sql`, then revert the three frontend files above. Nothing is lost, because the function stores no data.

## Conventional commits

Branch: `feat/T3C-F36-Cleaning-Jobs-List-Contact-Columns` (from `main`, after T3C-B34 is merged). Each commit leaves the suites green.

1. `feat(db): return the job contact from get_cleaning_jobs`
   - Stage: `supabase/migrations/0064_get_cleaning_jobs_contact.sql`
   - Body: `Adds contact_no, whatsapp and messenger_link, from the job's contact.`
   - Footer: `Refs: T3C-F36`
2. `chore(web): type the list contact columns`
   - Stage: `src/types/database.types.ts`, `src/types/db.ts`, `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`
   - Footer: `Refs: T3C-F36`
3. `test(db): cover the contact columns of get_cleaning_jobs`
   - Stage: `supabase/tests/database/get_cleaning_jobs_contact.test.sql`
   - Footer: `Refs: T3C-F36`
4. `docs(web): note the contact columns in the list function doc`
   - Stage: `docs/architecture/0004-Cleaning-Jobs-List-Function.md`
   - Footer: `Refs: T3C-F36`
5. `docs(plans): record the list contact columns plan`
   - Stage: `.claude/plans/T3C-F36-Cleaning-Jobs-List-Contact-Columns.md`
   - Footer: `Refs: T3C-F36`

Each commit ends with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Commit 2 may be squashed into commit 1 if `typecheck` needs them together.

PR title: `feat(db): return the job contact methods from get_cleaning_jobs`
