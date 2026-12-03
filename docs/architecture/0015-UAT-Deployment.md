# 0015 UAT deployment

- Ticket: T3C-NNN
- Plan: `.claude/plans/T3C-NNN-CICD-Environments-Draft.md` (UAT part implemented, prod not started)
- Date: 2026-12-03
- Status: accepted (UAT). Prod is not decided or built yet.

## Decision

One trunk, `main`. UAT is a stage, not a branch. Every merge to `main` runs `ci`, and when `ci` passes the same commit is deployed to UAT automatically. Prod will deploy later from a `v*` tag cut from a commit already on UAT.

```
feature branch -> PR -> main -> ci -> UAT (automatic)
```

## What deploys

`.github/workflows/deploy-uat.yml`, triggered by `workflow_run` after `ci` succeeds on `main` (or by hand with `workflow_dispatch`). It runs in the GitHub environment `uat` and checks out the exact commit `ci` tested.

1. `supabase link` to the UAT project.
2. Print pending migrations in the job summary (`db push --remote --dry-run`).
3. `supabase db push --remote --yes` (migrations only, no seeds).
4. `supabase functions deploy --yes`.
5. `pnpm build` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for UAT.
6. `wrangler pages deploy dist` to Cloudflare Pages (`dispatch-tracker-uat`).
7. A `curl` smoke check on `https://dispatch-tracker-uat.pages.dev`.

`concurrency: deploy-uat` with `cancel-in-progress: false`, so a migration run is never cancelled halfway.

`ci.yml` has two parallel jobs, `lint-and-unit` and `db-and-e2e`. It ignores pushes that only change `.claude/`, `docs/` or `*.md`, so those do not run ci or deploy.

## Configuration

GitHub **environment** `uat` (never repository-level, so `prod` cannot see UAT values):

| Kind | Name |
|---|---|
| Secret | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_ANON_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` |
| Variable | `SUPABASE_PROJECT_REF`, `CLOUDFLARE_PAGES_PROJECT` |

`prod` will use the same names with its own values. Tokens are named `<env>-deploy-github-actions` in Supabase and Cloudflare. The Cloudflare token has only Account, Developer Platform, Pages, Edit.

## Rules

- Schema changes are new migration files only. Never edit UAT through the dashboard.
- UAT never receives prod data.
- UAT has no seed data. The first account is promoted to Super Admin by hand (a new sign-up has no role, see [0001](0001-Role-Based-Access.md)).
- `db push` does not push auth config. Set the Site URL and Redirect URL in the Supabase dashboard once per project.
- The workflow file must be on `main` for `workflow_run` and the manual Run button to work.

## Supabase CLI 3.4.0 notes

`db push` targets the local stack unless given `--remote`. `link` ignores `--password` (it reads `SUPABASE_DB_PASSWORD`). `functions deploy` has no `--project-ref` and needs `--yes` in CI.

## Not covered yet

Prod deploy, backups (the free Supabase tier has none), a Playwright smoke test on UAT, notifications. See the plan for the list.

## Keep-alive

`.github/workflows/keepalive.yml` sends one database request a day through the API, because free Supabase projects pause after about 7 days without activity. A paused or unreachable project fails the job, and GitHub emails the failure. Add `prod` to its matrix when that project exists.
