# T3C-B28 T3C-S29 Add the invoice_statuses table and seed it

> **Status: PENDING REVIEW.** Not approved for implementation until the owner removes this line.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

Source: sprint sheet `The Tidy Team - Digital Platforms Sprint - Sprint 2_ Nov-23-27-2026'.csv`.

- **T3C-B28** (Backend, Highest): "As a finance user, I want a list of invoice statuses, so that I can track which invoices are still to be paid." Acceptance: table `invoice_statuses` with columns `id`, `name`; `name` is required and unique.
- **T3C-S29** (Seed, High, needs T3C-B28): "As a finance user, I want the invoice statuses ready, so that invoices can move from draft to paid." Acceptance: after seeding, `invoice_statuses` holds Draft, Sent, Paid (and Void, added by the owner); rows are inserted in that order; running the seed twice creates no duplicates.

`invoices.invoice_status_id` (T3C-B31, `.claude/plans/T3C-B31-Invoices-Table.md`) defaults to Draft, so the Draft row needs a known id.

## Facts (verified 2026-12-04)

1. Branch is `main`. The newest migration is `supabase/migrations/0052_get_cleaning_jobs_pets.sql`; this plan adds `0053_invoice_statuses.sql`. The three invoice plans use `0053` (statuses), `0054` (company invoice details) and `0055` (templates) in the templates plan, and `0056` (invoices); numbers 0013 to 0017, 0030, 0033 to 0035 and 0037 to 0039 are unused gaps, do not fill them.
2. No migration, seed, test or type mentions `invoice` yet.
3. Seeds are one file per table, numbered in load order, and listed in `seed.sql_paths` in `supabase/config.jsonc` (lines 82 to 102); the last entry is `./seeds/19_preferred_cleaners.sql`. `invoice_statuses` references nothing, so it becomes `20_invoice_statuses.sql`. `supabase/seeds/04_cleaning_statuses.sql` is the seed pattern. The `20000000-` id prefix is free in `supabase/`.
4. `AGENTS.md` (Layout, the `seeds/` line) and `docs/architecture/0006-Local-Seed-Data.md` (list of seed files) list every seed file and must gain `20_invoice_statuses`.

- Pattern to copy: `supabase/migrations/0012_cleaning_statuses.sql` (RLS on, `revoke all` from `anon, authenticated`, explicit `grant`, four policies calling `(select public.has_permission('<table>', '<action>'))`, three `app_permissions` rows: Admin `30000000-0000-0000-0000-000000000001` and Super Admin `…0003` read and write, User `…0002` reads only). `rbac.test.sql` fails if a table has no row for a role. Foreign keys get an index, as in `0022_cleaning_jobs.sql`.
- A new sign-up has no role (`0040_signup_no_default_role.sql`), so a pgTAP test that creates `auth.users` must give them a role (`supabase/tests/database/cleaning_statuses.test.sql` shows how).
- `pnpm db:reset` runs `supabase db reset && pnpm db:types`, so it regenerates `src/types/database.types.ts` (generated; never hand-edit). `pnpm test:db` runs `supabase test db`.
- `git status` at plan time shows `M deno.lock`. It is not part of this work: leave it and never stage it.

## Decisions already made (do not reopen)

- **A fourth status, Void, is added by the owner** (the sheet says exactly Draft, Sent, Paid; update the sheet). Void is for an invoice that was sent and turned out to be wrong: it is cancelled, not deleted, so the record and its number stay. It is the usual accounting term (a credit note is the other route, not planned here). The statuses are Draft, Sent, Paid, Void.
- **The four seeded rows have fixed ids** (`20000000-0000-0000-0000-00000000000{1..4}` for Draft, Sent, Paid, Void) so `invoices` can default to the Draft id as a literal. The ids sort in the insert order; there is no sort column because the story lists only `id` and `name`.
- **Columns are exactly those in the story**, in the story order. No `created_at`, `sort_order` or `color_motif`.
- **Access**: Admin and Super Admin read and write; User reads only; `anon` gets nothing. Four policies plus three `app_permissions` rows, in the same migration. No per-user ownership, so no user-isolation test beyond role checks.
- **Required text** is `not null` and rejects blank or whitespace-only values.
- **Seed is idempotent** with `on conflict (id) do nothing`.
- **No UI** in this plan.

### Open questions (do not block)

1. No sort column: display order relies on the fixed ids. Should a `sort_order` be added when an invoice list needs a status order?
2. Pages (list, create, edit) are not planned. Add them if Finance asks to edit statuses.
3. UAT and production need the four statuses loaded for the Draft default to work (out of scope here).

## Out of scope

- Other invoice tables (T3C-B31 invoices, T3C-B30 invoice templates) and the starting templates (T3C-S32).
- UI pages, Playwright e2e specs, Vitest tests.
- Loading data into UAT or production.

## Steps

Working directory for every command: the repo root (`dispatch-tracker`).

### Step 0. Branch and baseline

```bash
git status --short && git switch -c feat/T3C-B28-S29-Invoice-Statuses-Table && pnpm db:start
```

**Gate:** `git branch --show-current && ls supabase/migrations | tail -1`
**Expect:** `feat/T3C-B28-S29-Invoice-Statuses-Table`, then `0052_get_cleaning_jobs_pets.sql`. `git status --short` may list only `M deno.lock` and untracked or modified plan files; anything else, or a different last migration: stop and report.

### Step 1. Migration (create file)

Create `supabase/migrations/0053_invoice_statuses.sql` with exactly this content:

```sql
-- 0053_invoice_statuses: the life-cycle statuses of an invoice.

create table public.invoice_statuses (
  id   uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  constraint invoice_statuses_name_key unique (name)
);


-- RLS on, deny by default. Anon gets nothing; authenticated gets what is granted below.
alter table public.invoice_statuses enable row level security;

revoke all on public.invoice_statuses from anon, authenticated;
grant select, insert, update, delete on public.invoice_statuses to authenticated;

-- Access comes from app_permissions: one policy per action.
create policy invoice_statuses_select
  on public.invoice_statuses for select to authenticated
  using ((select public.has_permission('invoice_statuses', 'read')));

create policy invoice_statuses_insert
  on public.invoice_statuses for insert to authenticated
  with check ((select public.has_permission('invoice_statuses', 'create')));

create policy invoice_statuses_update
  on public.invoice_statuses for update to authenticated
  using ((select public.has_permission('invoice_statuses', 'update')))
  with check ((select public.has_permission('invoice_statuses', 'update')));

create policy invoice_statuses_delete
  on public.invoice_statuses for delete to authenticated
  using ((select public.has_permission('invoice_statuses', 'delete')));

-- Permission matrix for this table: Admin and Super Admin read and write, User reads only.
insert into public.app_permissions (role_id, resource, "read", "create", "update", "delete") values
  ('30000000-0000-0000-0000-000000000001', 'invoice_statuses', true, true,  true,  true),
  ('30000000-0000-0000-0000-000000000002', 'invoice_statuses', true, false, false, false),
  ('30000000-0000-0000-0000-000000000003', 'invoice_statuses', true, true,  true,  true);
```

### Step 2. Seed (create file)

Create `supabase/seeds/20_invoice_statuses.sql` with exactly this content:

```sql
-- Local development seed: invoice statuses. NEVER run against a hosted project.

-- Reference data: invoice statuses, in life-cycle order. Fixed ids: invoices defaults to Draft.
-- Safe to run more than once.
insert into public.invoice_statuses (id, name) values
  ('20000000-0000-0000-0000-000000000001', 'Draft'),
  ('20000000-0000-0000-0000-000000000002', 'Sent'),
  ('20000000-0000-0000-0000-000000000003', 'Paid'),
  ('20000000-0000-0000-0000-000000000004', 'Void')
on conflict (id) do nothing;
```

### Step 3. Register the seed (edit `supabase/config.jsonc`)

Find (exactly once):

```
        "./seeds/19_preferred_cleaners.sql"
```

Replace with:

```
        "./seeds/19_preferred_cleaners.sql",
        "./seeds/20_invoice_statuses.sql"
```

### Step 4. pgTAP test (create file)

Create `supabase/tests/database/invoice_statuses.test.sql` with exactly this content:

```sql
-- pgTAP: invoice_statuses. RLS, access, constraints, seed.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Seed (runs after db:reset): Draft, Sent, Paid, Void in order, and no duplicates on re-run.
-- Only check the seeded fixed ids (other tests may add statuses).
select results_eq(
  $$select name from public.invoice_statuses where id in ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000004') order by id$$,
  $$values ('Draft'), ('Sent'), ('Paid'), ('Void')$$,
  'seed creates the four invoice statuses in order'
);

insert into public.invoice_statuses (id, name) values
  ('20000000-0000-0000-0000-000000000001', 'Draft'),
  ('20000000-0000-0000-0000-000000000002', 'Sent'),
  ('20000000-0000-0000-0000-000000000003', 'Paid'),
  ('20000000-0000-0000-0000-000000000004', 'Void')
on conflict (id) do nothing;

select is(
  (select count(*) from public.invoice_statuses where id in ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000004')),
  4::bigint,
  'seeding twice creates no duplicate invoice statuses'
);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('cccccccc-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'carol@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). Give the test users a role: User for all, then Admin for Carol.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;

update public.profiles set role_id = '30000000-0000-0000-0000-000000000001' where id = 'cccccccc-0000-0000-0000-00000000000c';

-- Fixture rows, inserted as the table owner (bypasses RLS).
insert into public.invoice_statuses (name) values ('Test Invoice Status');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.invoice_statuses'::regclass),
  'invoice_statuses has RLS enabled'
);

set local role anon;
select throws_ok(
  $$select count(*) from public.invoice_statuses$$,
  '42501',
  null,
  'anon is denied select on invoice_statuses'
);
reset role;

-- Act as Carol (Admin role): can write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$insert into public.invoice_statuses (name) values ('Admin Invoice Status')$$,
  'an Admin can insert into invoice_statuses'
);
reset role;

-- Act as Alice (User role): can read, cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
select ok(
  (select count(*) from public.invoice_statuses) >= 1,
  'a User can read invoice_statuses'
);

select throws_ok(
  $$insert into public.invoice_statuses (name) values ('Alice Invoice Status')$$,
  '42501',
  null,
  'a User cannot insert into invoice_statuses'
);

select lives_ok(
  $$update public.invoice_statuses set id = id$$,
  'a User update is silently filtered by RLS'
);

select lives_ok(
  $$delete from public.invoice_statuses$$,
  'a User delete is silently filtered by RLS'
);
reset role;

select ok(
  (select count(*) from public.invoice_statuses) >= 1,
  'rows survive the User update and delete attempts'
);

-- Constraints (as owner).
select throws_ok(
  $$insert into public.invoice_statuses (name) values ('Test Invoice Status')$$,
  '23505',
  null,
  'name must be unique'
);

select throws_ok(
  $$insert into public.invoice_statuses (name) values (null)$$,
  '23502',
  null,
  'name is required'
);

select throws_ok(
  $$insert into public.invoice_statuses (name) values ('   ')$$,
  '23514',
  null,
  'name cannot be blank'
);

select * from finish();
rollback;
```

### Step 5. Gate

```bash
pnpm db:reset && grep -c "invoice_statuses" src/types/database.types.ts && pnpm test:db
```

**Expect:** `db:reset` exits 0 with no SQL error, applies `0053_invoice_statuses.sql` and loads `20_invoice_statuses.sql`; `grep` prints a number greater than `0`; every test file reports `ok`, the summary ends with `Result: PASS`, and `invoice_statuses.test.sql` runs 13 tests (`rbac.test.sql` and `rls.test.sql` still pass). If a test fails, stop and report; do not edit the test or the migration to make it pass.

### Step 6. Docs (edit `AGENTS.md` and `docs/architecture/0006-Local-Seed-Data.md`)

In `AGENTS.md`, find (exactly once):

```
                               19_preferred_cleaners
```

Replace with:

```
                               19_preferred_cleaners, 20_invoice_statuses
```

In `docs/architecture/0006-Local-Seed-Data.md`, find (exactly once):

```
  6. `19_preferred_cleaners.sql`.
```

Replace with:

```
  6. `19_preferred_cleaners.sql`.
  7. `20_invoice_statuses.sql`: the invoice statuses Draft, Sent, Paid and Void, with fixed ids.
```

**Gate:** `grep -c "20_invoice_statuses" AGENTS.md docs/architecture/0006-Local-Seed-Data.md supabase/config.jsonc`
**Expect:** three lines, each ending in `:1`.

### Step 7. Final gate

```bash
pnpm typecheck && pnpm lint && pnpm format:check && git status --short
```

**Expect:** the three commands exit 0, and `git status --short` lists only: `supabase/migrations/0053_invoice_statuses.sql`, `supabase/seeds/20_invoice_statuses.sql`, `supabase/config.jsonc`, `supabase/tests/database/invoice_statuses.test.sql`, `src/types/database.types.ts`, `AGENTS.md`, `docs/architecture/0006-Local-Seed-Data.md`, this plan file and the pre-existing `deno.lock`. Anything else: stop and report.

## Rollback

- Before commit: `git switch main && git branch -D feat/T3C-B28-S29-Invoice-Statuses-Table`, then `pnpm db:reset`.
- After merge, if a hosted DB already has `0053_invoice_statuses.sql`: add a new migration that deletes `app_permissions` rows where `resource = 'invoice_statuses'` and drops `public.invoice_statuses`. Never edit or delete an applied migration. Stop and ask first if other tables already reference it (`invoices`).

## Conventional commits

Branch: `feat/T3C-B28-S29-Invoice-Statuses-Table` (from `main`). Stage explicit paths only. Each commit leaves the suites green. Every commit ends with:

```
Refs: T3C-B28, T3C-S29

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
```

1. `feat(db): add invoice_statuses table with role-based RLS`
   Files: `supabase/migrations/0053_invoice_statuses.sql`, `src/types/database.types.ts`
2. `feat(db): seed the invoice statuses`
   Files: `supabase/seeds/20_invoice_statuses.sql`, `supabase/config.jsonc`
3. `test(db): cover invoice_statuses constraints and access`
   Files: `supabase/tests/database/invoice_statuses.test.sql`
4. `docs(agents): list the invoice statuses seed`
   Files: `AGENTS.md`, `docs/architecture/0006-Local-Seed-Data.md`
5. `docs(plans): add T3C-B28 T3C-S29 plan`
   Files: `.claude/plans/T3C-B28-S29-Invoice-Statuses-Table.md`

Commit 4 touches `docs/`, which has no scope; use `agents` because `AGENTS.md` is in it.

PR title: `feat(db): add invoice_statuses table and seed` (body from `.github/pull_request_template.md`, ending with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`). Merge with a normal merge commit.
