# AGENTS.md

Guidance for AI coding agents working in this repo.

## Overview

Dispatch Tracker: Supabase + Refine starter (React 19, Vite, Ant Design 5, react-router 7, local-first Supabase in Docker). Prerequisites, setup, seeded accounts and scripts are in `README.md`; do not duplicate them here. The code layout, the architecture decision index and the "adding a table" checklist are below, in this file.

## Commands

Run from the repo root with pnpm. The full gate is:

```bash
pnpm test:all   # lint, typecheck, vitest, pgTAP, Deno fn tests, Playwright e2e
```

The local stack needs Docker (`pnpm db:start`). `supabase/functions/.env` and `.env.local` are git-ignored: never commit secrets, `.env*` (except `.env.example`) or e2e auth state.

## Conventions

- **Plans must be implementable by a smaller model (Haiku 5.5 or similar).** Every plan is written so a lower-tier model can execute it without design decisions:
  - give each new file **in full** (final code, no "similar to X" or "pick one");
  - give each edit as an exact find/replace pair with the anchor line;
  - give the exact shell command for every gate, with an "Expect" line;
  - state the decisions already made; list open questions separately and say they do not block;
  - say what is out of scope;
  - tell the implementer to **stop and report** (not fix) when the code does not match the plan's Facts or a gate's Expect.
- Follow the feature-folder layout ([0008](docs/architecture/0008-Feature-Folders.md)). `src/app/` only composes: `App.tsx`, `features.ts` (the feature list, which is the sidebar order) and the Refine providers in `app/providers/`. `src/features/<feature>/` owns everything for one feature: `routes.tsx` (its Refine resource and `<Route>` tree), `pages/` (**only** the List, Create, Edit and Show pages and their tests), `components/` (any other component: filter bars, modals, pickers), `hooks/` (React hooks, one hook per file with its own test), `utils/` (pure helpers and their tests) and `api/` (data access, one function per file with its own test) at the feature root. Create `hooks/`, `utils/` or `api/` only when the feature has a file for it. Role checks used across features live in `src/shared/auth/`. `src/shared/` holds code used by two or more features (see Layout). Imports go one way, `app → features → shared → types`: a feature never imports another feature or `src/app/`, and `src/shared/` never imports a feature. ESLint enforces this; when two features need the same code, move it to `src/shared/` rather than disabling the rule. Import with `@/`, never `../`. Tests sit next to the file they test. Use the generated `Tables<'...'>` types; never hand-edit `src/types/database.types.ts` (run `pnpm db:types`).
- Every new table gets RLS, explicit grants, policies that call `has_permission`, its own rows in `app_permissions`, and a pgTAP isolation test (see Adding a table).
- **Every list keeps its filters, search text, sort and page in the URL query** ([0014](docs/architecture/0014-List-State-In-URL.md)). A Refine list calls `useTable` with `syncWithLocation: true` (the guard test `src/shared/url/listsSyncWithLocation.test.ts` checks it). A list with its own state uses `useSearchParams` and the helpers in `src/shared/url/`.
- **Tests must not need `.env.local`.** `src/shared/supabase.ts` throws at import time when `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is missing, and `.env.local` is git-ignored, so a fresh checkout fails any test that imports it. A test that imports a route, a page or a hook that reaches the client must mock the page (as `routes.test.tsx` does for list, create and edit) or `@/shared/supabase`. Check with `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`.
- **Feature pages load on demand** ([0023](docs/architecture/0023-Route-Code-Splitting.md)). Each feature's `routes.tsx` imports its pages with `React.lazy`, keeping `resource` eager for the sidebar. A new page follows the same pattern.
- Prettier and ESLint are the formatters; apply them only to files you touch (`pnpm format:check`), never reformat untouched files.
- Update `README.md` when a script, a prerequisite or a setup step changes (it stays short: no layout, no checklists, no decision index). Update `AGENTS.md` when a convention, a command or the layout changes.

## Layout

```
supabase/
  config.jsonc                 local stack config (auth, functions, realtime)
  migrations/                  NNNN_<name>.sql, applied in order (tables, RLS, has_permission(), RPCs)
  seeds/                       local dev data, one file per table, loaded in order by db:reset (seed.sql_paths): 01_users,
                               02-07 reference data (companies, cleaning_types, cleaning_statuses, property_types, areas, items),
                               08-11 roster (clients, contacts, cleaners, company_cleaners),
                               12-16 anonymised demo jobs (properties, cleaning_jobs, cleaning_job_assignments,
                               cleaning_job_cleaning_types, cleaning_feedbacks), 17_cleaning_job_areas, 18_cleaning_job_items,
                               19_preferred_cleaners, 20_invoice_statuses, 21_invoice_templates, 22_company_billing_details,
                               24_invoice_template_styles (The Tidy Team's classic and Maids in Pink invoice templates, copied from
                               invoice_templates/tidy-team-classic.html and tidy-team-to-maids-in-pink.html), 23_invoices, 25_cleaners_hours, 26_recurring_cleaning_jobs, 30_cleaning_jobs_hour_durations, plus invoice_assets/ (seeded into Storage bucket
                               invoice-assets via config.jsonc objects_path)
  functions/exchange-rate/     edge function + Deno tests; EXCHANGE_API_URL points it at the e2e stub (see supabase/functions/.env.example)
  functions/render-invoice/    edge function + Deno tests; fills an invoice template (Mustache) for the preview and the print (0022)
  tests/database/              pgTAP tests
src/
  main.tsx                     entry point, mounts src/app/App.tsx
  app/                         composition only, imports features
    App.tsx                    Refine, layout and the routes of every feature
    features.ts                the feature list (its order is the sidebar order)
    RoleOutlet.tsx             the no-access notice for a user without a role
    ThemeSync.tsx              loads the saved theme inside Refine and copies it into the theme store
    providers/                 Refine data/live, auth and access control providers
  features/<feature>/          one folder per feature: areas, cleaners, cleaning-jobs, cleaning-statuses,
                               cleaning-types, clients, companies, dashboard, invoices,
                               items, profile, recurring-types, users. Never imports another feature.
    routes.tsx                 the feature's Refine resource and <Route> tree (a FeatureModule)
    pages/                     only List, Create, Edit and Show pages, and their tests
    components/                any other component of the feature (filter bars, modals, pickers)
    api/                       data access, one function per file (takes the client as an argument), with its own test
    hooks/                     React hooks, one per file (use*.ts) with its own test
    utils/                     pure helpers (formatters, builders, predicates, constants, query keys) and their tests
  shared/                      used by two or more features; never imports a feature
    supabase.ts                typed client and AppSupabaseClient
    featureModule.ts           the { resource, routes } contract each feature exports
    auth/                      role ids and role checks (roles.ts), identity cache, useUserCompany, updateUserProfile
    ui/                        generic UI wrappers (Card) and AppHeader, the top bar with the profile link
    contact/                   ContactMethods (the contact icons) and contactMethodList (the values), shared by Cleaning Jobs and Companies
    brand/                     brand theme (theme.ts), BrandTitle, Sparkle, fonts and brand.css
    cleaner/                   cleaner display order helper (cleanerOrder)
    color-motif/               the pill colour palette (COLOR_MOTIFS), ColorMotifSelect, ColorMotifTag
    company/                   CompanyTag, the company pill, and billingAddressSummary (the one-line billing address)
    invoice-check/             reusable check and modal for existing invoices on 1 or N cleaning jobs
    invoice-prefill/           the values a Create invoice link carries in the URL (Done cleaning job(s) prefill it)
    maps/                      AddressLink and googleMapsUrl (Google Maps links)
    post-done-checks/          multi-step post-Done modal (invoice prompt + recurring schedule) and usePostDoneChecks
    property/                  PropertyFields (the property form fields) and propertyForm helpers, shared by Cleaning Jobs and Clients
    recurring-job/             ScheduleNextCleaningJob, cadence suggestions and scheduleNextCleaningJob RPC caller
    search/                    the list search box and filter helper (SearchBar, searchFilters)
    theme/                     the preferred theme (auto, light, dark): themeStore, useResolvedTheme, usePreferredTheme, ThemePicker
    time-zone/                 the preferred time zone: usePreferredTimeZone, TimeZonePicker, formatSchedule
    url/                       list state in the URL: urlParams (readList, writeList, isUuid), useUrlIdList
  types/                       generated DB types + helpers (db.ts)
  test/setup.ts                Vitest setup
docs-site/                     Astro Starlight end-user documentation site (`pnpm docs:dev` / `pnpm docs:build`)
e2e/                           Playwright specs, global.setup.ts (one sign-in per role), constants.ts and the Frankfurter stub, plus `e2e/docs/` screenshot capture (`pnpm docs:screenshots`)
.agents/
  plans/                       ticket implementation plans (<TICKET>-Short-Name.md)
  plugins/                     MCP plugin configs (supabase for local, plus disabled-by-default read-only supabase-uat and supabase-prod)
  skills/                      project agent skills (atomic-commits, pr-description, refresh-seed-dates, supabase, supabase-postgres-best-practices)
.claude/skills/                symlinks to `.agents/skills/` for Claude Code skill discovery
skills-lock.json               pinned source commits and hashes for installed agent skills
```

## Architecture decisions

One numbered file each in [docs/architecture](docs/architecture). Add the next free number when a plan makes a major architectural change.

- Access control: [0001 Role-based access](docs/architecture/0001-Role-Based-Access.md), [0030 App permissions as source of truth](docs/architecture/0030-App-Permissions-Source-Of-Truth.md). Users page: [0002 User management](docs/architecture/0002-User-Management.md).
- Cleaning jobs: [0003 Data model](docs/architecture/0003-Cleaning-Job-Data-Model.md), [0004 List function and hooks](docs/architecture/0004-Cleaning-Jobs-List-Function.md), [0005 Preferred time zone](docs/architecture/0005-Preferred-Time-Zone.md), [0011 Create cleaning job function](docs/architecture/0011-Create-Cleaning-Job-Function.md), [0027 Status updates and lifecycle stepper](docs/architecture/0027-Cleaning-Job-And-Invoice-Status-Updates.md), [0028 Cancelled status and reschedule](docs/architecture/0028-Cancelled-Cleaning-Job-And-Reschedule.md). Saving an edit: `update_cleaning_job` in `supabase/migrations/0050_update_cleaning_job.sql` (latest in `0111`). `cleaning_jobs.total_rate` (renamed from `rate` in `0111_cleaning_jobs_total_rate.sql`) stores the flat total price for the job in CAD, not an hourly rate.
- Local data: [0006 Seed data](docs/architecture/0006-Local-Seed-Data.md). Pill colours: [0007 Color motifs](docs/architecture/0007-Color-Motifs.md).
- Code layout: [0008 Feature folders](docs/architecture/0008-Feature-Folders.md), [0013 Feature sub-folders](docs/architecture/0013-Feature-Hooks-Utils-Folders.md). Todos removal: [0009 Remove todos](docs/architecture/0009-Remove-Todos.md).
- Look: [0010 The Tidy Team branding](docs/architecture/0010-Branding.md). Tests: [0012 E2E test scope](docs/architecture/0012-E2E-Test-Scope.md).
- Lists: [0014 List state in the URL](docs/architecture/0014-List-State-In-URL.md).
- Deployment: [0015 UAT deployment](docs/architecture/0015-UAT-Deployment.md), [0031 Prod deployment and backups](docs/architecture/0031-Prod-Deployment-And-Backups.md). Merges to `main` deploy to UAT; `promote-prod` promotes `main` to Prod and tags releases.
- Sign-up confirmation: [0016 Email confirmation](docs/architecture/0016-Email-Confirmation.md). Password reset: [0017 Password reset](docs/architecture/0017-Password-Reset.md).
- Invoices: [0018 Invoice templates](docs/architecture/0018-Invoice-Templates.md), [0020 Company billing details](docs/architecture/0020-Company-Billing-Details.md), [0022 Invoices](docs/architecture/0022-Invoices.md), [0026 Invoice payments](docs/architecture/0026-Invoice-Payments.md).
- Cleaning job list edits: [0019 Compare-and-set updates](docs/architecture/0019-Compare-And-Set-Updates.md).
- Clients list: [0021 Clients list function](docs/architecture/0021-Clients-List-Function.md) (server-side search, sort and paging).
- Build: [0023 Route code splitting](docs/architecture/0023-Route-Code-Splitting.md) (feature pages load on demand).
- Subcontractors & profile company: [0024 Subcontractor relationship and profile company](docs/architecture/0024-Subcontractor-Relationship-And-Profile-Company.md).
- Recurring cleaning jobs: [0025 Recurring cleaning jobs](docs/architecture/0025-Recurring-Cleaning-Jobs.md).
- Dashboard metrics: [0029 Dashboard metrics](docs/architecture/0029-Dashboard-Metrics.md).
- Permissions source of truth: [0030 App permissions as source of truth](docs/architecture/0030-App-Permissions-Source-Of-Truth.md).
- Cleaning job hours & extensions: [0032 Cleaning job hours and extensions](docs/architecture/0032-Cleaning-Job-Hours-And-Extensions.md).

## Adding a table

1. Migration: `supabase migration new add_<table>` and write the `create table`.
2. RLS: enable RLS on the table, then add explicit `grant`s and policies. Anon gets nothing by default. Policies call `has_permission('<table>', '<action>')`, and the same migration inserts the table's rows in `app_permissions` (Admin and Super Admin read and write, User reads only). `rbac.test.sql` fails if a table has no row for a role.
3. pgTAP: add a test under `supabase/tests/database/` that proves isolation (user A cannot read or write user B's rows).
4. Types: `pnpm db:reset`, which regenerates `src/types/database.types.ts`.
5. Feature: create `src/features/<table>/` as described in Conventions, using `useTable`, `useForm` and `useShow` with `Tables<'<table>'>`, and a `routes.tsx` that exports a `FeatureModule` (follow `src/features/areas/routes.tsx`). Add it to the `features` array in `src/app/features.ts`; its position there is its place in the sidebar.
6. Run `pnpm test:all`.

Roles are Admin, User and Super Admin. `profiles.role_id` is column-protected: only a Super Admin changes it, from the Users page. Admin can modify every dispatch table but not `roles` or `app_permissions`; only Super Admin can modify those two. A new sign-up must first confirm its email address ([0016](docs/architecture/0016-Email-Confirmation.md)), and then has **no role** and sees nothing until a Super Admin gives one (see [0001](docs/architecture/0001-Role-Based-Access.md)). Anonymous sign-in is off.

## E2E Test Convention

- The lean e2e suite runs in `fullyParallel: true` with `workers: 4` (see `playwright.config.ts`).
- **Global setup signs in once per seeded role** (User, Admin, Super Admin) and stores sessions in `e2e/.auth/`. Tests reuse these via `storageState`.
- **Do not sign in inside individual tests**; use the pre-saved sessions from `e2e/constants.ts` (e.g., `AUTH.user`, `AUTH.admin`, `AUTH.superAdmin`).
- **Find rows via URL filters**, not by loading all rows. Use the `listWhere(table, column, value)` helper from `e2e/constants.ts` which builds a URL like `/table?current=1&pageSize=10&filters[0][field]=column&filters[0][operator]=eq&filters[0][value]=value`.
- **Keep the suite small** (target ≤ 12 tests + 3 setup sign-ins). Only journeys that require a real browser on the real stack belong here; logic that can be unit-tested stays in vitest.
- When adding a new e2e test, prefer `test.use({ storageState: AUTH.<role> })` at the `test.describe` level. Use `test.skip` for tests not yet ready rather than commenting them out.

## Plans

- Plans are tracked in `.agents/plans/` with no subfolders, one per ticket, named `<TICKET>-Short-Name.md`. When a plan covers several tickets the name lists every number (`T3C-B7-S8-Short-Name.md`). Work with no ticket yet uses `NNN` (`T3C-NNN-Short-Name.md`). An implemented plan is a record of what was done: its code paths may predate a later restructure, so check the code and `docs/architecture/` before reusing them.
- Plan layout, in order:
  1. `# <TICKET> <what changes>`
  2. A blockquote for the implementer: follow the steps in order, run every gate and compare with "Expect", stop and report on any mismatch, do not `git add -A`, commit or push unless asked.
  3. **Why**
  4. **Facts (verified YYYY-MM-DD)**: numbered file paths, line numbers and exact strings.
  5. **Decisions already made (do not reopen)**, plus any "Open question (does not block)".
  6. **Out of scope**
  7. **Steps**, numbered from `0` (backup first when data is at risk, e.g. a DB dump before a migration). Each step has its edits, a **Gate** command and **Expect** text. Large plans group steps into phases, one commit per phase. A plan that makes a major architectural change (for example access control, the data model or auth) ends with a step that documents the change in its own numbered file `docs/architecture/NNNN-Short-Name.md` (NNNN is the next free number, starting at `0001`; create the folder if missing). The file starts with the ticket, the plan path, the date and the status, and the Architecture decisions list in `AGENTS.md` links to it.
  8. **Rollback**
  9. **Conventional commits**: the ordered commit list (subject, files staged, footer), the branch name and the PR title.

## Git

- Branch `main`; work lands via feature branches and PRs. Branch from `main` as `feat/<TICKETS>-<Short-Name>` (or `fix/...`).
- `main` is protected (ruleset `main-protection`): no direct pushes, PRs need `lint-and-unit` and `db-and-e2e` green, merge commits only. A merge to `main` deploys to UAT after `ci` passes ([0015](docs/architecture/0015-UAT-Deployment.md)). A docs-only PR skips both jobs and still merges.
- Commit subject: `type(scope): description`. Type and scope lowercase, one space after the colon, imperative description starting lowercase (proper nouns keep capitals), no trailing period, **72 characters or fewer**.
  - Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `build`.
  - Scopes: `web` (`src/`), `db` (`supabase/migrations`, `supabase/seeds/`, `supabase/tests`), `functions` (`supabase/functions/`), `e2e` (`e2e/`), `agents` (`AGENTS.md`, `.agents/skills/`), `plans` (`.agents/plans/`).
- One concern per commit. Code and its tests go in separate commits (a small pair may be squashed). Never mix code from different phases in one commit. Every commit leaves the suites green: no red commit in history (amend before pushing, or add a `fix(...)` commit).
- Body is optional, wrapped at 72, and says why. Footer `Refs: <TICKET>[, <TICKET>]`, then the `Co-Authored-By` line on agent commits. Name the model that actually wrote the commit, not the tool or harness: `Co-Authored-By: <model name> <vendor noreply address>`, for example `Claude Haiku 5.5 <noreply@anthropic.com>`, `DeepSeek V4.1 Flash <noreply@deepseek.com>`, or `Gemini 2.5 Pro <noreply@google.com>`.
- Stage explicit paths, never `git add -A` (untracked plan files of other tickets may sit in the working tree).
- Commit or push only when asked.
- PR: title in the same format (72 characters or fewer), body from `.github/pull_request_template.md` once one exists, ending with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Merge with a normal merge commit; do not squash the commit list away.
- PR description and screenshots are exported into the repo at `.claude/pr/<TICKET>-<Short-Name>/` (`pr-description.md` plus a `screenshots/` folder, with relative image links), never left in the scratchpad. They are not committed unless asked.
