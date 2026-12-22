# T3C-S114 Seed recurring cleaning jobs

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Depends on **T3C-B111** (`recurring_types` and `recurring_cleaning_jobs` tables).
- Local development currently seeds 44 cleaning jobs (`supabase/seeds/13_cleaning_jobs.sql`) with zero `recurring_cleaning_jobs` rows, so the Cleaning Jobs list (`T3C-F113`) shows every seeded job as `-` (one-time) and filtering by `Recurring` returns empty until a user tags jobs manually.

## Facts (verified 2026-12-22)

1. `supabase/migrations/0091_recurring_cleaning_jobs.sql` creates `public.recurring_types` and `public.recurring_cleaning_jobs`, and seeds fixed `recurring_types` IDs:
   - `40000000-0000-0000-0000-000000000001` (`recurring` / `Recurring`)
   - `40000000-0000-0000-0000-000000000002` (`weekly` / `Weekly`)
   - `40000000-0000-0000-0000-000000000003` (`bi_weekly` / `Bi-Weekly`)
   - `40000000-0000-0000-0000-000000000004` (`monthly` / `Monthly`)
2. `supabase/config.jsonc` lines 83–109 list `seed.sql_paths`, ending with:
   `        "./seeds/25_cleaners_hours.sql"`
3. `supabase/seeds/13_cleaning_jobs.sql` seeds 44 cleaning jobs (`e3000000-0000-0000-0000-000000000001`..`0418`), including multi-visit chains for the same client and property:
   - Marlow Fenwick (`e1...0018`), property `e2...0040`: `e3...0117` (Oct 9, Done), `e3...0136` (Oct 16, Done), `e3...0044` (Nov 13, Done), `e3...0054` (Nov 20, Done), `e3...0073` (Nov 27, In Progress).
   - Marlow Fenwick (`e1...0018`), property `e2...0142`: `e3...0240` (Sep 11, Done), `e3...0227` (Sep 18, Done), `e3...0189` (Sep 25, Done).
   - Quinn Hartwell (`e1...0004`), property `e2...0004`: `e3...0004` (Nov 2, Done), `e3...0050` (Nov 14, Done).
   - Quinn Hartwell (`e1...0004`), property `e2...0178`: `e3...0372` (Aug 21, Done), `e3...0243` (Sep 11, Done).
   - Parker Bexley (`e1...0001`): `e3...0001` (Dec 10, Confirmed).
   - Jules Eastwood (`e1...0003`): `e3...0003` (Dec 24, Confirmed).
   - Eden Pemberton (`e1...0052`): `e3...0066` (Nov 25, Done), `e3...0078` (Nov 28, Booked).
4. `AGENTS.md` line 48 lists the seed files under `supabase/seeds/`, ending with `25_cleaners_hours`.
5. `docs/architecture/0006-Local-Seed-Data.md` documents the ordered seed files loaded by `pnpm db:reset`.

## Decisions already made (do not reopen)

- **New seed file `supabase/seeds/26_recurring_cleaning_jobs.sql`** (one table per seed file, loaded after `25_cleaners_hours.sql` in `supabase/config.jsonc`).
- **Fixed UUIDs & idempotency:** Uses fixed `id` (`41000000-0000-0000-0000-000000000001..16`) and `series_id` (`42000000-0000-0000-0000-000000000001..08`), with `on conflict (cleaning_job_id) do nothing` so re-running the seed is safe.
- **Coverage across cadences, statuses, and states:** Seeds 16 of the 44 demo jobs as recurring (leaving 28 as one-time jobs):
  - `Weekly` (8 jobs across 2 series for Marlow Fenwick: open-ended `[2026-10-01,)` ending in `In Progress`, and bounded `[2026-09-01,2026-10-31]` ending in `Done`)
  - `Bi-Weekly` (3 jobs: Quinn Hartwell bounded `[2026-11-01,2026-12-31]` `Done` series, plus Jules Eastwood `Confirmed` bounded `[2026-12-01,2027-06-30]`)
  - `Monthly` (3 jobs: Quinn Hartwell `Done` series with `null` effective period, plus Parker Bexley `Confirmed` open-ended `[2026-12-01,)`)
  - `Recurring` (2 jobs for Eden Pemberton: `Done` with `null` effective period and `Booked` with `(,2027-03-31]`, both unscheduled)

### Open questions (do not block)

- None.

## Out of scope

- Changes to `supabase/migrations/`, `supabase/seeds/13_cleaning_jobs.sql`, or any `src/` UI/API files.

---

## Steps

0. **Baseline.** Verify `supabase/migrations/0091_recurring_cleaning_jobs.sql` exists and `supabase/seeds/26_recurring_cleaning_jobs.sql` does not exist yet. If not, **stop and report**.

1. **Create `supabase/seeds/26_recurring_cleaning_jobs.sql`.**

```sql
-- Local development seed: recurring links for demo cleaning jobs (T3C-S114).
-- NEVER run against a hosted project. Needs 13_cleaning_jobs.sql and 0091_recurring_cleaning_jobs.sql.
-- Safe to run more than once (fixed ids and on conflict do nothing).
-- Covers all four recurring_types, linked series chains (shared series_id + next_cleaning_job_id),
-- open-ended / bounded / null effective_period ranges, and unscheduled Done/upcoming jobs.

insert into public.recurring_cleaning_jobs (
  id,
  cleaning_job_id,
  series_id,
  recurring_type_id,
  effective_period,
  next_cleaning_job_id
)
select
  v.id::uuid,
  v.cleaning_job_id::uuid,
  v.series_id::uuid,
  rt.id,
  v.effective_period::daterange,
  v.next_cleaning_job_id::uuid
from (values
  -- Series 1: Marlow Fenwick (property e2...0040) — Weekly, open-ended from Oct 2026.
  ('41000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-000000000117', '42000000-0000-0000-0000-000000000001', 'weekly',    '[2026-10-01,)',            'e3000000-0000-0000-0000-000000000136'),
  ('41000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000136', '42000000-0000-0000-0000-000000000001', 'weekly',    '[2026-10-01,)',            'e3000000-0000-0000-0000-000000000044'),
  ('41000000-0000-0000-0000-000000000003', 'e3000000-0000-0000-0000-000000000044', '42000000-0000-0000-0000-000000000001', 'weekly',    '[2026-10-01,)',            'e3000000-0000-0000-0000-000000000054'),
  ('41000000-0000-0000-0000-000000000004', 'e3000000-0000-0000-0000-000000000054', '42000000-0000-0000-0000-000000000001', 'weekly',    '[2026-10-01,)',            'e3000000-0000-0000-0000-000000000073'),
  ('41000000-0000-0000-0000-000000000005', 'e3000000-0000-0000-0000-000000000073', '42000000-0000-0000-0000-000000000001', 'weekly',    '[2026-10-01,)',            null),

  -- Series 2: Marlow Fenwick (property e2...0142) — Weekly, bounded Sep–Oct 2026.
  ('41000000-0000-0000-0000-000000000006', 'e3000000-0000-0000-0000-000000000240', '42000000-0000-0000-0000-000000000002', 'weekly',    '[2026-09-01,2026-10-31]',  'e3000000-0000-0000-0000-000000000227'),
  ('41000000-0000-0000-0000-000000000007', 'e3000000-0000-0000-0000-000000000227', '42000000-0000-0000-0000-000000000002', 'weekly',    '[2026-09-01,2026-10-31]',  'e3000000-0000-0000-0000-000000000189'),
  ('41000000-0000-0000-0000-000000000008', 'e3000000-0000-0000-0000-000000000189', '42000000-0000-0000-0000-000000000002', 'weekly',    '[2026-09-01,2026-10-31]',  null),

  -- Series 3: Quinn Hartwell (property e2...0004) — Bi-Weekly, bounded Nov–Dec 2026.
  ('41000000-0000-0000-0000-000000000009', 'e3000000-0000-0000-0000-000000000004', '42000000-0000-0000-0000-000000000003', 'bi_weekly', '[2026-11-01,2026-12-31]',  'e3000000-0000-0000-0000-000000000050'),
  ('41000000-0000-0000-0000-000000000010', 'e3000000-0000-0000-0000-000000000050', '42000000-0000-0000-0000-000000000003', 'bi_weekly', '[2026-11-01,2026-12-31]',  null),

  -- Series 4: Quinn Hartwell (property e2...0178) — Monthly, no effective period.
  ('41000000-0000-0000-0000-000000000011', 'e3000000-0000-0000-0000-000000000372', '42000000-0000-0000-0000-000000000004', 'monthly',   null,                       'e3000000-0000-0000-0000-000000000243'),
  ('41000000-0000-0000-0000-000000000012', 'e3000000-0000-0000-0000-000000000243', '42000000-0000-0000-0000-000000000004', 'monthly',   null,                       null),

  -- Series 5: Parker Bexley — Monthly, Confirmed upcoming job, open-ended from Dec 2026.
  ('41000000-0000-0000-0000-000000000013', 'e3000000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-000000000005', 'monthly',   '[2026-12-01,)',            null),

  -- Series 6: Jules Eastwood — Bi-Weekly, Confirmed upcoming job, bounded Dec 2026–Jun 2027.
  ('41000000-0000-0000-0000-000000000014', 'e3000000-0000-0000-0000-000000000003', '42000000-0000-0000-0000-000000000006', 'bi_weekly', '[2026-12-01,2027-06-30]',  null),

  -- Series 7 & 8: Eden Pemberton — Recurring (no definite next date), unscheduled Done and Booked.
  ('41000000-0000-0000-0000-000000000015', 'e3000000-0000-0000-0000-000000000066', '42000000-0000-0000-0000-000000000007', 'recurring', null,                       null),
  ('41000000-0000-0000-0000-000000000016', 'e3000000-0000-0000-0000-000000000078', '42000000-0000-0000-0000-000000000008', 'recurring', '(,2027-03-31]',            null)
) as v(id, cleaning_job_id, series_id, code, effective_period, next_cleaning_job_id)
join public.recurring_types rt on rt.code = v.code
on conflict (cleaning_job_id) do nothing;
```

2. **Register the seed file in `supabase/config.jsonc`.**
   - Find (anchor line `        "./seeds/25_cleaners_hours.sql"`):
```jsonc
        "./seeds/25_cleaners_hours.sql"
      ]
```
   - Replace with:
```jsonc
        "./seeds/25_cleaners_hours.sql",
        "./seeds/26_recurring_cleaning_jobs.sql"
      ]
```

3. **Create pgTAP seed test `supabase/tests/database/seed_recurring_cleaning_jobs.test.sql`.**

```sql
-- pgTAP: seeded recurring_cleaning_jobs rows load cleanly, cover all cadences, and are idempotent.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(*) from public.recurring_cleaning_jobs),
  16::bigint,
  'seed creates 16 recurring_cleaning_jobs rows'
);

select set_eq(
  $$select distinct rt.code
      from public.recurring_cleaning_jobs rj
      join public.recurring_types rt on rt.id = rj.recurring_type_id$$,
  $$values ('recurring'), ('weekly'), ('bi_weekly'), ('monthly')$$,
  'seeded recurring jobs cover all four recurring types'
);

select is(
  (select count(*)
     from public.recurring_cleaning_jobs rj
     join public.cleaning_jobs src on src.id = rj.cleaning_job_id
     join public.cleaning_jobs nxt on nxt.id = rj.next_cleaning_job_id
    where src.client_id <> nxt.client_id),
  0::bigint,
  'every linked next_cleaning_job_id belongs to the same client as the source job'
);

select ok(
  exists (
    select 1
      from public.recurring_cleaning_jobs rj
      join public.cleaning_jobs j on j.id = rj.cleaning_job_id
     where j.cleaning_status_id = '10000000-0000-0000-0000-000000000004'
       and rj.next_cleaning_job_id is null
  ),
  'at least one seeded Done recurring job has no next job scheduled yet'
);

select results_eq(
  $$select recurring_type_name
      from public.get_cleaning_jobs(
        p_recurring_type_ids => array['40000000-0000-0000-0000-000000000002']::uuid[],
        p_page_size => 100
      )
     where id = 'e3000000-0000-0000-0000-000000000073'$$,
  $$values ('Weekly'::text)$$,
  'get_cleaning_jobs returns and filters seeded recurring jobs'
);

-- Re-running the seed insert creates no duplicate rows.
insert into public.recurring_cleaning_jobs (
  id, cleaning_job_id, series_id, recurring_type_id, effective_period, next_cleaning_job_id
)
values (
  '41000000-0000-0000-0000-000000000013',
  'e3000000-0000-0000-0000-000000000001',
  '42000000-0000-0000-0000-000000000005',
  '40000000-0000-0000-0000-000000000004',
  '[2026-12-01,)',
  null
)
on conflict (cleaning_job_id) do nothing;

select is(
  (select count(*) from public.recurring_cleaning_jobs),
  16::bigint,
  'seeding recurring_cleaning_jobs twice creates no extra rows'
);

select * from finish();
rollback;
```

4. **Update documentation in `AGENTS.md` and `docs/architecture/0006-Local-Seed-Data.md`.**
   - In `AGENTS.md`:
     - Find (anchor line `invoice_templates/tidy-team-<variant>.html`):
```
                               invoice_templates/tidy-team-<variant>.html), 23_invoices, 25_cleaners_hours, plus invoice_assets/ (seeded into Storage bucket
```
     - Replace with:
```
                               invoice_templates/tidy-team-<variant>.html), 23_invoices, 25_cleaners_hours, 26_recurring_cleaning_jobs, plus invoice_assets/ (seeded into Storage bucket
```
   - In `docs/architecture/0006-Local-Seed-Data.md`:
     - Find (anchor line `  12. \`supabase/seeds/invoice_assets/<company id>/\`:`):
```markdown
  12. `supabase/seeds/invoice_assets/<company id>/`: Storage objects uploaded into the `invoice-assets` bucket by `supabase start` and `supabase db reset --yes` via `storage.buckets."invoice-assets".objects_path` in `supabase/config.jsonc` (The Tidy Team's `logo.png` and `Figtree-Variable.woff2`, plus Maids in Pink's `logo.png`; Diamond MIP has no `logo.png` so the no-icon path stays exercised, T3C-B82/F83).
```
     - Replace with:
```markdown
  12. `25_cleaners_hours.sql` and `26_recurring_cleaning_jobs.sql`: capacity hours for the ten roster cleaners and 16 recurring job links across all four `recurring_types` (including linked series chains and unscheduled `Done`/upcoming jobs, T3C-S114).
  13. `supabase/seeds/invoice_assets/<company id>/`: Storage objects uploaded into the `invoice-assets` bucket by `supabase start` and `supabase db reset --yes` via `storage.buckets."invoice-assets".objects_path` in `supabase/config.jsonc` (The Tidy Team's `logo.png` and `Figtree-Variable.woff2`, plus Maids in Pink's `logo.png`; Diamond MIP has no `logo.png` so the no-icon path stays exercised, T3C-B82/F83).
```

**Gate (Full for S114):** `pnpm db:reset && pnpm test:db`
**Expect:** `26_recurring_cleaning_jobs.sql` loads cleanly during `pnpm db:reset`; `pnpm test:db` outputs `Result: PASS` across all suites including `seed_recurring_cleaning_jobs.test.sql` and `seed_cleaning_jobs.test.sql`.

---

## Rollback

- Remove `supabase/seeds/26_recurring_cleaning_jobs.sql` and `supabase/tests/database/seed_recurring_cleaning_jobs.test.sql`.
- Revert `supabase/config.jsonc`, `AGENTS.md`, and `docs/architecture/0006-Local-Seed-Data.md`, then run `pnpm db:reset`.

## Conventional commits

Branch: `feat/T3C-S114-Seed-Recurring-Cleaning-Jobs` from `main` (or add to `feat/T3C-B111-F112-F113-Recurring-Cleaning-Jobs` if landing together).

1. `feat(db): seed recurring_cleaning_jobs demo data` (`supabase/seeds/26_recurring_cleaning_jobs.sql`, `supabase/config.jsonc`) — `Refs: T3C-S114`
2. `test(db): verify recurring_cleaning_jobs seed` (`supabase/tests/database/seed_recurring_cleaning_jobs.test.sql`) — `Refs: T3C-S114`
3. `docs(agents): document recurring_cleaning_jobs seed` (`AGENTS.md`, `docs/architecture/0006-Local-Seed-Data.md`) — `Refs: T3C-S114`

PR title: `feat(db): seed recurring cleaning jobs demo data`
