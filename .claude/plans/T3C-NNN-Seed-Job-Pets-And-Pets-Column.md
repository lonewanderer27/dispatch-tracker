# T3C-NNN Seed pets on demo cleaning jobs and show a Pets column in the list

> **Status: APPROVED for implementation (2026-12-03).**
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.
>
> **Companion plan:** `T3C-NNN-Job-List-Search-Sort-Notes-Show.md` depends on this one (it needs `pets` in the list rows). Do this plan first.

## Why

- The demo seed has almost no pets information. Only two of 48 demo jobs have pets (`supabase/seeds/13_cleaning_jobs.sql` lines 58 and 59), so the Pets field added in T3C-F49 is hard to see and test.
- The list does not show pets at all, so a dispatcher cannot see the care notes without opening the job. The request is to show the column before Notes.

## Facts (verified 2026-12-03)

1. Branch `main` at the merge of `feat/T3C-F49-Edit-Cleaning-Job-Save` (or later). Latest migration is `supabase/migrations/0051_create_cleaning_job_pets.sql`; the next free number is `0052`.
2. `supabase/seeds/13_cleaning_jobs.sql`: the `values` list has 10 columns in this order: `id, schedule, client_id, property_id, status, est_hours, cleaners_needed, rate, pets, description`. Every job has `''` in the `pets` slot except:
   - line 58, job `e3000000-0000-0000-0000-000000000388`, pets `'Pets'` (a placeholder, not real text);
   - line 59, job `e3000000-0000-0000-0000-000000000395`, pets `'Dog and cat'`.
   The insert ends `on conflict (id) do nothing`, so an existing local database keeps its old rows: a reset (`pnpm db:reset`) is needed to see new pets.
3. `get_cleaning_jobs` is last defined in `supabase/migrations/0044_cleaning_status_sort.sql` (lines 45 to 227). Its `returns table` (lines 62 to 78) has no `pets` column. Its final `select` (lines 192 to 225) lists `j.id, j.schedule, j.rate, j.description, ...`.
4. Grants for it are on 0036 lines 212 and 213: `revoke execute ... from public, anon;` and `grant execute ... to authenticated;` with the 15-argument signature. A return-type change needs `drop function` first, because `create or replace` cannot change a return type.
5. `src/features/cleaning-jobs/pages/CleaningJobList.tsx`: the `Notes` column is `<Table.Column<CleaningJobListRow> title="Notes" dataIndex="description" width={220} render={(value: string | null) => value ?? '-'} />`. It comes after the `Cleaning Type` column.
6. `CleaningJobListRow` in `src/types/db.ts` is `Omit<CleaningJobListReturn, 'cleaners' | 'cleaning_types' | 'feedbacks' | 'avg_rating'> & {...}`, so a new `pets` return column is typed automatically after `pnpm db:types`.
7. `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx` has a test `shows every column, in order` with the expected header list ending `'Rate (CAD)', 'Actions'`. It must gain `'Pets'` before `'Notes'`.
8. pgTAP `supabase/tests/database/seed_cleaning_jobs.test.sql` checks seeded counts with `select plan(...)`. Current `get_cleaning_jobs` calls use named arguments, so adding a trailing `p_...` parameter with a default would not break them.
9. `supabase/migrations/0051` made `create_cleaning_job` save pets; seeded jobs already use `cleaning_jobs.pets` (`nullif(v.pets, '')`), so no schema change is needed.

## Decisions already made (do not reopen)

- **Seed content.** Keep the two existing pets rows. Replace the placeholder `'Pets'` on job `...388` with `'One old cat, quiet, sleeps in the spare room'`. Add pets text to these 12 jobs (fixed ids, so the set is the same on every reset):

  | Job id suffix | Pets text |
  |---|---|
  | `...0001` | `One friendly dog, keep the side gate shut` |
  | `...0003` | `Two cats, one is nervous with visitors` |
  | `...0007` | `Large dog (labrador), needs a lead by the back door` |
  | `...0019` | `Indoor cat only` |
  | `...0025` | `Two small dogs, do not let them out front` |
  | `...0044` | `Bird in the living room, keep the cage covered` |
  | `...0066` | `Parrot, please do not open the back door` |
  | `...0071` | `Dog, barks at the doorbell` |
  | `...0116` | `Rabbit in an indoor pen` |
  | `...0189` | `Senior cat, medication at 6 pm` |
  | `...0227` | `Two dogs and a fish tank` |
  | `...0343` | `Cat, shy, hides under the bed` |

  Result: 14 jobs with pets out of 48 (about three in ten). Text is generic, with no client or person names.
- **Column.** A `Pets` column sits between `Cleaning Type` and `Notes`. It shows the text, or `-` when empty, like Notes. It is not sortable and not searchable in this plan (search is in the companion plan).
- **The column text is not truncated** here; the companion plan adds the long-notes preview. Pets are capped at 500 characters, so the column wraps (`Typography.Paragraph` is not used; plain text, `white-space: pre-wrap`).
- **Migration.** `0052_get_cleaning_jobs_pets.sql` drops the 0044 function (exact 15-argument signature) and recreates it with `pets text` added to the return table right after `rate numeric`, and `j.pets` added to the select right after `j.rate`. Everything else is 0044 unchanged. Grants are re-applied as in 0036.
- No new architecture decision file. `AGENTS.md` is not changed.

## Out of scope

- Search by pets, sort by pets (companion plan).
- Showing pets on the Show screen (companion plan).
- Changing `create_cleaning_job` or `update_cleaning_job`.
- Reseeding a hosted database (seeds are local only; the seed header says so).

## Steps

### Step 0: Preconditions

```bash
git status --short && git branch --show-current && ls supabase/migrations | tail -1 && grep -c "e3000000-0000-0000-0000-000000000388" supabase/seeds/13_cleaning_jobs.sql && pnpm db:start
```

Expect: only `deno.lock` modified; the start branch; `0051_create_cleaning_job_pets.sql`; `1`; the stack starts. Otherwise **stop and report**. Then `git switch -c feat/T3C-NNN-Seed-Job-Pets`.

### Phase 1: seed

### Step 1: Edit `supabase/seeds/13_cleaning_jobs.sql`

Edit A. Find this line exactly (line 58):

```
  ('e3000000-0000-0000-0000-000000000388', '2026-08-10 09:00', 'e1000000-0000-0000-0000-000000000124', 'e2000000-0000-0000-0000-000000000294', 'Done', '6', '2', '210.00', 'Pets', '6 hr regular clean: windows, walls, basement'),
```

Replace the `'Pets'` with `'One old cat, quiet, sleeps in the spare room'`.

Edit B. For each job in the table in Decisions, find its line (the line starts with `  ('e3000000-0000-0000-0000-000000<suffix>',`) and replace the empty pets slot `'', '` … `'` (the 9th value, currently `''`) with the text from the table, single quotes doubled if needed. Each find string is the whole line; each job id appears once. Example for `...0001`, find:

```
  ('e3000000-0000-0000-0000-000000000001', '2026-12-10 09:00', 'e1000000-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-000000000001', 'Confirmed', '4', '1', '140.00', '', '4 hr regular clean'),
```

replace with the same line where `'140.00', '', '4 hr`  becomes `'140.00', 'One friendly dog, keep the side gate shut', '4 hr`.

Do the same for each of the 12 suffixes in the table; `...0001` above is the worked example, so do the other 11.

Gate:

```bash
pnpm db:reset && grep -c "', '[A-Za-z]" supabase/seeds/13_cleaning_jobs.sql
```

Expect: the reset succeeds. The grep prints a number of at least 14 (the 14 lines with text in the pets slot, plus lines with other text in that position are not expected; if the count differs, **stop and report**; the count is only a rough check).

Then check the database:

```bash
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -tAc "select count(*) filter (where pets is not null) from public.cleaning_jobs where id::text like 'e3000000%';"
```

Expect: `14`.

### Step 2: pgTAP for the seed

Edit `supabase/tests/database/seed_cleaning_jobs.test.sql`: increase the `select plan(N)` by 1 and add one assertion (`select is(...)`) that the count of seeded jobs with `pets is not null` is 14, with description `'14 demo jobs have pets'`. Use the same `select is(` form as the other assertions in that file (read the file first and copy its pattern).

Gate: `pnpm test:db`. Expect: all files pass, including `seed_cleaning_jobs.test.sql`.

Commit (see the end): `feat(db): seed pets on demo cleaning jobs` (seed file) with its test in `test(db): ...`.

### Phase 2: database

### Step 3: Create `supabase/migrations/0052_get_cleaning_jobs_pets.sql`

Write the file as follows. The function body is `supabase/migrations/0044_cleaning_status_sort.sql` lines 45 to 227 (the `create or replace function public.get_cleaning_jobs` through `$$;`) with only these changes:

1. Before it, add the header comment and the drop (in full):

```sql
-- 0052_get_cleaning_jobs_pets: get_cleaning_jobs returns each job's pets (T3C-NNN).
-- The return type changes (a new column), so the 0044 function is dropped and created again. Its
-- arguments, sort keys, filters and grants stay the same as 0044; the list only gains `pets`.
drop function if exists public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer);
```

2. In the `returns table (...)` list, find `  rate           numeric,` and replace with `  rate           numeric,\n  pets           text,`.
3. In the final `select`, find `    j.rate,\n    j.description,` and replace with `    j.rate,\n    j.pets,\n    j.description,`.
4. Nothing else changes.

End the file with the grants (copy of 0036 lines 212 and 213 with the same 15-argument signature):

```sql
revoke execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer) from public, anon;
grant  execute on function public.get_cleaning_jobs(uuid[], uuid[], uuid[], uuid[], uuid[], text, integer[], text, date, date, text, text, text, integer, integer) to authenticated;
```

Gate:

```bash
pnpm db:reset && pnpm db:types && git diff --stat src/types/database.types.ts && pnpm test:db
```

Expect: the reset succeeds; the types diff shows `pets` added to `get_cleaning_jobs` Returns; every pgTAP file passes (the existing `get_cleaning_jobs*.test.sql` files use named arguments and do not list the columns, so they are unchanged). If any of them fails, **stop and report**.

Note: `pnpm db:types` writes unformatted output; run `pnpm exec prettier --write src/types/database.types.ts` before the diff check (as in T3C-F49, the file keeps its existing style).

### Step 4: pgTAP for pets in the list

Create `supabase/tests/database/get_cleaning_jobs_pets.test.sql` (new, in full):

```sql
-- pgTAP: get_cleaning_jobs returns each job's pets (null when none).
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

select is(
  (select pets from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000001'),
  'One friendly dog, keep the side gate shut',
  'a seeded job returns its pets'
);

select is(
  (select pets from public.get_cleaning_jobs(p_page_size => 100)
    where id = 'e3000000-0000-0000-0000-000000000002'),
  null::text,
  'a seeded job without pets returns null'
);

select * from finish();
rollback;
```

Gate: `pnpm test:db`. Expect: `get_cleaning_jobs_pets.test.sql` 2 of 2; all files pass. (The test runs as the postgres superuser, so RLS does not hide the rows.)

Commit: `feat(db): return pets from get_cleaning_jobs` (migration + `database.types.ts`) and `test(db): cover pets in the cleaning jobs list`.

### Phase 3: list

### Step 5: Add the Pets column to `src/features/cleaning-jobs/pages/CleaningJobList.tsx`

Find the `Notes` column block that starts with `        <Table.Column<CleaningJobListRow>\n          title="Notes"` and insert before it (as a new block):

```tsx
        <Table.Column<CleaningJobListRow>
          title="Pets"
          dataIndex="pets"
          width={180}
          render={(value: string | null) => (
            <span style={{ whiteSpace: 'pre-wrap' }}>{value ?? '-'}</span>
          )}
        />
```

Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`: in `shows every column, in order`, insert `'Pets',` between `'Cleaning Type',` and `'Notes',`.

Gate: `pnpm lint && pnpm typecheck && pnpm exec vitest run src/features/cleaning-jobs`. Expect: all pass. If any other test breaks, **stop and report**.

Commit: `feat(web): show pets in the cleaning jobs list`.

### Step 6: Rollback check

Gate: `pnpm test:all`. Expect: lint, typecheck, vitest, pgTAP, Deno and Playwright all pass. (If a Playwright test that counts columns fails, **stop and report**.)

## Rollback

- Before merge: delete the branch.
- Undo the list: `0052` is replaced by a new migration `0053_restore_get_cleaning_jobs_without_pets.sql` that drops and recreates the 0044 function (its body is 0044 unchanged). The seed change is data only; it is removed by reverting the seed commit and running `pnpm db:reset`.

## Conventional commits

Branch `feat/T3C-NNN-Seed-Job-Pets`. Stage explicit paths. Each commit ends with `Refs: T3C-NNN` and the `Co-Authored-By` line. Each leaves the suites green.

1. `feat(db): seed pets on demo cleaning jobs`: `supabase/seeds/13_cleaning_jobs.sql`
2. `test(db): cover the seeded pets`: `supabase/tests/database/seed_cleaning_jobs.test.sql`
3. `feat(db): return pets from get_cleaning_jobs`: `supabase/migrations/0052_get_cleaning_jobs_pets.sql`, `src/types/database.types.ts`
4. `test(db): cover pets in the cleaning jobs list`: `supabase/tests/database/get_cleaning_jobs_pets.test.sql`
5. `feat(web): show pets in the cleaning jobs list`: `CleaningJobList.tsx`, `CleaningJobList.test.tsx`

PR title: `feat(db): show pets on the cleaning jobs list and seed them`
