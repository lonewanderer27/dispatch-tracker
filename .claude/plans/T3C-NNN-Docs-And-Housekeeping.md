# T3C-NNN Fix doc drift, consolidate README into AGENTS and small housekeeping

> **Seed file names changed on 2026-12-03.** The seeds are now one file per table, numbered in load order, and `config.jsonc` lists them. Mapping from the old names used below: `02_reference_data.sql` is now `02_companies.sql`, `03_cleaning_types.sql`, `04_cleaning_statuses.sql`, `05_property_types.sql`, `06_areas.sql` and `07_items.sql`; `03_roster.sql` is now `08_clients.sql`, `09_contacts.sql`, `10_cleaners.sql` and `11_company_cleaners.sql`; `04_cleaning_jobs.sql` is now `12_properties.sql` to `16_cleaning_feedbacks.sql` (its clients and contacts moved to `08` and `09`); `05_cleaning_job_areas_items.sql` is now `17_cleaning_job_areas.sql` and `18_cleaning_job_items.sql`; `06_preferred_cleaners.sql` is now `19_preferred_cleaners.sql`. Where a step says to add rows to `02_reference_data.sql`, add them to the file for that table, or to a new file numbered after the tables it references and registered in `config.jsonc`. The body below is unchanged from when the plan was written.

> **Implementer**: Follow the steps in order. Run every gate and compare with "Expect". Stop and report (do not fix) on any mismatch with the Facts or a gate's Expect. Do not `git add -A`, commit or push unless asked.

## Why

Small inconsistencies found in a layout review: two ADRs share number 0010, the README describes a button that no longer exists, lists the layout out of date and repeats what `AGENTS.md` should own, Vitest output is untracked, and a file name does not match its export. The README becomes a short developer entry point (prerequisites, setup, accounts, scripts); `AGENTS.md` becomes the detailed guide (conventions, layout, ADR index, "adding a table" checklist).

## Facts (verified 2026-12-03)

1. `docs/architecture/` has two files numbered 0010: `0010-Branding.md` (2026-11-28, header uses `- Ticket:` bullets) and `0010-E2E-Test-Scope.md` (2026-12-01, header uses bold `**Ticket:**` lines). `0012` is free (0011 is `0011-Create-Cleaning-Job-Function.md`; `0013-Feature-Hooks-Utils-Folders.md` already exists, merged in PR #25).
2. `README.md` (119 lines) holds: intro and a stale "Sample domain" line (`profiles`, edge function), Prerequisites, Setup, seeded accounts, a one-paragraph ADR index on line 34 (links 0010 E2E but neither `0010-Branding.md` nor 0013), Scripts, a Layout block (lines 55-98, stale: lists migrations 0001-0008 only, omits `brand/`, `cleaner/`, `maps/`), "How to add a new table" (lines 100-107), "The integration button" (lines 109-113) and Notes (lines 115-118).
3. `grep -rn "Invoke edge function" src` finds nothing: the integration button is gone.
4. `AGENTS.md` line 7 says setup, scripts, layout and the add-a-table checklist live in `README.md`. Line 29 says "(see the README checklist)". Line 31 says to update `README.md` when the layout changes. Line 52 says the ADR file is linked from `README.md`. The Conventions bullet on `src/shared/` lists only `supabase.ts`, `ui/`, `color-motif/`, `company/`, `featureModule.ts`. The sections are Overview, Commands, Conventions, E2E Test Convention, Plans, Git.
5. `src/shared/` holds `supabase.ts`, `featureModule.ts` and the folders `auth/`, `brand/`, `cleaner/`, `color-motif/`, `company/`, `maps/`, `search/`, `time-zone/`, `ui/`. `src/app/` holds `App.tsx`, `features.ts`, `providers/`, `RoleGate.tsx`, `RoleGate.test.tsx`.
6. Plans that cite the old E2E ADR path or `RoleGate` (`T3C-NNN-Lean-E2E-Suite.md`, `T3C-NNN-Brand-Design-System.md`, `T3C-F48-Create-Cleaning-Job-Save.md`, `T3C-B39-Backend-Signup-No-Default-Role.md`) are records and stay as they are.
7. `.vitest/` is untracked (git status `?? .vitest/`) and not in `.gitignore`.
8. `src/app/RoleGate.tsx` exports only `RoleOutlet`. Importers: `src/app/App.tsx` (`import { RoleOutlet } from '@/app/RoleGate'`) and `src/app/RoleGate.test.tsx` (`await import('@/app/RoleGate')`). `docs/architecture/0001-Role-Based-Access.md` line 65 mentions `src/app/RoleGate.tsx`.
9. `pnpm exec prettier --check AGENTS.md README.md` passes today.

## Decisions already made (do not reopen)

- Rename the E2E ADR to `0012-E2E-Test-Scope.md` (it is the later one). The Branding ADR keeps 0010. Rewrite the E2E ADR header to the bullet format of the others.
- The README keeps only: title and one-line description, Prerequisites, Setup, seeded accounts (plus one line on the no-role sign-up), Scripts, and a "More" section linking `AGENTS.md` and `docs/architecture`. It is given in full in Step 5.
- `AGENTS.md` takes over, updated: the Layout block, the ADR index (now complete, 0001-0013), the "Adding a table" checklist and the roles note. The "integration button" section and the stale "Sample domain" line are dropped (the edge function itself is untouched).
- `AGENTS.md` stays the most detailed document. `README.md` must not repeat its layout, checklist or ADR index.
- Rename `RoleGate.tsx` / `RoleGate.test.tsx` to `RoleOutlet.tsx` / `RoleOutlet.test.tsx`; update importers and the one ADR mention. (ADR 0001 is edited because it points at a file that would no longer exist.)
- Leave `.claude/plans/supabase-refine-starter.md` as is (historical record, no ticket).

**Open question (does not block):** whether the prototype `exchange-rate` edge function and `e2e/stub-exchange-server.ts` should stay at all; see `T3C-NNN-Remove-Test-Edge-Function.md`. If they go, drop the `functions/exchange-rate/` line from the Layout block, the `test:fn` row and the Deno prerequisite then.

## Out of scope

- Any code change other than the rename.
- Renaming implemented plans.
- Editing other ADRs, other plans, or the `.github` folder.

## Steps

**Step 0: baseline**

```bash
pnpm lint && pnpm typecheck && pnpm test
```

Expect: all pass. Note the Vitest test count.

**Step 1: renumber the E2E ADR**

```bash
git mv docs/architecture/0010-E2E-Test-Scope.md docs/architecture/0012-E2E-Test-Scope.md
```

In `docs/architecture/0012-E2E-Test-Scope.md` find the first 6 lines:

```
# 0010 E2E Test Scope

**Ticket:** T3C-NNN
**Plan:** .claude/plans/T3C-NNN-Lean-E2E-Suite.md
**Date:** 2026-12-01
**Status:** Implemented
```

Replace with:

```
# 0012 E2E test scope

- Ticket: T3C-NNN
- Plan: `.claude/plans/T3C-NNN-Lean-E2E-Suite.md`
- Date: 2026-12-01
- Status: implemented
```

Gate: `ls docs/architecture | grep "^001[023]"; pnpm exec prettier --check docs/architecture/0012-E2E-Test-Scope.md`
Expect: `0010-Branding.md`, `0011-Create-Cleaning-Job-Function.md`, `0012-E2E-Test-Scope.md`, `0013-Feature-Hooks-Utils-Folders.md` listed (no second 0010); Prettier passes. (`README.md` still links the old path until Step 5; that is expected.)

**Step 2: ignore Vitest output.** In `.gitignore` find

```
node_modules
dist
```

replace with

```
node_modules
.vitest
dist
```

Gate: `git status --short | grep vitest; echo "exit=$?"`
Expect: prints nothing, `exit=1`.

**Step 3: rename `RoleGate` to `RoleOutlet`**

```bash
git mv src/app/RoleGate.tsx src/app/RoleOutlet.tsx
git mv src/app/RoleGate.test.tsx src/app/RoleOutlet.test.tsx
sed -i '' "s#@/app/RoleGate#@/app/RoleOutlet#g" src/app/App.tsx src/app/RoleOutlet.test.tsx
sed -i '' "s#src/app/RoleGate.tsx#src/app/RoleOutlet.tsx#g" docs/architecture/0001-Role-Based-Access.md
```

If `RoleOutlet.test.tsx` has a `describe('RoleGate'` title, change it to `describe('RoleOutlet'` (one edit; skip if absent).

Gate: `grep -rn "RoleGate" src docs README.md AGENTS.md; echo "exit=$?"; pnpm lint && pnpm typecheck && pnpm test`
Expect: grep prints nothing, `exit=1`; all pass with the same test count as Step 0.

**Step 4: `AGENTS.md` takes over the layout, ADR index and checklist.** Apply these six find/replace edits to `AGENTS.md`.

4a. Find:

```
Setup, scripts, layout and the "how to add a new table" checklist are in `README.md`; do not duplicate them here.
```

Replace with:

```
Prerequisites, setup, seeded accounts and scripts are in `README.md`; do not duplicate them here. The code layout, the architecture decision index and the "adding a table" checklist are below, in this file.
```

4b. Find:

```
`src/shared/` holds code used by two or more features (`supabase.ts`, `ui/`, `color-motif/`, `company/`, `featureModule.ts`).
```

Replace with:

```
`src/shared/` holds code used by two or more features (see Layout).
```

4c. Find `(see the README checklist)` and replace with `(see Adding a table)`.

4d. Find:

```
- Update `README.md` when a script, the layout or a setup step changes. Edit `AGENTS.md` only when a convention or command changes.
```

Replace with:

```
- Update `README.md` when a script, a prerequisite or a setup step changes (it stays short: no layout, no checklists, no decision index). Update `AGENTS.md` when a convention, a command or the layout changes.
```

4e. Find:

```
and `README.md` links to it.
```

Replace with:

```
and the Architecture decisions list in `AGENTS.md` links to it.
```

4f. Insert the three new sections before `## E2E Test Convention`. Find the single line:

```
## E2E Test Convention
```

Replace with the following (everything between the outer four-backtick fences, which are not part of the file; the block ends with the original heading line):

````
## Layout

```
supabase/
  config.jsonc                 local stack config (auth, functions, realtime)
  migrations/                  NNNN_<name>.sql, applied in order (tables, RLS, has_permission(), RPCs)
  seeds/                       local dev data, loaded in order by db:reset: 01_users, 02_reference_data, 03_roster, 04_cleaning_jobs (anonymised demo jobs), 05_cleaning_job_areas_items
  functions/exchange-rate/     edge function + Deno tests; EXCHANGE_API_URL points it at the e2e stub (see supabase/functions/.env.example)
  tests/database/              pgTAP tests
src/
  main.tsx                     entry point, mounts src/app/App.tsx
  app/                         composition only, imports features
    App.tsx                    Refine, layout and the routes of every feature
    features.ts                the feature list (its order is the sidebar order)
    RoleOutlet.tsx             the no-access notice for a user without a role
    providers/                 Refine data/live, auth and access control providers
  features/<feature>/          one folder per feature: areas, cleaners, cleaning-jobs, cleaning-statuses,
                               cleaning-types, clients, companies, contacts, dashboard,
                               items, profile, users. Never imports another feature.
    routes.tsx                 the feature's Refine resource and <Route> tree (a FeatureModule)
    pages/                     only List, Create, Edit and Show pages, and their tests
    components/                any other component of the feature (filter bars, modals, pickers)
    api/                       data access, one function per file (takes the client as an argument), with its own test
    hooks/                     React hooks, one per file (use*.ts) with its own test
    utils/                     pure helpers (formatters, builders, predicates, constants, query keys) and their tests
  shared/                      used by two or more features; never imports a feature
    supabase.ts                typed client and AppSupabaseClient
    featureModule.ts           the { resource, routes } contract each feature exports
    auth/                      role ids and role checks (roles.ts), used by the access control provider and pages
    ui/                        generic UI wrappers (Card) and AppHeader, the top bar with the profile link
    brand/                     brand theme (theme.ts), BrandTitle, Sparkle, fonts and brand.css
    cleaner/                   cleaner display order helper (cleanerOrder)
    color-motif/               the pill colour palette (COLOR_MOTIFS), ColorMotifSelect, ColorMotifTag
    company/                   CompanyTag, the company pill
    maps/                      AddressLink and googleMapsUrl (Google Maps links)
    search/                    the list search box and filter helper (SearchBar, searchFilters)
    time-zone/                 the preferred time zone: usePreferredTimeZone, TimeZonePicker, formatSchedule
  types/                       generated DB types + helpers (db.ts)
  test/setup.ts                Vitest setup
e2e/                           Playwright specs, global.setup.ts (one sign-in per role), constants.ts and the Frankfurter stub
```

## Architecture decisions

One numbered file each in [docs/architecture](docs/architecture). Add the next free number when a plan makes a major architectural change.

- Access control: [0001 Role-based access](docs/architecture/0001-Role-Based-Access.md). Users page: [0002 User management](docs/architecture/0002-User-Management.md).
- Cleaning jobs: [0003 Data model](docs/architecture/0003-Cleaning-Job-Data-Model.md), [0004 List function and hooks](docs/architecture/0004-Cleaning-Jobs-List-Function.md), [0005 Preferred time zone](docs/architecture/0005-Preferred-Time-Zone.md), [0011 Create cleaning job function](docs/architecture/0011-Create-Cleaning-Job-Function.md).
- Local data: [0006 Seed data](docs/architecture/0006-Local-Seed-Data.md). Pill colours: [0007 Color motifs](docs/architecture/0007-Color-Motifs.md).
- Code layout: [0008 Feature folders](docs/architecture/0008-Feature-Folders.md), [0013 Feature sub-folders](docs/architecture/0013-Feature-Hooks-Utils-Folders.md). Todos removal: [0009 Remove todos](docs/architecture/0009-Remove-Todos.md).
- Look: [0010 The Tidy Team branding](docs/architecture/0010-Branding.md). Tests: [0012 E2E test scope](docs/architecture/0012-E2E-Test-Scope.md).

## Adding a table

1. Migration: `supabase migration new add_<table>` and write the `create table`.
2. RLS: enable RLS on the table, then add explicit `grant`s and policies. Anon gets nothing by default. Policies call `has_permission('<table>', '<action>')`, and the same migration inserts the table's rows in `app_permissions` (Admin and Super Admin read and write, User reads only). `rbac.test.sql` fails if a table has no row for a role.
3. pgTAP: add a test under `supabase/tests/database/` that proves isolation (user A cannot read or write user B's rows).
4. Types: `pnpm db:reset`, which regenerates `src/types/database.types.ts`.
5. Feature: create `src/features/<table>/` as described in Conventions, using `useTable`, `useForm` and `useShow` with `Tables<'<table>'>`, and a `routes.tsx` that exports a `FeatureModule` (follow `src/features/areas/routes.tsx`). Add it to the `features` array in `src/app/features.ts`; its position there is its place in the sidebar.
6. Run `pnpm test:all`.

Roles are Admin, User and Super Admin. `profiles.role_id` is column-protected: only a Super Admin changes it, from the Users page. Admin can modify every dispatch table but not `roles` or `app_permissions`; only Super Admin can modify those two. A new sign-up has **no role** and sees nothing until a Super Admin gives one (see [0001](docs/architecture/0001-Role-Based-Access.md)). Anonymous sign-in is off.

## E2E Test Convention
````

Gate: `pnpm exec prettier --check AGENTS.md; grep -c "README checklist" AGENTS.md; grep -n "^## " AGENTS.md`
Expect: Prettier passes; `0`; the headings in order are Overview, Commands, Conventions, Layout, Architecture decisions, Adding a table, E2E Test Convention, Plans, Git. If Prettier fails, run `pnpm exec prettier --write AGENTS.md` and report what changed.

**Step 5: replace `README.md` with the short version.** Overwrite `README.md` with exactly this content (the 4-backtick fence is not part of the file):

````markdown
# Dispatch Tracker

Dispatch tracker for The Tidy Team Cleaning: React 19, Vite, Ant Design 5, Refine, react-router 7 and a local-first Supabase stack (Docker).

## Prerequisites

- Node 24+, pnpm 10
- Docker (OrbStack or Docker Desktop) running. Local Supabase needs it.
- Deno 2, for the edge function tests (`brew install deno`, check with `deno --version`)
- Playwright Chromium, for the e2e tests. It is a separate browser download, installed in the setup below.

## Setup

```bash
pnpm install
pnpm exec playwright install chromium  # one-time browser download (repeat after a Playwright upgrade)
pnpm db:start                 # starts the local Supabase stack (first run pulls images)
pnpm exec supabase status     # copy API URL and anon key into .env.local
cp .env.example .env.local    # then fill VITE_SUPABASE_ANON_KEY
pnpm db:reset                 # applies migrations, loads supabase/seeds, regenerates types
pnpm dev                      # http://127.0.0.1:5173
```

Seeded local accounts (local only, never on a hosted project):

| Email                    | Password                  | Role        |
| ------------------------ | ------------------------- | ----------- |
| `admin@example.com`      | `admin-password-123`      | Admin       |
| `user@example.com`       | `user-password-123`       | User        |
| `superadmin@example.com` | `superadmin-password-123` | Super Admin |

A new sign-up has no role and sees nothing until a Super Admin gives one on the Users page.

## Scripts

| Script                         | What it does                                               |
| ------------------------------ | ---------------------------------------------------------- |
| `pnpm dev`                     | Vite dev server                                            |
| `pnpm build`                   | Typecheck and production build                             |
| `pnpm typecheck`               | `tsc -b`                                                   |
| `pnpm lint`                    | ESLint (typed rules)                                       |
| `pnpm format` / `format:check` | Prettier                                                   |
| `pnpm test`                    | Vitest unit and component tests (offline, mocked Supabase) |
| `pnpm db:start` / `db:stop`    | Start or stop the local stack                              |
| `pnpm db:reset`                | Reset DB from migrations and seed, then regenerate types   |
| `pnpm db:types`                | Regenerate `src/types/database.types.ts`                   |
| `pnpm test:db`                 | pgTAP tests (`supabase test db`)                           |
| `pnpm test:fn`                 | Deno tests for the edge function (no network)              |
| `pnpm test:e2e`                | Playwright end-to-end tests                                |
| `pnpm test:all`                | Lint, typecheck, unit, db, fn and e2e                      |

## More

- [AGENTS.md](AGENTS.md): conventions, code layout, the "add a new table" checklist, the e2e rules and the git workflow. It is the detailed guide for people and AI agents.
- [docs/architecture](docs/architecture): one numbered decision record per architecture change.
````

Gate: `wc -l < README.md; grep -n "integration button\|Invoke edge function\|0010-E2E\|RoleGate" README.md; echo "exit=$?"; pnpm exec prettier --check README.md AGENTS.md`
Expect: `55` lines; grep prints nothing, `exit=1`; Prettier passes.

**Step 6: final gate**

```bash
grep -rn "0010-E2E\|RoleGate" README.md AGENTS.md docs src; echo "exit=$?"
pnpm lint && pnpm typecheck && pnpm test
```

Expect: grep prints nothing, `exit=1`; all pass with the same test count as Step 0.

## Rollback

`git revert` the commit(s). Nothing here touches data.

## Conventional commits

1. `docs(agents): renumber the E2E ADR to 0012`. Files: `docs/architecture/0010-E2E-Test-Scope.md` (deleted by the rename), `docs/architecture/0012-E2E-Test-Scope.md`. Footer: `Refs: T3C-NNN`.
2. `chore(web): ignore Vitest output`. Files: `.gitignore`. Footer: `Refs: T3C-NNN`.
3. `refactor(web): rename RoleGate to RoleOutlet`. Files: `src/app/RoleOutlet.tsx`, `src/app/RoleOutlet.test.tsx`, `src/app/App.tsx`, `docs/architecture/0001-Role-Based-Access.md` (plus the two deleted `RoleGate` paths). Footer: `Refs: T3C-NNN`.
4. `docs(agents): move layout and table checklist from README to AGENTS`. Files: `AGENTS.md`, `README.md`. Body: the README is now a short entry point; AGENTS.md holds the layout, the full ADR index and the add-a-table checklist. Footer: `Refs: T3C-NNN`.

(`chore` has no listed scope for `.gitignore`; use `web` as the nearest. If the reviewer objects, drop the scope.)

Branch: `chore/T3C-NNN-Docs-And-Housekeeping`
PR title: `chore(web): fix doc drift, slim README, rename RoleGate`
