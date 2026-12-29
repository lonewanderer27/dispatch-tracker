# T3C-D132-D133-D134 Prod deploy, keepalive and encrypted backups

> **Implementer instructions:** Follow the steps in order. Run every **Gate** command and compare the output with **Expect**. If any file does not match **Facts** or any **Gate** does not match **Expect**, **stop and report** instead of guessing or fixing ad hoc. Do not run `git add -A`, commit, or push unless explicitly asked.

## Why

Covers three production infrastructure user stories:

- `T3C-D132`: Deployment — Production
- `T3C-D133`: Supabase Keepalive — Production
- `T3C-D134`: Backup — Production

Production for the Dispatch Tracker app currently has no GitHub Actions deployment workflow, is not included in the daily Supabase keep-alive ping, and has no automated database or Storage backup. Meanwhile, [deploy-docs-prod.yml](../../.github/workflows/deploy-docs-prod.yml) already deploys the Astro Starlight docs site on `v*` tags using the `prod` GitHub Environment. Adding `deploy-prod.yml`, extending `keepalive.yml` and `backup.yml` to cover prod (including `invoice-assets` Storage files), and documenting the setup closes the gap between UAT and prod.

## Facts (verified 2026-12-29)

1. `.github/workflows/deploy-uat.yml` (lines 1–91): triggers on `workflow_run` (`ci` on `main`) and `workflow_dispatch`; uses `environment: uat`, `supabase/setup-cli@v1` (`version: 3.4.0`), `supabase link --project-ref "$SUPABASE_PROJECT_REF"`, `supabase db push --remote --dry-run`, `supabase db push --remote --yes`, `supabase functions deploy --yes`, `pnpm build` (`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`), `cloudflare/wrangler-action@v3` (`pages deploy dist --project-name=${{ vars.CLOUDFLARE_PAGES_PROJECT }} --branch=main --commit-dirty=true`), and a `curl` smoke check against `https://${{ vars.CLOUDFLARE_PAGES_PROJECT }}.pages.dev`.
2. `.github/workflows/deploy-docs-prod.yml` (lines 1–57): triggers on `push: tags: ['v*']` and `workflow_dispatch`; uses `environment: prod` and `cloudflare/wrangler-action@v3` with `CLOUDFLARE_DOCS_PAGES_PROJECT` and optional `DOCS_SITE_URL`.
3. `.github/workflows/keepalive.yml` (lines 1–41): runs daily at `17 3 * * *` and on `workflow_dispatch`; line 21 has `environment: [uat]` and line 22 has `environment: ${{ matrix.environment }}`.
4. `.github/workflows/backup.yml` (lines 1–108): runs daily at `43 17 * * *` and on `workflow_dispatch`; line 23 has `environment: [uat]`, installs `filippo.io/age/cmd/age@v1.4.0`, dumps `roles.sql`, `schema.sql`, and `data.sql` (`public` plus `auth.users` and `auth.identities`, excluding 21 transient `auth` tables), asserts `schema.sql > 5000` bytes and `data.sql > 500` bytes, encrypts with `BACKUP_AGE_PUBLIC_KEY`, and uploads a 90-day workflow artifact. It does not currently back up Supabase Storage.
5. `supabase/migrations/0055_invoice_templates.sql` (lines 75–98): creates the `invoice-assets` Storage bucket (`public = true`, 5 MiB limit, PNG/JPEG/WebP/GIF/WOFF2/WOFF) with RLS policies on `storage.objects` requiring `authenticated` + `has_permission('invoice_templates', ...)`.
6. Supabase CLI `3.4.0` supports `supabase storage ls --remote -r --output-format json ss:///invoice-assets` and `supabase storage cp --remote -r ss:///invoice-assets <dest>`. For scoped personal access tokens with `--remote`, the CLI notes `api_gateway_keys_read` + `api_gateway_keys_secret_read` may be required.
7. `supabase/functions/exchange-rate/index.ts` (lines 1–30) and `supabase/functions/render-invoice/index.ts` (lines 46–60, 359): neither Edge Function requires extra production secrets beyond the built-in `SUPABASE_URL` / `SUPABASE_ANON_KEY` (`EXCHANGE_API_URL` and `ASSETS_PUBLIC_URL` are optional overrides).
8. `docs/deployment.md` (lines 1–166): states "Prod is not built yet" on lines 3 and 166, documents `uat` environment variables/secrets on lines 32–47, and documents manual dashboard setup + backup/restore on lines 48–145.
9. `AGENTS.md` (line 107): `- Deployment: [0015 UAT deployment](docs/architecture/0015-UAT-Deployment.md). A merge to \`main\` deploys to UAT after \`ci\` passes.`The highest existing architecture decision file in`docs/architecture/`is`0030-App-Permissions-Source-Of-Truth.md`.
10. `.github/workflows/ci.yml` (lines 1–197): runs `lint-and-unit` and `db-and-e2e` whenever files outside `.agents/**`, `.claude/**`, `docs/**`, `docs-site/**`, and `**/*.md` change.

## Decisions already made (do not reopen)

1. **Prod deploy trigger & `promote-prod` automation**: `.github/workflows/promote-prod.yml` provides a one-click `workflow_dispatch` workflow on `main` with a `bump` choice (`patch`, `minor`, `major`, default `patch`). It verifies `github.ref == 'refs/heads/main'`, calls `.github/workflows/deploy-prod.yml` and `.github/workflows/deploy-docs-prod.yml` via `workflow_call`, and—once both succeed—increments the latest `vX.Y.Z` semver tag (`v0.0.0` → `v0.0.1` / `v0.1.0` / `v1.0.0` on first release), appends a `+YYYYMMDDHHMM` UTC release timestamp (`vX.Y.Z+YYYYMMDDHHMM`), and creates a GitHub Release with auto-generated notes. Because `promote-prod.yml` runs `deploy-prod.yml` and `deploy-docs-prod.yml` directly via `workflow_call`, no extra PAT is needed to bypass GitHub's `GITHUB_TOKEN` downstream-trigger suppression. Both `deploy-prod.yml` and `deploy-docs-prod.yml` also retain `push: tags: ['v*']` and `workflow_dispatch` for standalone/emergency runs.
2. **Pre-deploy backup in `deploy-prod.yml`**: Before `supabase db push --remote --yes`, `deploy-prod.yml` dumps the `prod` database and `invoice-assets` Storage objects into an `age`-encrypted workflow artifact. On the initial bootstrap of an empty `prod` project (`schema.sql <= 5000` bytes), the pre-deploy backup check is skipped cleanly so the first migration push succeeds.
3. **Single `prod` GitHub Environment across `deploy-prod`, `keepalive`, and `backup`**: Scheduled cron workflows (`keepalive.yml` and `backup.yml`) run on `main` without human interaction. Therefore `keepalive.yml` and `backup.yml` use `environment: [uat, prod]`, and the existing `prod` GitHub Environment must allow `main` and `v*` tags (or "All branches and tags") with **no** Required reviewers so scheduled pings and backups run unattended. Notice also that if you add a GitHub Tag Ruleset blocking `v*` tag creation, you must allow GitHub Actions (`promote-prod.yml` using `GITHUB_TOKEN`) to bypass it, or omit the tag ruleset.
4. **Backup store & Storage inclusion**: Both `uat` and `prod` (in `backup.yml` and `deploy-prod.yml` pre-deploy) use `age` v1.4.0 encrypted GitHub Actions workflow artifacts (90-day retention), with a separate `BACKUP_AGE_PUBLIC_KEY` per environment, and include the `invoice-assets` Storage bucket (`storage-manifest.json` + `storage/invoice-assets/`) via a shared helper script `.github/scripts/backup-supabase.sh`.
5. **Custom domain support for smoke check**: `deploy-prod.yml` supports an optional `APP_SITE_URL` variable in the `prod` Environment and falls back to `https://${CLOUDFLARE_PAGES_PROJECT}.pages.dev`.

### Open question (does not block)

- **Making the repository private**: When converting this public repo to private on GitHub Free, GitHub disables repository Rulesets (`main-protection` and tag rulesets) unless the repository is on GitHub Pro/Team. If you move to private on GitHub Free later, disable/remove the ruleset or upgrade to GitHub Pro; the workflow files themselves do not need to change.

## Out of scope

- Private off-GitHub backup storage (S3 / Cloudflare R2) — deferred since the repository is planned to become private.
- Automated monthly restore verification workflow.
- Changes to `src/`, `supabase/migrations/`, `supabase/functions/`, or `docs-site/`.

---

## Steps

### Phase 1: Shared backup script, workflows, and documentation

#### Step 0. Confirm clean working tree and branch from `main`

Check git status before making edits. If not already on a feature branch from `main`, create `feat/T3C-D132-D133-D134-prod-deploy-and-backups`.

**Gate:**

```bash
git status --short
```

**Expect:** Either clean or only untracked `.agents/plans/` files; current branch is a feature branch (e.g. `feat/T3C-D132-D133-D134-prod-deploy-and-backups`), not `main`.

---

#### Step 1. Create the shared backup script `.github/scripts/backup-supabase.sh`

Create `.github/scripts/backup-supabase.sh` with the exact contents below:

```bash
#!/usr/bin/env bash
set -euo pipefail

: "${BACKUP_PREFIX:?BACKUP_PREFIX is required}"
ALLOW_EMPTY_BOOTSTRAP="${ALLOW_EMPTY_BOOTSTRAP:-false}"

rm -rf dump
mkdir -p dump/storage

supabase db dump --remote --role-only --file dump/roles.sql
supabase db dump --remote --file dump/schema.sql

# public holds the app data. From auth keep only users and identities. The other
# auth tables (sessions, tokens, MFA, OAuth, SSO, audit log) are rebuilt on sign-in,
# and their columns change between Supabase versions, which breaks a restore into a
# different version. A new auth table added by Supabase is included until listed here.
skip_auth=""
for t in audit_log_entries custom_oauth_providers flow_state instances oauth_clients \
  sessions mfa_amr_claims mfa_factors mfa_challenges mfa_recovery_code_sets \
  mfa_recovery_codes oauth_authorizations oauth_client_states oauth_consents \
  one_time_tokens refresh_tokens sso_providers saml_providers saml_relay_states \
  scim_tokens scim_users sso_domains webauthn_challenges webauthn_credentials; do
  skip_auth="${skip_auth:+$skip_auth,}auth.$t"
done

supabase db dump --remote --data-only --use-copy --schema public,auth \
  --exclude "$skip_auth" --file dump/data.sql

ls -l dump

if [ "$ALLOW_EMPTY_BOOTSTRAP" = "true" ] && [ "$(wc -c < dump/schema.sql)" -le 5000 ]; then
  echo "BACKUP_CREATED=false" >> "$GITHUB_ENV"
  echo "Initial prod bootstrap detected (empty public schema); skipping pre-deploy backup." | tee -a "$GITHUB_STEP_SUMMARY"
  rm -rf dump
  exit 0
fi

# A near-empty dump means something went wrong. Fail instead of uploading it.
test "$(wc -c < dump/schema.sql)" -gt 5000
test "$(wc -c < dump/data.sql)" -gt 500

# Back up invoice-assets Storage objects alongside the DB dump.
supabase storage ls --remote -r --output-format json ss:///invoice-assets > dump/storage-manifest.json
if jq -e 'if type == "array" then length > 0 else false end' dump/storage-manifest.json > /dev/null; then
  supabase storage cp --remote -r ss:///invoice-assets dump/storage
fi

: "${AGE_PUBLIC_KEY:?AGE_PUBLIC_KEY is required}"
stamp=$(date -u +%Y-%m-%dT%H%MZ)
file="${BACKUP_PREFIX}-${stamp}.tar.gz.age"

# Compress first: encrypted data cannot be compressed afterwards.
tar -C dump -czf - . | age --recipient "$AGE_PUBLIC_KEY" --output "$file"
rm -rf dump

echo "BACKUP_CREATED=true" >> "$GITHUB_ENV"
echo "BACKUP_FILE=$file" >> "$GITHUB_ENV"
echo "BACKUP_NAME=${BACKUP_PREFIX}-${stamp}" >> "$GITHUB_ENV"
```

**Gate:**

```bash
bash -n .github/scripts/backup-supabase.sh
```

**Expect:** Command exits with code 0 and no syntax errors.

---

#### Step 2. Create `.github/workflows/deploy-prod.yml`

Create `.github/workflows/deploy-prod.yml` with the exact contents below:

````yaml
name: deploy-prod

# Deploys a v* release tag (or manual run) to the Prod Supabase project and
# Prod Cloudflare Pages project after taking a pre-deploy encrypted backup.
on:
  push:
    tags:
      - 'v*'
  workflow_dispatch:
  workflow_call:

# One Prod deploy at a time. Never cancel a running one: a half-applied
# migration run must finish.
concurrency:
  group: deploy-prod
  cancel-in-progress: false

permissions:
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    timeout-minutes: 25
    environment: prod
    env:
      SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
      SUPABASE_DB_PASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}
      SUPABASE_PROJECT_REF: ${{ vars.SUPABASE_PROJECT_REF }}
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4
        with:
          version: 10

      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm

      - uses: supabase/setup-cli@v1
        with:
          version: 3.4.0

      - uses: actions/setup-go@v5
        with:
          go-version: stable
          cache: false

      - name: Install age
        # Ubuntu's apt age is too old for post-quantum keys (age1pq1...). Build the same
        # release we use locally from the official module (checked by the Go checksum DB).
        run: |
          go install filippo.io/age/cmd/age@v1.4.0
          echo "$(go env GOPATH)/bin" >> "$GITHUB_PATH"

      - run: pnpm install --frozen-lockfile

      - name: Link Prod project
        run: supabase link --project-ref "$SUPABASE_PROJECT_REF"

      - name: Pre-deploy encrypted backup (DB and invoice-assets Storage)
        env:
          BACKUP_PREFIX: dispatch-tracker-prod-predeploy
          AGE_PUBLIC_KEY: ${{ vars.BACKUP_AGE_PUBLIC_KEY }}
          ALLOW_EMPTY_BOOTSTRAP: 'true'
        run: bash .github/scripts/backup-supabase.sh

      - name: Upload pre-deploy backup artifact
        if: env.BACKUP_CREATED == 'true'
        uses: actions/upload-artifact@v4
        with:
          name: ${{ env.BACKUP_NAME }}
          path: ${{ env.BACKUP_FILE }}
          retention-days: 90
          # Already compressed and encrypted: do not try to compress it again.
          compression-level: 0
          if-no-files-found: error

      - name: Show pending migrations
        run: |
          {
            echo '### Pending Prod migrations'
            echo '```'
            supabase db push --remote --dry-run
            echo '```'
          } | tee -a "$GITHUB_STEP_SUMMARY"

      - name: Apply migrations
        run: supabase db push --remote --yes

      - name: Deploy edge functions
        run: supabase functions deploy --yes

      - name: Build web app with Prod env
        env:
          VITE_SUPABASE_URL: https://${{ vars.SUPABASE_PROJECT_REF }}.supabase.co
          VITE_SUPABASE_ANON_KEY: ${{ secrets.SUPABASE_ANON_KEY }}
        run: pnpm build

      - name: Deploy to Cloudflare Pages (Prod)
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy dist --project-name=${{ vars.CLOUDFLARE_PAGES_PROJECT }} --branch=main --commit-dirty=true

      - name: Smoke check
        env:
          APP_SITE_URL: ${{ vars.APP_SITE_URL }}
          CLOUDFLARE_PAGES_PROJECT: ${{ vars.CLOUDFLARE_PAGES_PROJECT }}
        run: |
          target="${APP_SITE_URL:-https://${CLOUDFLARE_PAGES_PROJECT}.pages.dev}"
          curl --fail --silent --show-error --retry 5 --retry-delay 5 "$target" > /dev/null
````

**Gate:**

```bash
pnpm format -- .github/workflows/deploy-prod.yml && pnpm format:check
```

**Expect:** Prettier formats `.github/workflows/deploy-prod.yml` (if needed) and `pnpm format:check` exits with code 0.

---

#### Step 3. Update `.github/workflows/keepalive.yml` to include `prod`

Edit `.github/workflows/keepalive.yml` with these exact replacements:

**Edit 1** (anchor: lines 3–5):

- Target:

```yaml
# Free Supabase projects pause after about 7 days without activity. Send one
# cheap database request a day so UAT never pauses. Add `prod` to the matrix
# when the prod project exists.
```

- Replacement:

```yaml
# Free Supabase projects pause after about 7 days without activity. Send one
# cheap database request a day so UAT and Prod never pause.
```

**Edit 2** (anchor: lines 19–22):

- Target:

```yaml
strategy:
  fail-fast: false
  matrix:
    environment: [uat]
```

- Replacement:

```yaml
strategy:
  fail-fast: false
  matrix:
    environment: [uat, prod]
```

**Gate:**

```bash
pnpm format -- .github/workflows/keepalive.yml && pnpm format:check
```

**Expect:** `pnpm format:check` exits with code 0, and `grep -n "prod" .github/workflows/keepalive.yml` shows `environment: [uat, prod]`.

---

#### Step 4. Update `.github/workflows/backup.yml` to include `prod` and `invoice-assets` Storage

Edit `.github/workflows/backup.yml` with this exact replacement:

**Edit 1** (anchor: lines 1–108):

- Target:

```yaml
name: backup

# Free Supabase projects have no automated backups. Dump the database every
# night, compress and encrypt it with age (public key only: the private key never
# lives in GitHub) and keep it as a workflow artifact for 90 days.
#
# This repo is public, so anyone signed in to GitHub can download the artifact.
# The encryption is what keeps the data private. Do not use this for prod data.
# Add `prod` to the matrix only after moving to a private store.
on:
  schedule:
    - cron: '43 17 * * *'
  workflow_dispatch:

permissions:
  contents: read

jobs:
  backup:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        environment: [uat]
    environment: ${{ matrix.environment }}
    concurrency:
      group: backup-${{ matrix.environment }}
      cancel-in-progress: false
    env:
      SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
      SUPABASE_DB_PASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}
      SUPABASE_PROJECT_REF: ${{ vars.SUPABASE_PROJECT_REF }}
    steps:
      - uses: actions/checkout@v4

      - uses: supabase/setup-cli@v1
        with:
          version: 3.4.0

      - uses: actions/setup-go@v5
        with:
          go-version: stable
          cache: false

      - name: Install age
        # Ubuntu's apt age is too old for post-quantum keys (age1pq1...). Build the same
        # release we use locally from the official module (checked by the Go checksum DB).
        run: |
          go install filippo.io/age/cmd/age@v1.4.0
          echo "$(go env GOPATH)/bin" >> "$GITHUB_PATH"

      - name: Link project
        run: supabase link --project-ref "$SUPABASE_PROJECT_REF"

      - name: Dump roles, schema and data
        run: |
          mkdir -p dump
          supabase db dump --remote --role-only --file dump/roles.sql
          supabase db dump --remote --file dump/schema.sql
          # public holds the app data. From auth keep only users and identities. The other
          # auth tables (sessions, tokens, MFA, OAuth, SSO, audit log) are rebuilt on sign-in,
          # and their columns change between Supabase versions, which breaks a restore into a
          # different version. A new auth table added by Supabase is included until listed here.
          # Supabase Storage objects are not in a database dump: back them up separately if the
          # app starts using Storage.
          skip_auth=""
          for t in audit_log_entries custom_oauth_providers flow_state instances oauth_clients \
            sessions mfa_amr_claims mfa_factors mfa_challenges mfa_recovery_code_sets \
            mfa_recovery_codes oauth_authorizations oauth_client_states oauth_consents \
            one_time_tokens refresh_tokens sso_providers saml_providers saml_relay_states \
            scim_tokens scim_users sso_domains webauthn_challenges webauthn_credentials; do
            skip_auth="${skip_auth:+$skip_auth,}auth.$t"
          done
          supabase db dump --remote --data-only --use-copy --schema public,auth \
            --exclude "$skip_auth" --file dump/data.sql
          ls -l dump
          # A near-empty dump means something went wrong. Fail instead of uploading it.
          test "$(wc -c < dump/schema.sql)" -gt 5000
          test "$(wc -c < dump/data.sql)" -gt 500

      - name: Encrypt
        env:
          AGE_PUBLIC_KEY: ${{ vars.BACKUP_AGE_PUBLIC_KEY }}
        run: |
          test -n "$AGE_PUBLIC_KEY"
          stamp=$(date -u +%Y-%m-%dT%H%MZ)
          file="dispatch-tracker-${{ matrix.environment }}-${stamp}.tar.gz.age"
          echo "BACKUP_FILE=$file" >> "$GITHUB_ENV"
          echo "BACKUP_NAME=dispatch-tracker-${{ matrix.environment }}-${stamp}" >> "$GITHUB_ENV"
          # Compress first: encrypted data cannot be compressed afterwards.
          tar -C dump -czf - . | age --recipient "$AGE_PUBLIC_KEY" --output "$file"
          rm -rf dump

      - name: Upload as a workflow artifact
        uses: actions/upload-artifact@v4
        with:
          name: ${{ env.BACKUP_NAME }}
          path: ${{ env.BACKUP_FILE }}
          # 90 days is the maximum GitHub allows on a public repository.
          retention-days: 90
          # Already compressed and encrypted: do not try to compress it again.
          compression-level: 0
          if-no-files-found: error

      - name: Summary
        run: |
          echo "Backup artifact: $BACKUP_NAME ($(wc -c < "$BACKUP_FILE") bytes), kept 90 days" | tee -a "$GITHUB_STEP_SUMMARY"
```

- Replacement:

```yaml
name: backup

# Free Supabase projects have no automated backups. Dump the database and
# invoice-assets Storage objects every night, compress and encrypt with age
# (public key only: the private key never lives in GitHub) and keep as a
# workflow artifact for 90 days.
on:
  schedule:
    - cron: '43 17 * * *'
  workflow_dispatch:

permissions:
  contents: read

jobs:
  backup:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        environment: [uat, prod]
    environment: ${{ matrix.environment }}
    concurrency:
      group: backup-${{ matrix.environment }}
      cancel-in-progress: false
    env:
      SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
      SUPABASE_DB_PASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}
      SUPABASE_PROJECT_REF: ${{ vars.SUPABASE_PROJECT_REF }}
    steps:
      - uses: actions/checkout@v4

      - uses: supabase/setup-cli@v1
        with:
          version: 3.4.0

      - uses: actions/setup-go@v5
        with:
          go-version: stable
          cache: false

      - name: Install age
        # Ubuntu's apt age is too old for post-quantum keys (age1pq1...). Build the same
        # release we use locally from the official module (checked by the Go checksum DB).
        run: |
          go install filippo.io/age/cmd/age@v1.4.0
          echo "$(go env GOPATH)/bin" >> "$GITHUB_PATH"

      - name: Link project
        run: supabase link --project-ref "$SUPABASE_PROJECT_REF"

      - name: Dump database, Storage and encrypt
        env:
          BACKUP_PREFIX: dispatch-tracker-${{ matrix.environment }}
          AGE_PUBLIC_KEY: ${{ vars.BACKUP_AGE_PUBLIC_KEY }}
        run: bash .github/scripts/backup-supabase.sh

      - name: Upload as a workflow artifact
        uses: actions/upload-artifact@v4
        with:
          name: ${{ env.BACKUP_NAME }}
          path: ${{ env.BACKUP_FILE }}
          retention-days: 90
          # Already compressed and encrypted: do not try to compress it again.
          compression-level: 0
          if-no-files-found: error

      - name: Summary
        run: |
          echo "Backup artifact: $BACKUP_NAME ($(wc -c < "$BACKUP_FILE") bytes), kept 90 days" | tee -a "$GITHUB_STEP_SUMMARY"
```

**Gate:**

```bash
pnpm format -- .github/workflows/backup.yml && pnpm format:check
```

**Expect:** `pnpm format:check` exits with code 0.

---

#### Step 5. Enable `workflow_call` on `.github/workflows/deploy-docs-prod.yml` and create `.github/workflows/promote-prod.yml`

1. Edit `.github/workflows/deploy-docs-prod.yml` with this exact replacement:

**Edit 1** (anchor: lines 5–10):

- Target:

```yaml
on:
  push:
    tags:
      - 'v*'
  workflow_dispatch:
```

- Replacement:

```yaml
on:
  push:
    tags:
      - 'v*'
  workflow_dispatch:
  workflow_call:
```

2. Create `.github/workflows/promote-prod.yml` with the exact contents below:

```yaml
name: promote-prod

# One-click Prod release from main:
# 1. Verifies the run was triggered from main.
# 2. Deploys the Prod app (deploy-prod) and Prod docs (deploy-docs-prod).
# 3. Once both succeed, increments the latest v* semver tag (patch/minor/major)
#    and publishes a GitHub Release with auto-generated notes.
on:
  workflow_dispatch:
    inputs:
      bump:
        description: 'Version increment for this Prod release'
        type: choice
        required: true
        default: patch
        options:
          - patch
          - minor
          - major

concurrency:
  group: promote-prod
  cancel-in-progress: false

permissions:
  contents: write

jobs:
  verify-main:
    runs-on: ubuntu-latest
    timeout-minutes: 2
    steps:
      - name: Ensure release is promoted from main
        run: |
          if [ "${{ github.ref }}" != "refs/heads/main" ]; then
            echo "promote-prod must be run from main (got ${{ github.ref }})." >&2
            exit 1
          fi

  deploy-app:
    needs: verify-main
    uses: ./.github/workflows/deploy-prod.yml
    secrets: inherit

  deploy-docs:
    needs: verify-main
    uses: ./.github/workflows/deploy-docs-prod.yml
    secrets: inherit

  tag-release:
    needs: [deploy-app, deploy-docs]
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Compute next semver tag and create GitHub Release
        env:
          BUMP: ${{ inputs.bump }}
          GH_TOKEN: ${{ github.token }}
        run: |
          git fetch --tags origin
          latest=$(git tag --list 'v[0-9]*.[0-9]*.[0-9]*' --sort=-v:refname | head -n 1 || true)
          if [ -z "$latest" ]; then
            major=0
            minor=0
            patch=0
          else
            version="${latest#v}"
            version="${version%%+*}"
            IFS='.' read -r major minor patch <<< "$version"
          fi

          case "$BUMP" in
            major)
              major=$((major + 1))
              minor=0
              patch=0
              ;;
            minor)
              minor=$((minor + 1))
              patch=0
              ;;
            patch)
              patch=$((patch + 1))
              ;;
            *)
              echo "Invalid bump type: $BUMP" >&2
              exit 1
              ;;
          esac

          release_stamp=$(date -u +%Y%m%d%H%M)
          next_tag="v${major}.${minor}.${patch}+${release_stamp}"
          gh release create "$next_tag" \
            --target "$GITHUB_SHA" \
            --title "$next_tag" \
            --generate-notes

          {
            echo "### Promoted to Prod: \`$next_tag\`"
            echo "- Previous tag: \`${latest:-none}\`"
            echo "- Commit: \`$GITHUB_SHA\`"
          } | tee -a "$GITHUB_STEP_SUMMARY"
```

**Gate:**

```bash
pnpm format -- .github/workflows/deploy-docs-prod.yml .github/workflows/promote-prod.yml && pnpm format:check
```

**Expect:** `pnpm format:check` exits with code 0.

---

#### Step 6. Update `docs/deployment.md`

Edit `docs/deployment.md` with these exact replacements:

**Edit 1** (anchor: lines 1–19):

- Target:

````markdown
# Deployment, backups and restore

How a change gets to UAT, what runs when, and what to do when something breaks. The reasons behind these choices are in [0015 UAT deployment](architecture/0015-UAT-Deployment.md). Prod is not built yet (see "Not built yet").

## Shipping a change

```
feature branch -> pull request -> ci passes -> merge commit -> main -> ci -> deploy-uat
```

1. Branch from `main`, work locally, run `pnpm test:all`.
2. Open a pull request to `main`. Two checks must pass: `lint-and-unit` and `db-and-e2e`. A pull request that only changes docs, plans or `*.md` skips both and still merges.
3. Merge with a **merge commit** (squash and rebase are off). Nobody pushes straight to `main`, and there is no bypass.
4. The merge runs `ci` on `main`. When it passes, `deploy-uat` deploys that same commit.
5. Open https://dispatch-tracker-uat.pages.dev and check the change.

A merge that only changes docs does not run `ci`, so it does not deploy.
````

- Replacement:

````markdown
# Deployment, backups and restore

How a change gets to UAT and Prod, what runs when, and what to do when something breaks. The reasons behind these choices are in [0015 UAT deployment](architecture/0015-UAT-Deployment.md) and [0031 Prod deployment and backups](architecture/0031-Prod-Deployment-And-Backups.md).

## Shipping a change

```
feature branch -> pull request -> ci passes -> merge commit -> main -> ci -> deploy-uat -> promote-prod -> Prod
```

1. Branch from `main`, work locally, run `pnpm test:all`.
2. Open a pull request to `main`. Two checks must pass: `lint-and-unit` and `db-and-e2e`. A pull request that only changes docs, plans or `*.md` skips both and still merges.
3. Merge with a **merge commit** (squash and rebase are off). Nobody pushes straight to `main`, and there is no bypass.
4. The merge runs `ci` on `main`. When it passes, `deploy-uat` deploys that same commit.
5. Open https://dispatch-tracker-uat.pages.dev and check the change.
6. When ready to release to Prod, run `promote-prod` in GitHub Actions (see [Deploying to Prod (developer guide)](#deploying-to-prod-developer-guide) below).

A merge that only changes docs does not run `ci`, so it does not deploy the app (changes to `docs-site/**` deploy the UAT user guide via `deploy-docs-uat`).

## Deploying to Prod (developer guide)

Prod releases are automated by `.github/workflows/promote-prod.yml` so you do not have to calculate or push version tags manually.

1. **Verify UAT first:** confirm the target commit on `main` passed `ci`, ran `deploy-uat`, and works as expected on https://dispatch-tracker-uat.pages.dev.
2. **Run `promote-prod` in GitHub Actions:**
   - Open **GitHub → Actions → `promote-prod` → Run workflow**.
   - Keep **Use workflow from** set to `Branch: main` (the workflow rejects non-`main` branches).
   - Choose **Version increment for this Prod release**:
     - `patch` (`vX.Y.Z` → `vX.Y.(Z+1)+YYYYMMDDHHMM`) for bug fixes and small tweaks
     - `minor` (`vX.Y.Z` → `vX.(Y+1).0+YYYYMMDDHHMM`) for new features
     - `major` (`vX.Y.Z` → `v(X+1).0.0+YYYYMMDDHHMM`) for breaking or milestone releases
   - Click **Run workflow**.
3. **Monitor the run:**
   - `promote-prod` deploys both the app (`deploy-prod`) and docs site (`deploy-docs-prod`) in parallel.
   - Once both succeed, `tag-release` automatically computes the next `vX.Y.Z+YYYYMMDDHHMM` UTC tag (`v0.0.1+...` / `v0.1.0+...` / `v1.0.0+...` on the first release), tags the deployed `main` commit, and publishes a GitHub Release with auto-generated notes.
   - Check **Pending Prod migrations** and **Promoted to Prod** in the job summary, confirm **Pre-deploy encrypted backup** uploaded a `dispatch-tracker-prod-predeploy-*` artifact (skipped only on initial empty-DB bootstrap), and open your Prod URL (`APP_SITE_URL` or `https://<CLOUDFLARE_PAGES_PROJECT>.pages.dev`) to verify.
4. **Hotfixes & standalone re-deploys:**
   - **Hotfix:** branch from `main`, merge a PR so `ci` and `deploy-uat` validate the fix first, then run `promote-prod` with `patch`.
   - **Standalone / emergency re-deploy:** you can still run `deploy-prod` or `deploy-docs-prod` individually via **Run workflow**, or push a `v*` tag manually.
````

**Edit 2** (anchor: lines 22–47):

- Target:

```markdown
| Workflow           | Trigger                                                | What it does                                                                                                                                                                                           |
| ------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ci`               | pull request, push to `main` (not docs-only)           | `changes` decides if code changed. `lint-and-unit` runs lint, typecheck, vitest and Deno tests. `db-and-e2e` starts local Supabase, checks the generated types, runs pgTAP and Playwright.             |
| `deploy-uat`       | `ci` succeeds on a push to `main`, or run by hand      | Links the UAT project, prints pending migrations in the job summary, runs `db push`, deploys the edge function, builds with the UAT environment, deploys to Cloudflare Pages, checks the site answers. |
| `deploy-docs-uat`  | push to `main` touching `docs-site/**`, or run by hand | Checks and builds `docs-site/` (`astro check` + `pnpm docs:build`) and deploys `docs-site/dist` to the UAT Cloudflare Pages docs project (`CLOUDFLARE_DOCS_PAGES_PROJECT`).                            |
| `deploy-docs-prod` | push of a `v*` tag, or run by hand                     | Checks and builds `docs-site/` and deploys `docs-site/dist` to the Prod Cloudflare Pages docs project (`CLOUDFLARE_DOCS_PAGES_PROJECT` in the `prod` environment).                                     |
| `keepalive`        | daily 03:17 UTC, or by hand                            | One database request through the API so the free UAT project does not pause after about 7 days idle. Fails (and GitHub emails) if the project is down or paused.                                       |
| `backup`           | daily 17:43 UTC, or by hand                            | Dumps roles, schema and data, compresses, encrypts with `age`, keeps it as an artifact for 90 days.                                                                                                    |

`deploy-uat` only deploys pushes from this repository. A pull request from a fork never gets the UAT secrets.

## Setting up an environment (one time)

The GitHub **environment** `uat` holds everything. Add each item under Settings, Environments, `uat`, never at repository level, or `prod` would share the values later.

| Kind     | Name                            | Where the value comes from                                                                             |
| -------- | ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Secret   | `SUPABASE_ACCESS_TOKEN`         | Supabase account, Access Tokens (name it `uat-deploy-github-actions`)                                  |
| Secret   | `SUPABASE_DB_PASSWORD`          | the database password set when creating the project                                                    |
| Secret   | `SUPABASE_ANON_KEY`             | Supabase project, Settings, API Keys                                                                   |
| Secret   | `CLOUDFLARE_API_TOKEN`          | Cloudflare token with only Account, Developer Platform, Pages, Edit                                    |
| Secret   | `CLOUDFLARE_ACCOUNT_ID`         | Cloudflare dashboard                                                                                   |
| Variable | `SUPABASE_PROJECT_REF`          | Supabase project, Settings, General, Reference ID (20 letters)                                         |
| Variable | `CLOUDFLARE_PAGES_PROJECT`      | the Pages project name (`dispatch-tracker-uat`)                                                        |
| Variable | `CLOUDFLARE_DOCS_PAGES_PROJECT` | the Pages project name for the user-guide docs (`dispatch-tracker-docs-uat` / `dispatch-tracker-docs`) |
| Variable | `DOCS_SITE_URL`                 | _(optional)_ full canonical URL of the docs site if using a custom domain                              |
| Variable | `BACKUP_AGE_PUBLIC_KEY`         | the **public** age key (see below)                                                                     |
```

- Replacement:

```markdown
| Workflow           | Trigger                                                | What it does                                                                                                                                                                                        |
| ------------------ | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci`               | pull request, push to `main` (not docs-only)           | `changes` decides if code changed. `lint-and-unit` runs lint, typecheck, vitest and Deno tests. `db-and-e2e` starts local Supabase, checks the generated types, runs pgTAP and Playwright.          |
| `deploy-uat`       | `ci` succeeds on a push to `main`, or run by hand      | Links the UAT project, prints pending migrations in the job summary, runs `db push`, deploys edge functions, builds with the UAT environment, deploys to Cloudflare Pages, checks the site answers. |
| `deploy-prod`      | called by `promote-prod`, `v*` tag, or by hand         | Runs in `prod`. Takes a pre-deploy DB + Storage backup (skipped on initial empty bootstrap), pushes migrations, deploys edge functions, builds and deploys to Cloudflare Pages.                     |
| `deploy-docs-uat`  | push to `main` touching `docs-site/**`, or run by hand | Checks and builds `docs-site/` (`astro check` + `pnpm docs:build`) and deploys `docs-site/dist` to the UAT Cloudflare Pages docs project (`CLOUDFLARE_DOCS_PAGES_PROJECT`).                         |
| `deploy-docs-prod` | called by `promote-prod`, `v*` tag, or by hand         | Checks and builds `docs-site/` and deploys `docs-site/dist` to the Prod Cloudflare Pages docs project (`CLOUDFLARE_DOCS_PAGES_PROJECT` in the `prod` environment).                                  |
| `promote-prod`     | run by hand on `main` (`patch` / `minor` / `major`)    | Verifies `main`, runs `deploy-prod` and `deploy-docs-prod`, then increments the latest `v*` semver tag and publishes a GitHub Release with auto-generated notes.                                    |
| `keepalive`        | daily 03:17 UTC, or by hand                            | One database request a day against `uat` and `prod` so free Supabase projects do not pause after about 7 days idle. Fails (and GitHub emails) if a project is down or paused.                       |
| `backup`           | daily 17:43 UTC, or by hand                            | Dumps roles, schema, data and `invoice-assets` Storage for `uat` and `prod`, compresses, encrypts with `age`, keeps as an artifact for 90 days.                                                     |

`deploy-uat` only deploys pushes from this repository. A pull request from a fork never gets environment secrets.

## Setting up an environment (one time)

Each environment has its own GitHub **Environment** under Settings, Environments (`uat` and `prod`) — never add these at repository level, or `uat` and `prod` would share values. Leave `prod` without Required Reviewers and allow `main` + `v*` tags (or all branches/tags) so scheduled `keepalive` and `backup` runs execute unattended on `main`; gate prod releases with `v*` tag protection rules if desired.

| Kind     | Name                            | Environments               | Where the value comes from                                                                                           |
| -------- | ------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Secret   | `SUPABASE_ACCESS_TOKEN`         | `uat`, `prod`              | Supabase account, Access Tokens (project-scoped; include API gateway key read scopes for `supabase storage` backups) |
| Secret   | `SUPABASE_DB_PASSWORD`          | `uat`, `prod`              | the database password set when creating the project                                                                  |
| Secret   | `SUPABASE_ANON_KEY`             | `uat`, `prod`              | Supabase project, Settings, API Keys                                                                                 |
| Secret   | `CLOUDFLARE_API_TOKEN`          | `uat`, `prod`              | Cloudflare token with only Account, Developer Platform, Pages, Edit                                                  |
| Secret   | `CLOUDFLARE_ACCOUNT_ID`         | `uat`, `prod`              | Cloudflare dashboard                                                                                                 |
| Variable | `SUPABASE_PROJECT_REF`          | `uat`, `prod`              | Supabase project, Settings, General, Reference ID (20 letters)                                                       |
| Variable | `CLOUDFLARE_PAGES_PROJECT`      | `uat`, `prod`              | the Pages project name (`dispatch-tracker-uat` / `dispatch-tracker-prod`)                                            |
| Variable | `APP_SITE_URL`                  | `prod` _(optional)_        | full canonical URL of the prod web app if using a custom domain                                                      |
| Variable | `CLOUDFLARE_DOCS_PAGES_PROJECT` | `uat`, `prod`              | the Pages project name for the user-guide docs (`dispatch-tracker-docs-uat` / `dispatch-tracker-docs`)               |
| Variable | `DOCS_SITE_URL`                 | `uat`, `prod` _(optional)_ | full canonical URL of the docs site if using a custom domain                                                         |
| Variable | `BACKUP_AGE_PUBLIC_KEY`         | `uat`, `prod`              | the **public** age key (separate key pair per environment; see below)                                                |
```

**Edit 3** (anchor: lines 109–144):

- Target:

````markdown
## Backups

- Run it from Actions, `backup`, Run workflow, or wait for the nightly run. The result is an artifact at the bottom of the run page, kept 90 days (the most GitHub allows on a public repository).
- The repository is public, so any signed-in GitHub user can download an artifact. The encryption is what protects it. This is acceptable for UAT test data. It is **not** acceptable for prod.
- Supabase Storage files are not in a database dump. Back them up separately if the app starts using Storage.

## Restoring a backup

Tested 2026-12-03 on a local stack. Do not restore into a public environment a backup that still holds the demo accounts.

1. Download the artifact from the run page and unzip it. It holds one `.tar.gz.age` file.
2. Put the private key from the password manager in a temporary file, then:
   ```bash
   age -d -i key.txt dispatch-tracker-uat-*.tar.gz.age | tar -xz
   ```
   This gives `roles.sql`, `schema.sql` and `data.sql`.
3. Make an empty target with the migrations applied and no seeds: locally `supabase db reset --no-seed`, on a hosted project `supabase db push --remote`.
4. Empty the two tables the migrations fill, then load the data:
   ```bash
   docker exec -i supabase_db_dispatch-tracker psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
     -c "truncate table public.app_permissions, public.roles cascade;"
   docker exec -i supabase_db_dispatch-tracker psql -U postgres -d postgres -v ON_ERROR_STOP=1 < data.sql
   ```
5. Compare the row counts with what you expect.
6. Delete `key.txt` and the decrypted `.sql` files.
7. Locally, `pnpm db:reset` puts your normal seeded data back.
````

- Replacement:

````markdown
## Backups

- Run it from Actions, `backup`, Run workflow, or wait for the nightly run. `deploy-prod` also writes a pre-deploy backup before pushing migrations (once the database has been bootstrapped).
- Each archive contains `roles.sql`, `schema.sql`, `data.sql`, `storage-manifest.json`, and `storage/invoice-assets/` (when `invoice-assets` has objects).
- The archive is kept as a workflow artifact for 90 days, encrypted with `age` (`BACKUP_AGE_PUBLIC_KEY`). While the repository is public, any signed-in GitHub user can download the encrypted artifact; keep the private key offline in a password manager and plan to make the repository private before storing sensitive production data.

## Restoring a backup

Tested 2026-12-03 on a local stack. Do not restore into a public environment a backup that still holds the demo accounts.

1. Download the artifact from the run page and unzip it. It holds one `.tar.gz.age` file.
2. Put the private key from the password manager in a temporary file, then:
   ```bash
   age -d -i key.txt dispatch-tracker-*.tar.gz.age | tar -xz
   ```
   This gives `roles.sql`, `schema.sql`, `data.sql`, `storage-manifest.json`, and `storage/` (with `invoice-assets/` if present).
3. Make an empty target with the migrations applied and no seeds: locally `supabase db reset --no-seed`, on a hosted project `supabase db push --remote`.
4. Empty the two tables the migrations fill, then load the data:
   ```bash
   docker exec -i supabase_db_dispatch-tracker psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
     -c "truncate table public.app_permissions, public.roles cascade;"
   docker exec -i supabase_db_dispatch-tracker psql -U postgres -d postgres -v ON_ERROR_STOP=1 < data.sql
   ```
5. If `storage/invoice-assets/` has files, restore them to the `invoice-assets` bucket (`supabase storage cp --remote -r storage/invoice-assets ss:///` for a linked hosted project, or without `--remote` locally).
6. Compare the row counts and `storage-manifest.json` with what you expect.
7. Delete `key.txt`, `storage/`, `storage-manifest.json`, and the decrypted `.sql` files.
8. Locally, `pnpm db:reset` puts your normal seeded data back.
````

**Edit 4** (anchor: lines 164–166):

- Target:

```markdown
## Not built yet

Prod deploy (from a `v*` tag, with required reviewers), a private store for prod backups, an automated restore check, a restore onto a new hosted project, notifications. The list is in `.agents/plans/T3C-NNN-CICD-Environments-Draft.md`.
```

- Replacement:

```markdown
## Not built yet

A private off-GitHub store for prod backups (if keeping the repository public), an automated restore check, a restore test onto a new hosted project, notifications.
```

**Gate:**

```bash
pnpm format -- docs/deployment.md && pnpm format:check
```

**Expect:** `pnpm format:check` exits with code 0.

---

#### Step 7. Document the architecture decision in `docs/architecture/0031-Prod-Deployment-And-Backups.md` and link it in `AGENTS.md`

1. Create `docs/architecture/0031-Prod-Deployment-And-Backups.md` with the exact contents below:

```markdown
# 0031 Prod deployment and backups

- Ticket: T3C-D132, T3C-D133, T3C-D134
- Plan: `.agents/plans/T3C-D132-D133-D134-Prod-Deploy-Keepalive-And-Backups.md`
- Date: 2026-12-29
- Status: accepted

## Decision

Prod releases are promoted from `main` via `.github/workflows/promote-prod.yml` (`workflow_dispatch` with a `patch`/`minor`/`major` bump choice), which runs `.github/workflows/deploy-prod.yml` and `.github/workflows/deploy-docs-prod.yml` via `workflow_call` against the `prod` GitHub Environment and then creates a `vX.Y.Z+YYYYMMDDHHMM` (UTC) tag and GitHub Release. Scheduled prod maintenance (`keepalive.yml` and `backup.yml`) also runs against the `prod` GitHub Environment on `main`. Both scheduled and pre-deploy backups encrypt database dumps (`roles.sql`, `schema.sql`, `data.sql`) and `invoice-assets` Storage objects with `age` v1.4.0.

## Shared `prod` environment and release automation

- Scheduled cron workflows (`keepalive.yml` at `17 3 * * *` and `backup.yml` at `43 17 * * *`) run on `main` without human interaction.
- To keep configuration in a single `prod` GitHub Environment, `prod` allows `main` and `v*` tags (or all branches/tags) and has no Required Reviewers.
- `promote-prod.yml` verifies `github.ref == 'refs/heads/main'` before deploying, runs both app and docs deploys before tagging, and uses `GITHUB_TOKEN` (`contents: write`) to create the `v*` tag and GitHub Release so no extra PAT is required and `push: tags` does not double-trigger `deploy-prod` or `deploy-docs-prod`.

## Storage in backups

`0055_invoice_templates.sql` stores company logos and fonts in the `invoice-assets` Storage bucket, which `supabase db dump` does not capture. `.github/scripts/backup-supabase.sh` runs `supabase storage ls --remote -r --output-format json ss:///invoice-assets` and copies objects with `supabase storage cp --remote -r` into the encrypted archive before running `age`.

## Bootstrap guard in `deploy-prod.yml`

On the initial deployment to an empty Supabase project, `schema.sql` has no `public` tables (`<= 5000` bytes) and `invoice-assets` does not exist yet. When `ALLOW_EMPTY_BOOTSTRAP=true` and `schema.sql <= 5000` bytes, `.github/scripts/backup-supabase.sh` skips the pre-deploy artifact so the first `supabase db push --remote --yes` succeeds cleanly; all subsequent prod deploys enforce full DB + Storage pre-deploy backups.
```

2. Edit `AGENTS.md` with this exact replacement:

**Edit 1** (anchor: line 107):

- Target:

```markdown
- Deployment: [0015 UAT deployment](docs/architecture/0015-UAT-Deployment.md). A merge to `main` deploys to UAT after `ci` passes.
```

- Replacement:

```markdown
- Deployment: [0015 UAT deployment](docs/architecture/0015-UAT-Deployment.md), [0031 Prod deployment and backups](docs/architecture/0031-Prod-Deployment-And-Backups.md). Merges to `main` deploy to UAT; `promote-prod` promotes `main` to Prod and tags releases.
```

**Gate:**

```bash
pnpm format -- docs/architecture/0031-Prod-Deployment-And-Backups.md AGENTS.md && pnpm format:check
```

**Expect:** `pnpm format:check` exits with code 0.

---

#### Step 8. Full verification gate

Run formatting, lint, typecheck, unit tests, and Deno function tests locally (workflow files trigger `ci` on PR).

**Gate:**

```bash
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm test:fn
```

**Expect:** Every command exits with code 0 and zero errors.

---

### Phase 2: Manual GitHub & Supabase Setup (after PR merges to `main`)

1. **Generate Prod `age` key pair & finish `prod` Environment settings**:
   - Run `age-keygen -o prod-backup.key` locally, save the **entire** `prod-backup.key` file in your password manager, then delete the local file.
   - Add variable `BACKUP_AGE_PUBLIC_KEY` (`age1pq1...`) to the `prod` GitHub Environment (and optionally `APP_SITE_URL` if using a custom domain).
   - Ensure your Prod `SUPABASE_ACCESS_TOKEN` (and UAT token for `backup.yml`) includes `api_gateway_keys_read` + `api_gateway_keys_secret_read` scopes so `supabase storage ls/cp --remote` succeeds.
   - In GitHub **Settings → Environments → `prod`**: ensure **Required reviewers** is **off** and deployment branches/tags allow **`main` and `v*` tags** (or "All branches and tags") so scheduled `keepalive` and `backup` runs on `main` execute unattended. _(Do not add a blocking Tag Ruleset on `v*` unless GitHub Actions is allowed to bypass it, or `promote-prod` cannot create tags.)_
2. **Verify `keepalive` and `backup` manually**:
   - In GitHub **Actions**, run `keepalive` and `backup` manually (`workflow_dispatch`) and confirm both `uat` and `prod` jobs succeed and `backup` uploads both encrypted artifacts.

### Phase 3: Developer Step-by-Step Guide to Deploy the Production App

Follow these steps for the initial Prod release and every subsequent release:

1. **Verify the commit on UAT first**:
   - Confirm your PR is merged to `main`, `ci` passed, `deploy-uat` succeeded, and the changes work on `https://dispatch-tracker-uat.pages.dev`.
2. **Run `promote-prod` in GitHub Actions**:
   - Open **GitHub → Actions → `promote-prod` → Run workflow**.
   - Leave **Use workflow from** on `Branch: main`.
   - Select **Version increment for this Prod release**: `patch` (bug fixes), `minor` (new features), or `major` (breaking/milestone release), then click **Run workflow**.
3. **Confirm the workflow steps succeeded**:
   - Wait for `verify-main`, `deploy-app` (`deploy-prod`), `deploy-docs` (`deploy-docs-prod`), and `tag-release` to finish green.
   - Check the **Pending Prod migrations** and **Promoted to Prod** summaries, confirm **Pre-deploy encrypted backup** uploaded a `dispatch-tracker-prod-predeploy-*` artifact (skipped only on initial empty-DB bootstrap), and verify the new `v*` tag + GitHub Release were created automatically.
4. **First-time Prod Supabase Dashboard setup (initial release only)**:
   - Configure **Authentication → URL Configuration** (Site URL + Redirect URLs for `<site>` and `<site>/update-password`).
   - Configure **Authentication → Sign In / Providers → Email** (**Confirm email** on), custom **SMTP Settings**, and paste `supabase/templates/confirmation.html` and `supabase/templates/recovery.html` into **Email Templates**.
   - Sign up on the Prod URL, confirm your email, then promote your account to Super Admin in the Supabase SQL Editor (see `docs/deployment.md`).
   - Provision intentional Prod business data (companies, `company_billing_details`, `invoice_templates`, reference lists — never run `supabase/seeds/`) and upload company logos/fonts to `invoice-assets/<company uuid>/` in Supabase Storage.
5. **Smoke-test the live Prod app**:
   - Open your Prod URL (`APP_SITE_URL` or `https://<CLOUDFLARE_PAGES_PROJECT>.pages.dev`), sign in, verify the Dashboard, Cleaning Jobs, and Invoice preview/PDF rendering, and verify the docs site (`DOCS_SITE_URL` or `https://<CLOUDFLARE_DOCS_PAGES_PROJECT>.pages.dev`).
6. **Hotfixes & standalone re-deploys**:
   - **Hotfix:** Branch from `main`, open a PR so `ci` and `deploy-uat` validate the fix first, merge to `main`, then run `promote-prod` with `patch`.
   - **Standalone re-deploy:** GitHub **Actions → `deploy-prod` → Run workflow** (or `deploy-docs-prod`), if you ever need to re-run one without creating a new version tag.

---

## Rollback

- Remove `.github/workflows/deploy-prod.yml`, `.github/workflows/promote-prod.yml`, `.github/scripts/backup-supabase.sh`, and `docs/architecture/0031-Prod-Deployment-And-Backups.md`.
- Revert `.github/workflows/deploy-docs-prod.yml`, `.github/workflows/keepalive.yml`, `.github/workflows/backup.yml`, `docs/deployment.md`, and `AGENTS.md`.
- If a `deploy-prod` run already deployed broken frontend code, redeploy the previous working deployment in Cloudflare Dashboard (_Workers & Pages → `dispatch-tracker-prod` → Deployments_). Database migrations are forward-only; fix forward with a new migration or restore from the pre-deploy encrypted artifact.

## Conventional commits

- **Branch:** `feat/T3C-D132-D133-D134-prod-deploy-and-backups`
- **PR title:** `feat(ci): add prod deploy, keepalive and encrypted backups`
- **Commit 1:**
  - Subject: `feat(ci): add prod deploy, promote, keepalive and backup workflows`
  - Staged files: `.github/scripts/backup-supabase.sh`, `.github/workflows/deploy-prod.yml`, `.github/workflows/deploy-docs-prod.yml`, `.github/workflows/promote-prod.yml`, `.github/workflows/keepalive.yml`, `.github/workflows/backup.yml`
  - Footer: `Refs: T3C-D132, T3C-D133, T3C-D134` + `Co-Authored-By: <model name> <vendor noreply address>`
- **Commit 2:**
  - Subject: `docs(agents): document prod deployment, keepalive and backups`
  - Staged files: `docs/deployment.md`, `docs/architecture/0031-Prod-Deployment-And-Backups.md`, `AGENTS.md`
  - Footer: `Refs: T3C-D132, T3C-D133, T3C-D134` + `Co-Authored-By: <model name> <vendor noreply address>`
