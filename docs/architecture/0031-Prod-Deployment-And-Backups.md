# 0031 Prod deployment and backups

- Ticket: T3C-D132, T3C-D133, T3C-D134
- Plan: `.agents/plans/T3C-D132-D133-D134-Prod-Deploy-Keepalive-And-Backups.md`
- Date: 2026-12-29
- Status: accepted

## Decision

Prod releases are promoted from `main` via `.github/workflows/promote-prod.yml` (`workflow_dispatch` with a `patch`/`minor`/`major` bump choice or an optional exact `version` override validated to be newer than the latest `v*` tag), which runs `.github/workflows/deploy-prod.yml` and `.github/workflows/deploy-docs-prod.yml` via `workflow_call` against the `prod` GitHub Environment and then creates a `vX.Y.Z+YYYYMMDDHHMM` (UTC) tag and GitHub Release. Scheduled prod maintenance (`keepalive.yml` and `backup.yml`) also runs against the `prod` GitHub Environment on `main`. Both scheduled and pre-deploy backups encrypt database dumps (`roles.sql`, `schema.sql`, `data.sql`) and `invoice-assets` Storage objects with `age` v1.4.0.

## Shared `prod` environment and release automation

- Scheduled cron workflows (`keepalive.yml` at `17 3 * * *` and `backup.yml` at `43 17 * * *`) run on `main` without human interaction.
- To keep configuration in a single `prod` GitHub Environment, `prod` allows `main` and `v*` tags (or all branches/tags) and has no Required Reviewers.
- `promote-prod.yml` verifies `github.ref == 'refs/heads/main'` before deploying, runs both app and docs deploys before tagging, and uses `GITHUB_TOKEN` (`contents: write`) to create the `v*` tag and GitHub Release so no extra PAT is required and `push: tags` does not double-trigger `deploy-prod` or `deploy-docs-prod`.

## Storage in backups

`0055_invoice_templates.sql` stores company logos and fonts in the `invoice-assets` Storage bucket, which `supabase db dump` does not capture. `.github/scripts/backup-supabase.sh` runs `supabase --experimental storage ls --remote -r --output-format json ss:///invoice-assets` and copies objects with `supabase --experimental storage cp --remote -r` into the encrypted archive before running `age`.

## Bootstrap guard in `deploy-prod.yml`

On the initial deployment to an empty Supabase project, `schema.sql` has no `public` tables (`<= 5000` bytes) and `invoice-assets` does not exist yet. When `ALLOW_EMPTY_BOOTSTRAP=true` and `schema.sql <= 5000` bytes, `.github/scripts/backup-supabase.sh` skips the pre-deploy artifact so the first `supabase db push --remote --yes` succeeds cleanly; all subsequent prod deploys enforce full DB + Storage pre-deploy backups.
