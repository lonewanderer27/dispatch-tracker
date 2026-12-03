# T3C-B33 Seed preferred cleaners

> **Status: PENDING REVIEW.** Not approved for implementation until the owner removes this line.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Scope change: downsized client seed

2026-12-03. The owner found 239 demo clients hard to track, so `supabase/seeds/04_cleaning_jobs.sql` was cut down to 10 clients, with every property, job, assignment, cleaning type and feedback that depends on a removed client removed too, and the matching rows in `05_cleaning_job_areas_items.sql`.

- Clients in `04`: 239 before, 10 after (12 in the database with the two from `03_roster.sql`). Properties: 327 before, 36 after. Jobs: 432 before, 48 after. Assignments: 720 before, 79 after. Feedback: 48 before, 12 after.
- Kept: Parker Bexley (`e1...0001`) and Drew Stanhope (`e1...0002`), which this plan gives preferred cleaners; Jules Eastwood (`e1...0003`), the third future job; Quinn Hartwell (`e1...0004`) and Marlow Fenwick (`e1...0018`), Done and In Progress jobs; Eden Pemberton (`e1...0052`), Done and Booked; Uma Hadley (`e1...0124`), 18 jobs over 17 properties, basements and most feedback; Wren Whitcombe (`e1...0007`, Maids in Pink), Parker Thornbury (`e1...0023`, Total Home Care) and Quinn Carver (`e1...0043`, Diamond MIP), so every company has a client and the seeded items still cover all seven item types.
- `06_preferred_cleaners.sql` is unchanged: its three clients (Harbour Build in `03`, Parker Bexley and Drew Stanhope in `04`) are all kept. The seed counts in `seed_cleaning_jobs.test.sql` and `seed_cleaning_job_areas_items.test.sql` and in `docs/architecture/0006-Local-Seed-Data.md` were updated to the new numbers.

## Later changes (2026-12-03)

- The seed files were split so each holds one table: `01_users.sql`, then `02_companies.sql` to `18_cleaning_job_items.sql`, then `19_preferred_cleaners.sql` (this plan's `06_preferred_cleaners.sql` is now `19`). The clients and contacts moved from `03_roster.sql` and `04_cleaning_jobs.sql` into `08_clients.sql` and `09_contacts.sql`. The contents are the same. See `docs/architecture/0006-Local-Seed-Data.md` for the current file list.
- The 2026-12-03 downsize also added a contact to every seeded client (17 contacts in total).

## Why

- T3C-B33: "As a developer, I want seeded preferred cleaners, so that I can see and test the feature locally without entering data by hand."
- Depends on T3C-B17 (the `preferred_cleaners` table). T3C-F53 and T3C-F54 need this data to be visible.

## Facts (verified 2026-12-03)

1. T3C-B17 must be merged: `supabase/migrations/0048_preferred_cleaners.sql` exists. If not, **stop and report**.
2. `supabase/config.jsonc` lines 83 to 87 list the seed files in order:
   `"./seeds/01_users.sql"`, `"./seeds/02_reference_data.sql"`, `"./seeds/03_roster.sql"`, `"./seeds/04_cleaning_jobs.sql"`, `"./seeds/05_cleaning_job_areas_items.sql"` (the last has no trailing comma).
3. `supabase/seeds/03_roster.sql` seeds two clients with fixed ids, both in company The Tidy Team: `d0000000-0000-0000-0000-000000000001` Sam Newbie (one contact) and `d0000000-0000-0000-0000-000000000002` Harbour Build Pty Ltd (three contacts). It also seeds ten cleaners (Aimee Calloway, Jen Ashdown, Joy Lindqvist, Leigha Fairweather, Lynn Orchard, Nilda Sorrento, Nosh Maddox, Ruth Penhallow, Samira Hollis, Sheng Whitlock), each linked in `company_cleaners` to Total Home Care and The Tidy Team. Cleaners have no fixed ids, so seeds look them up by name.
4. `supabase/seeds/04_cleaning_jobs.sql` seeds 10 clients with fixed ids (239 before the downsize on 2026-12-03, see Scope change); the first are `e1000000-0000-0000-0000-000000000001` Parker Bexley, `...0002` Drew Stanhope, `...0003` Jules Eastwood, all The Tidy Team.
5. Seeds are idempotent (`on conflict ... do nothing` or `where not exists`); `docs/architecture/0006-Local-Seed-Data.md` lists the five seed files and says "five ordered files". `AGENTS.md` line 40 lists them too (`01_users, 02_reference_data, 03_roster, 04_cleaning_jobs (anonymised demo jobs), 05_cleaning_job_areas_items`).
6. `supabase/tests/database/seed_cleaning_jobs.test.sql` is the pattern for a seed test; pgTAP tests run on the seeded database.

## Decisions already made (do not reopen)

- New file `supabase/seeds/06_preferred_cleaners.sql`, loaded last. Its inserts look clients up by fixed id and cleaners by full name, and use `on conflict (client_id, cleaner_id) do nothing`.
- Data (all anonymised demo data already in the seeds):

| Client                                    | Preferred cleaners                                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Harbour Build Pty Ltd (`d...0002`)        | Aimee Calloway, Jen Ashdown, Joy Lindqvist, Lynn Orchard (4, so the "+N" overflow in T3C-F54 shows) |
| Parker Bexley (`e1...0001`)               | Ruth Penhallow, Samira Hollis (2)                                                                   |
| Drew Stanhope (`e1...0002`)               | Nosh Maddox (1)                                                                                     |
| Sam Newbie, Jules Eastwood and all others | none (empty state)                                                                                  |

- Every seeded preferred cleaner works for the client's company (all ten work for The Tidy Team), so T3C-F53 marks them.
- `docs/architecture/0006-Local-Seed-Data.md` and `AGENTS.md` are updated to say six files.

## Out of scope

- Any UI, any change to the table, preferences for more than the three clients above.

## Steps

### Step 0: Preconditions

```bash
git status --short && git branch --show-current && ls supabase/migrations | grep preferred && ls supabase/seeds
```

Expect: only `deno.lock` modified; `0048_preferred_cleaners.sql` listed; five seed files `01_` to `05_`. Otherwise **stop and report**. Then `git switch -c feat/T3C-B33-Preferred-Cleaners-Seed`.

### Step 1: Create `supabase/seeds/06_preferred_cleaners.sql` (new file, in full)

```sql
-- Local development seed 6 of 6: preferred cleaners (T3C-B33). Needs 03_roster.sql (the cleaners and
-- two clients) and 04_cleaning_jobs.sql (the other clients). Safe to run more than once.
-- Harbour Build has four, so the clients list overflows; Parker Bexley two; Drew Stanhope one; every
-- other client has none, which covers the empty state.

insert into public.preferred_cleaners (client_id, cleaner_id)
select v.client_id::uuid, c.id
from (values
  ('d0000000-0000-0000-0000-000000000002', 'Aimee', 'Calloway'),
  ('d0000000-0000-0000-0000-000000000002', 'Jen', 'Ashdown'),
  ('d0000000-0000-0000-0000-000000000002', 'Joy', 'Lindqvist'),
  ('d0000000-0000-0000-0000-000000000002', 'Lynn', 'Orchard'),
  ('e1000000-0000-0000-0000-000000000001', 'Ruth', 'Penhallow'),
  ('e1000000-0000-0000-0000-000000000001', 'Samira', 'Hollis'),
  ('e1000000-0000-0000-0000-000000000002', 'Nosh', 'Maddox')
) as v(client_id, first_name, last_name)
join public.cleaners c on c.first_name = v.first_name and c.last_name = v.last_name
join public.clients cl on cl.id = v.client_id::uuid
on conflict (client_id, cleaner_id) do nothing;
```

### Step 2: Register the file

Edit `supabase/config.jsonc`. Find (exact):

```
        "./seeds/05_cleaning_job_areas_items.sql"
      ]
```

Replace with:

```
        "./seeds/05_cleaning_job_areas_items.sql",
        "./seeds/06_preferred_cleaners.sql"
      ]
```

### Step 3: Create `supabase/tests/database/seed_preferred_cleaners.test.sql` (new file, in full)

```sql
-- pgTAP: the local seed gives clients preferred cleaners (T3C-B33).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(*) from public.preferred_cleaners
     where client_id = 'd0000000-0000-0000-0000-000000000002'),
  4::bigint,
  'Harbour Build has four preferred cleaners'
);

select is(
  (select count(*) from public.preferred_cleaners
     where client_id = 'e1000000-0000-0000-0000-000000000001'),
  2::bigint,
  'Parker Bexley has two preferred cleaners'
);

select is(
  (select count(*) from public.preferred_cleaners
     where client_id = 'e1000000-0000-0000-0000-000000000002'),
  1::bigint,
  'Drew Stanhope has one preferred cleaner'
);

select is(
  (select count(*) from public.preferred_cleaners
     where client_id = 'd0000000-0000-0000-0000-000000000001'),
  0::bigint,
  'Sam Newbie has none, to cover the empty state'
);

select is(
  (select count(distinct client_id) from public.preferred_cleaners),
  3::bigint,
  'exactly three clients have preferred cleaners'
);

-- Re-run the seed insert for one pair: it must not create a duplicate.
insert into public.preferred_cleaners (client_id, cleaner_id)
select 'e1000000-0000-0000-0000-000000000002', id from public.cleaners
 where first_name = 'Nosh' and last_name = 'Maddox'
on conflict (client_id, cleaner_id) do nothing;

select is(
  (select count(*) from public.preferred_cleaners),
  7::bigint,
  'seeding twice creates no duplicate preferred cleaners'
);

select * from finish();
rollback;
```

### Step 4: Docs

Edit `docs/architecture/0006-Local-Seed-Data.md`:

- Find `five ordered files` and replace with `six ordered files`.
- Find the text ``and `05_cleaning_job_areas_items.sql` `` inside the "How it works" first bullet (the sentence ending "because they depend on each other") and replace ``and `05_cleaning_job_areas_items.sql` `` with ``, `05_cleaning_job_areas_items.sql` and `06_preferred_cleaners.sql` ``. If the sentence wording differs, **stop and report**.
- After the paragraph that starts "- `05_cleaning_job_areas_items.sql` fills", add a new bullet:

```
- `06_preferred_cleaners.sql` gives three seeded clients preferred cleaners: Harbour Build four, Parker
  Bexley two, Drew Stanhope one. Every other client has none, so the empty state is covered.
```

Edit `AGENTS.md` line 40: find `05_cleaning_job_areas_items` (inside the `seeds/` line of the Layout block) and replace with `05_cleaning_job_areas_items, 06_preferred_cleaners`.

### Step 5: Gates

```bash
pnpm db:reset
```

Expect: no error.

```bash
pnpm test:db
```

Expect: all files pass, including `seed_preferred_cleaners.test.sql` (6 tests).

```bash
pnpm exec prettier --check docs/architecture/0006-Local-Seed-Data.md AGENTS.md
```

Expect: `All matched files use Prettier code style!`.

## Rollback

`git switch main && git branch -D feat/T3C-B33-Preferred-Cleaners-Seed`, then `pnpm db:reset`. Seeds are local only, so nothing else to undo.

## Conventional commits

Branch: `feat/T3C-B33-Preferred-Cleaners-Seed`. PR title: `feat(db): seed preferred cleaners`.

1. `feat(db): seed preferred cleaners for three clients`
   - Stage: `supabase/seeds/06_preferred_cleaners.sql`, `supabase/config.jsonc`.
   - Footer: `Refs: T3C-B33`
2. `test(db): cover the preferred cleaners seed`
   - Stage: `supabase/tests/database/seed_preferred_cleaners.test.sql`.
   - Footer: `Refs: T3C-B33`
3. `docs(agents): document the preferred cleaners seed`
   - Stage: `AGENTS.md`, `docs/architecture/0006-Local-Seed-Data.md`.
   - Footer: `Refs: T3C-B33`
4. `docs(plans): add the preferred cleaners seed plan`
   - Stage: `.claude/plans/T3C-B33-Preferred-Cleaners-Seed.md`.
   - Footer: `Refs: T3C-B33`

Each footer is followed by the `Co-Authored-By` line.
