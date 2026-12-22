# T3C-NNN CI/CD and development pattern for local, UAT and prod (DRAFT)

> **Status (2026-12-03): UAT automation is implemented and working. Prod is not started.** Merging to `main` now runs `ci`, then deploys the same commit to UAT (database, edge function, website). See [0015 UAT deployment](../../docs/architecture/0015-UAT-Deployment.md) for what exists. This file is still draft notes for the rest: it does not follow the full plan layout in `AGENTS.md`. Do not implement prod from it. Rewrite the prod part as a full plan first (see "Remaining work" below).

## Done: UAT (implemented)

| Item | Where |
|---|---|
| `deploy-uat.yml`: runs after `ci` succeeds on `main` (`workflow_run`), or by hand (`workflow_dispatch`). Links UAT, prints pending migrations, `supabase db push --remote --yes`, `supabase functions deploy --yes`, builds with UAT env, `wrangler pages deploy`, curl smoke check. | `.github/workflows/deploy-uat.yml` |
| `ci.yml` split into parallel jobs `lint-and-unit` and `db-and-e2e`, ignores docs-only changes, caches the Playwright browser, skips unused Supabase containers. | `.github/workflows/ci.yml` |
| GitHub environment `uat` with secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_ANON_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and variables `SUPABASE_PROJECT_REF`, `CLOUDFLARE_PAGES_PROJECT`. | GitHub settings |
| `keepalive.yml`: daily database request so the free UAT project does not pause. Matrix `environment: [uat]`, add `prod` later. | `.github/workflows/keepalive.yml` |
| Ruleset `main-protection`: PR required, `lint-and-unit` and `db-and-e2e` required, merge commits only, no force push or deletion, no bypass. `ci.yml` has a `changes` job so docs-only PRs skip the heavy jobs. `deploy-uat` ignores fork PRs. | GitHub settings, `ci.yml`, `deploy-uat.yml` |
| `backup.yml`: nightly dump of UAT, compressed, encrypted with `age`, kept as an artifact for 90 days. First run succeeded and a local restore was tested (see 0015). A restore onto a new hosted project is not tested. | `.github/workflows/backup.yml` |
| Supabase UAT project, Cloudflare Pages project `dispatch-tracker-uat` (Direct Upload), site `https://dispatch-tracker-uat.pages.dev`. | hosted |

Facts learned while building it (Supabase CLI 3.4.0):

- `supabase db push` targets the **local stack by default**. Hosted needs `--remote` (and `--dry-run --remote` for the preview).
- `supabase link` ignores `--password`. The password comes from the `SUPABASE_DB_PASSWORD` env var.
- `supabase functions deploy` has no `--project-ref`. It uses the linked project, and needs `--yes` in CI.
- `db push` does not run seeds and does not push auth config. Set the auth Site URL and Redirect URL in the Supabase dashboard once per project.
- The Cloudflare project must be a **Pages** project (`*.pages.dev`), created with Direct Upload. A `*.workers.dev` project is a Worker and does not work with `wrangler pages deploy`.
- Cloudflare API token needs only Account, Developer Platform, Pages, Edit. No IP filter (runner IPs change).
- `workflow_run` and the manual Run button only work for workflow files on the default branch.
- Secrets and variables must be **environment** secrets and variables, not repository ones, or `uat` and `prod` would share values.

## Remaining work: prod (not started)

1. Create the Supabase `prod` project, the Cloudflare Pages project `dispatch-tracker-prod` and the GitHub environment `prod`. Same secret and variable names as `uat`, different values. Separate tokens named `prod-deploy-github-actions` (never reuse the UAT ones). Consider a separate Supabase organization, because access tokens are account-wide.
2. On the `prod` environment: required reviewers (free, the repo is public) and a deployment rule limited to `v*` tags.
3. Write `deploy-prod.yml`: trigger on a `v*` tag, run from a commit already on UAT, back up first (dump prod), print pending migrations, then the same steps as UAT with `environment: prod`.
4. Backups for prod: `backup.yml` exists for UAT only (workflow artifacts, 90 days). Prod needs a private store, because artifacts on a public repo are downloadable. Add a tested restore procedure.
5. Add `prod` to the `keepalive.yml` matrix.
6. Set the prod auth Site URL and Redirect URL, and bootstrap the first Super Admin by hand.
7. Optional: Playwright smoke test against UAT, post-deploy health check, Slack notification, Dependabot.
8. Rewrite the prod part of this file in the full `AGENTS.md` plan layout before implementing.

## Why

The repo has CI (`.github/workflows/ci.yml`) that runs lint, typecheck, vitest, Deno tests, pgTAP and Playwright against local Supabase. It has no deployment. We only get three environments (local, UAT, prod), and the client wants free tiers only.

## Core model

One `main` branch. The same commit moves forward through the environments. No branch per environment.

```
feature branch -> PR -> main -> UAT (automatic) -> prod (gated)
   (local dev)    (CI tests)
```

## Branching model (decided)

Single trunk. **UAT is a stage, not a branch**: there is no `uat` branch.

- Feature branches are cut from the latest trunk (`git fetch`, then `git switch -c feat/... origin/<trunk>`), never from another feature branch unless the work truly depends on it.
- Every PR targets the trunk. CI must pass before merge. Merging to the trunk auto-deploys UAT.
- Prod deploys from a `v*` tag cut from a commit that is already on UAT. Same commit, no extra merge between environments.
- Keep branches short-lived: open the PR early, merge within days, bring the trunk into the branch daily while it is open.
- Merge with a normal merge commit. Rebase only your own unmerged branch.
- Half-finished work goes behind a feature flag so the trunk is always deployable.
- One in-flight branch per table's migrations at a time. If two need the same table, sequence them.
- **Migrations use timestamp names** (the `supabase migration new` default), not hand-picked numbers like `0048_`, so two branches never claim the same number. Existing numbered files stay as they are.
- `src/types/database.types.ts` is generated: on a conflict take either side, then run `pnpm db:types` and commit the result. Never hand-merge it.
- Keep edits to `src/app/features.ts` and `README.md` minimal (frequent small conflicts).
- Rejected alternative: a long-lived `uat` branch. It makes every feature merge twice, lets UAT and the trunk drift (so prod may get an untested commit), lets one failing feature block a release, and can apply migrations in a different order on prod than on UAT.

## Decisions already made

- Environments: local (Docker), UAT (free Supabase project), prod (free Supabase project).
- Free tiers only. No Supabase paid plan, so **no automated backups and no PITR**: we back up ourselves.
- Frontend host: **Cloudflare Pages** (free, commercial use allowed). Not Vercel Hobby (non-commercial only). Netlify free is the fallback.
- Backup storage: **GitHub Actions artifacts** (90 days max on a public repo), encrypted with `age` before upload. Cloudflare R2 was dropped because it needs a payment method. Not suitable for prod data.
- Schema changes are new migration files only. Never edit UAT or prod through the dashboard.
- Migrations are forward-only, small, one concern each. Use expand/contract (add nullable, deploy app, backfill, constrain later). Never drop or rename something the running app still uses.
- UAT never receives prod data (privacy).

## Day-to-day development (local)

1. `pnpm db:start`, branch from `main`.
2. `supabase migration new <name>` for every schema change.
3. `pnpm db:reset` then `pnpm db:types`, commit the regenerated types.
4. `pnpm test:all` before pushing.
5. Seeds are local only.

## CI additions (on every PR)

- `supabase db lint`.
- Fail the PR if an existing migration file is edited (only new files allowed).
- Fail if the schema drifts from what the migrations produce.

## Workflows to add

| Workflow | Trigger | What it does |
|---|---|---|
| `deploy-uat.yml` | push to the trunk, after `check` passes | link UAT project, `supabase db push`, deploy edge functions, set secrets, build with UAT env, deploy to Cloudflare Pages, run a small Playwright smoke test. `concurrency: group: deploy-uat`, `cancel-in-progress: false`. |
| `deploy-prod.yml` | `v*` tag (or manual approval, see open questions) | dump prod first, `supabase db push --dry-run` and print pending migrations in the job summary, then the same steps as UAT with prod credentials. |
| `backup.yml` | nightly cron | `supabase db dump` for schema, data and roles from prod, encrypt with `age`, upload as an artifact. UAT version implemented: 90 days, fails on a tiny dump. Prod needs a private store first. |
| `keepalive.yml` | cron every ~3 days | cheap request to UAT and prod so the free projects do not pause after about 7 days of inactivity. |
| restore test | monthly (manual or cron) | restore the latest backup into **local** Supabase and confirm it works. |

Notes:

- Use the **pooler** connection string for dumps: GitHub runners are IPv4 only, the free direct connection is IPv6.
- Supabase Storage objects are not in a DB dump. Back them up separately if we use Storage.
- Secrets live in GitHub **Environments** (`uat`, `prod`), each with its own Supabase access token, DB password, project ref and anon key, plus Cloudflare tokens.

## Free-tier limits to remember

- Two free Supabase projects fit UAT + prod. Local does not count.
- Projects pause after about 7 days of inactivity (hence the keep-alive).
- About 500 MB database, capped edge function invocations and storage. Watch DB size.

## Hotfix and rollback

- Hotfix: branch from the last tag, PR to `main`, CI, then tag. No direct prod edits. Emergency SQL gets turned into a migration the same day.
- Rollback: frontend and functions redeploy the previous tag. Database fixes go forward with a new migration. In an emergency, restore from our own backup.

## Also worth setting up

- Branch protection on `main`: require the `check` job, block force-pushes.
- Post-deploy health check and a Slack notification.
- Dependabot. Keep the Supabase CLI pinned (currently 3.4.0).

## Open questions (do not block the draft, but block the real plan)

0. ~~Which branch is the trunk?~~ **Resolved: `main`** (GitHub default, `ci` and `deploy-uat` trigger on it).
1. ~~Private or public repo?~~ **Resolved: public**, so required reviewers on an Environment are free.
2. ~~Is a Cloudflare account acceptable?~~ **Resolved for Pages** (a separate account exists). R2 for backups was dropped (payment method needed).
3. Prod trigger: `v*` tag, a manual approval, or both. **Still open.** With a public repo both are possible. The tag plus required reviewers on `prod` is the recommended default.
4. Should prod live in a separate Supabase organization, to isolate the account-wide access token? **Open.**

## Out of scope

- Per-PR preview databases (Supabase branching is paid).
- Any paid Supabase or GitHub features.
- Further changes to `ci.yml` beyond the parallel split already made.

## Next step

Answer the open questions, then rewrite this as a full plan in the `AGENTS.md` layout: Facts (verified), exact file contents for each workflow, numbered steps with Gate and Expect, Rollback, and conventional commits.
