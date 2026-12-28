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

## What runs, and when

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

Also, once per project:

- Supabase, Authentication, URL Configuration: set the Site URL to the site address, and add two Redirect URLs: the site address and `<site address>/update-password`. The confirmation link returns to the site address; the password reset link returns to `/update-password`, and if that is not in the list it lands on the home page and the person cannot set a password. `db push` does not push auth settings.
- Supabase, Authentication, Sign In / Providers, Email: **Confirm email** is on for UAT. The emails use Supabase's default subject and body until custom SMTP and the template are in place (next bullet). The built-in mailer cannot send the branded template (see [0016](architecture/0016-Email-Confirmation.md), "Who sends the email").
- Supabase, Authentication, Email Templates, Confirm sign up: paste the subject and the HTML from `supabase/templates/confirmation.html`. Only takes effect with a custom SMTP sender, not the built-in one (see "Auth emails"). Email templates are not pushed either; paste again whenever the file changes.
- Supabase, Authentication, Email Templates, Reset password: paste the subject and the HTML from `supabase/templates/recovery.html`. Same limit as Confirm sign up: it only takes effect with a custom SMTP sender, not the built-in one.
- Cloudflare: create a **Pages** project with Direct Upload (the address ends in `.pages.dev`). A `.workers.dev` project is a Worker and does not work with this workflow.
- Sign up on the site, then give your account Super Admin in the Supabase SQL editor (a new sign-up has no role):

```sql
update public.profiles
set role_id = '30000000-0000-0000-0000-000000000003'  -- Super Admin
where id = (select id from auth.users where email = 'YOUR_EMAIL_HERE');
```

Never run the seeds (`supabase/seeds/`) on a hosted project. They create accounts with passwords that are printed in the README of a public repository.

### What CI does not provision

The database tests run against a temporary local Supabase stack, where migrations and all configured
seeds are applied. A green CI run does **not** mean UAT or production has seed data. `deploy-uat`
applies migrations, deploys Edge Functions and the web app; it deliberately does not run seeds or
reset the hosted database.

| Data or setting                                                                           | Provisioned on hosted deploy?    | How to provide it safely                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tables, columns, RLS, policies, RPCs and other schema changes                             | Yes, by migrations               | Add a migration; never change hosted schema manually.                                                                                                                                                   |
| Required system/reference rows used by application code (for example invoice statuses)    | Only if a migration inserts them | Put stable, environment-independent rows in an idempotent migration. A row present only in `supabase/seeds/` exists locally, not on hosted databases.                                                   |
| Environment-specific business data (companies, billing details, clients, templates, etc.) | No                               | Provision intentionally for that environment using a reviewed, non-destructive procedure. Do not copy the full local seed set.                                                                          |
| Demo accounts and sample operational data (jobs, invoices, payments, and related rows)    | No                               | Keep these in local seeds and out of hosted environments.                                                                                                                                               |
| Supabase Storage objects (for example invoice logos and fonts)                            | No                               | Upload the required files to the correct bucket and company folder separately. `objects_path` in `supabase/config.jsonc` is for the local stack; Storage files are not included in the database backup. |
| Supabase Auth project settings and dashboard email templates                              | No                               | Configure them in the Supabase dashboard as described above under “Setting up an environment” and “Auth emails.”                                                                                        |

When adding a feature that relies on seed data, classify each row before shipping: required shared
reference data belongs in a migration; tenant-specific data needs a documented provisioning step;
fixtures belong only in local seeds. Test required rows on a clean database created from migrations
without seeds, so local seed data cannot hide a missing hosted prerequisite. For Storage, record the
bucket, object paths and required files in the feature’s deployment instructions.

### The backup key

```bash
age-keygen -o uat-backup.key   # age 1.4 makes a post-quantum key (age1pq1...) by default
```

- Put the **whole file** in the password manager, then delete the file. Losing the private key makes every backup unreadable.
- Only the `age1pq1...` public key goes into GitHub.
- The workflow builds `age` v1.4.0 itself. Ubuntu's own `age` cannot read this key type.
- Use a separate key pair for each environment.

## Auth emails (sign-up confirmation and password reset)

Sign-up and forgot-password each send an email. Locally it lands in Mailpit (http://127.0.0.1:54324). On UAT it goes out through **Supabase's built-in mailer**, which cannot carry the branded template. Sender decision pending: custom SMTP or the unbranded template. Planned (TODO): custom SMTP through the Hostinger mail server, once the main landing page (hosting and email on Hostinger) is done. Until then, **Confirm email** stays on and the emails are unbranded (Supabase's default). The reasons are in [0016](architecture/0016-Email-Confirmation.md) and [0017](architecture/0017-Password-Reset.md).

- A new sign-up must click the link in the confirmation email before it can sign in. Confirming does not give a role: a Super Admin does that on the Users page.
- The look of the emails is the files in `supabase/templates/` (`confirmation.html`, `recovery.html`). Locally they are used automatically. On UAT they are **not** used while the built-in sender is in place: Supabase ignores custom templates for free-tier projects created on or after 3 June 2026, so a template pasted into the dashboard does nothing until custom SMTP is set up. Once custom SMTP is set up, paste the subject and HTML into Authentication, Email Templates (Confirm sign up, Reset password), and paste again whenever a file changes.
- The built-in mailer is meant for light use. It has a low hourly cap, sends from a Supabase address (check spam) and may deliver only to members of the Supabase organisation. If someone says no email came: check spam, wait an hour, check they are a member of the organisation. If it keeps failing, set up custom SMTP in the dashboard (Authentication, SMTP Settings) and note it here.
- Test with a real mailbox you own. The email journey e2e test (`e2e/auth.spec.ts`) only runs against the local stack.
- To check password reset: on `/forgot-password` enter your own email. The link must open the "Set New Password" form. If it opens the home page, `<site address>/update-password` is missing from the Redirect URLs.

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

`schema.sql` is for reference only. The sign-up trigger lives on `auth.users` (outside the schema dump), and the migrations create it. A backup made before 2026-12-03 also holds every empty `auth` table, which fails to load into a different Supabase version: delete those `COPY` blocks first.

## Emergencies

- **Deploy is broken and `main` must change fast:** still use a pull request. If that is impossible, Settings, Rules, `main-protection`, set Enforcement to Disabled, push the fix, then set it back to Active.
- **Run a deploy by hand:** Actions, `deploy-uat`, Run workflow. It deploys the current `main` and skips the `ci` gate.
- **Roll back the website:** Cloudflare, Workers & Pages, the project, Deployments, redeploy an earlier deployment.
- **Roll back the database:** there is no down migration. Fix forward with a new migration. In a disaster, restore a backup as above.
- **Never** edit the UAT database from the dashboard except for the Super Admin step. Schema changes are new migration files only.

## When something fails

| Symptom                                                      | Cause and fix                                                                                |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `db push` says it targets the local stack and cannot connect | the Supabase CLI defaults to local. The workflow passes `--remote`.                          |
| `functions deploy` says confirmation required                | needs `--yes` when not run in a terminal                                                     |
| Encrypt step: `pq plugin ... age-plugin-pq`                  | the runner's `age` is too old for the key. The workflow installs v1.4.0.                     |
| A required check stays "Expected" on a pull request          | `ci` did not start. It must run on every pull request (no `paths-ignore` on `pull_request`). |
| Pull request cannot merge, mentions signatures               | the ruleset has "Require signed commits" on. It should be off.                               |
| Secret is empty in a job                                     | it was added at repository level, or to the wrong environment                                |
| Site shows a blank page after deploy                         | the build used the wrong `SUPABASE_PROJECT_REF` or `SUPABASE_ANON_KEY`                       |
| `keepalive` fails with 5xx                                   | the project is paused. Restore it in the Supabase dashboard.                                 |
| Sign-in says "Email not confirmed"                           | the person has not clicked the confirmation link. Check spam, or see "Auth emails".          |
| No confirmation email arrives                                | see "Auth emails": spam, hourly cap, organisation membership of the recipient                |
| Reset link opens the home page, not the new-password form    | `<site address>/update-password` is missing from the Redirect URLs in the Supabase dashboard |
| No password reset email arrives                              | see "Auth emails": spam, hourly cap, organisation membership of the recipient                |
| Restore: `column ... does not exist` in an `auth` table      | the dump is from an older backup. See "Restoring a backup".                                  |

## Not built yet

Prod deploy (from a `v*` tag, with required reviewers), a private store for prod backups, an automated restore check, a restore onto a new hosted project, notifications. The list is in `.agents/plans/T3C-NNN-CICD-Environments-Draft.md`.
