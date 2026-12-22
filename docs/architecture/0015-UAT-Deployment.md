# 0015 UAT deployment

- Ticket: T3C-NNN
- Plan: `.agents/plans/T3C-NNN-CICD-Environments-Draft.md` (UAT part implemented, prod not started)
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

`ci.yml` has three jobs. `changes` decides whether the app can be affected: "code" means any changed file that is not under `.agents/`, `.claude/`, `docs/` or a `*.md` file (an allowlist of what is safe to skip, so a new path defaults to running tests). `lint-and-unit` and `db-and-e2e` run in parallel and only when `changes` says code changed. On pull requests ci always starts, and for a docs-only PR the two heavy jobs show Skipped, which counts as passing for a required check. A push to `main` that only changes docs does not run ci, so it does not deploy either.

## Configuration

GitHub **environment** `uat` (never repository-level, so `prod` cannot see UAT values):

| Kind     | Name                                                                                                                  |
| -------- | --------------------------------------------------------------------------------------------------------------------- |
| Secret   | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_ANON_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` |
| Variable | `SUPABASE_PROJECT_REF`, `CLOUDFLARE_PAGES_PROJECT`                                                                    |

`prod` will use the same names with its own values. Tokens are named `<env>-deploy-github-actions` in Supabase and Cloudflare. The Cloudflare token has only Account, Developer Platform, Pages, Edit.

## Rules

- Schema changes are new migration files only. Never edit UAT through the dashboard.
- UAT never receives prod data.
- UAT has no seed data. The first account is promoted to Super Admin by hand (a new sign-up has no role, see [0001](0001-Role-Based-Access.md)).
- `db push` does not push auth config. Set the Site URL and Redirect URL in the Supabase dashboard once per project.
- The workflow file must be on `main` for `workflow_run` and the manual Run button to work.
- `deploy-uat` only deploys `push` events from this repository (`workflow_run.event == 'push'` and the head repository equals this one). The repo is public, and the `branches: [main]` filter alone would also match a fork PR from a branch named `main`, which would deploy fork code with the UAT secrets.

## Pull request gate

Ruleset `main-protection` (GitHub, Settings, Rules) protects `main`:

- Changes reach `main` only through a pull request, merged with a **merge commit** (squash and rebase are off). Required approvals: 0 while the team is one person. Raise it when there are more.
- Required status checks: `lint-and-unit` and `db-and-e2e`. Not `changes`. "Require branches to be up to date" is off.
- Force pushes and deletion are blocked. The bypass list is empty, so nobody pushes straight to `main`. In an emergency, set the ruleset to Disabled, fix, then set it back to Active.
- Not enabled on purpose: require deployments to succeed (the deploy runs after the merge, so it would lock out every merge), linear history (conflicts with merge commits) and signed commits (agent commits are not signed).

Because merges deploy automatically, a green PR is the only thing between a change and UAT.

Also set on GitHub: the `uat` environment deploys from `main` only, and fork PR workflows need approval from first-time contributors.

## Supabase CLI 3.4.0 notes

`db push` targets the local stack unless given `--remote`. `link` ignores `--password` (it reads `SUPABASE_DB_PASSWORD`). `functions deploy` has no `--project-ref` and needs `--yes` in CI.

## Not covered yet

Prod deploy, a Playwright smoke test on UAT, notifications. See the plan for the list.

## Keep-alive

`.github/workflows/keepalive.yml` sends one database request a day through the API, because free Supabase projects pause after about 7 days without activity. A paused or unreachable project fails the job, and GitHub emails the failure. Add `prod` to its matrix when that project exists.

## Backups

The free Supabase tier has no automated backups or point-in-time recovery, so `.github/workflows/backup.yml` makes its own. Every night (and on demand) it dumps roles, schema and data (`public` and `auth` schemas), fails if a dump is nearly empty, compresses the dump, encrypts it with `age` and uploads it as a workflow artifact kept for **90 days**.

- Only the **public** key is in GitHub (variable `BACKUP_AGE_PUBLIC_KEY` in the `uat` environment). The private key is kept offline in a password manager. Losing it makes every backup unreadable.
- The repo is public, so any signed-in GitHub user can download an artifact. The encryption is what protects the data. This is acceptable for UAT (test data only). **Do not use it for prod**: prod needs a private store.
- Retention is 90 days because that is the maximum GitHub allows on a public repository. Cloudflare R2 was considered and dropped, because it needs a payment method on file.
- Supabase Storage objects are not in a database dump. Back them up separately if the app starts using Storage.
- The data dump keeps `public` plus only `auth.users` and `auth.identities`. The other `auth` tables are rebuilt on sign-in and their columns change between Supabase versions, which broke the first restore test. A new `auth` table that Supabase adds is included until it is added to the exclude list in `backup.yml`.

### Restore (tested 2026-12-03 on a local stack)

`schema.sql` is not a complete restore source: the sign-up trigger lives on `auth.users`, in the `auth` schema, which the schema dump leaves out. The migrations create it. So restore by applying the migrations, then loading the data:

1. Download the artifact from the run page, unzip it, then `age -d -i <private key file> <file>.tar.gz.age | tar -xz` gives `roles.sql`, `schema.sql` and `data.sql`. The private key is in the password manager. Delete the decrypted files and the key file afterwards.
2. Target: a project with the migrations applied and no seed data (locally `supabase db reset --no-seed`, hosted `supabase db push --remote`).
3. Empty the two tables the migrations fill: `truncate table public.app_permissions, public.roles cascade;`
4. `psql -v ON_ERROR_STOP=1 -f data.sql` (locally `docker exec -i supabase_db_dispatch-tracker psql -U postgres -d postgres -v ON_ERROR_STOP=1 < data.sql`).
5. Compare row counts with the dump.

If a backup made before 2026-12-03 is used, its `data.sql` also copies every `auth` table, and a restore into a different Supabase version can fail on a column that does not exist. Remove the `COPY` blocks of the empty `auth` tables first.

Do not restore into a public environment a backup that still contains the demo accounts from the seeds (known passwords).

A restore onto a brand-new hosted project has not been tested. Do it once before relying on this for prod.
