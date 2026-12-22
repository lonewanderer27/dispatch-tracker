# T3C-F51 Email confirmation flow (with The Tidy Team branding)

> **Implementer**: Follow the steps in order. Run every gate and compare with "Expect". Stop and report (do not fix) on any mismatch, or when the code does not match the Facts. Do not `git add -A`, commit or push unless asked. Phase 2 is for a person with Supabase dashboard access: stop after Step 6 and hand over.

Sibling plan: [T3C-F52 Forgot password flow](T3C-F52-Forgot-Password-Flow.md). **F51 goes first**: it adds the shared pieces (the Auth URL fix, the Mailpit e2e helper, the branded email pattern) that F52 builds on.

## Why

1. Today `enable_confirmations = false`, so anyone can type any email at `/register` and get a session at once. We want people to **prove they own the email address** before they can sign in at all.
2. Email confirmation and role assignment are two **separate gates** and stay separate:
   - Gate 1, **identity** (this plan): the person confirms their email, so they can sign in.
   - Gate 2, **authorisation** (unchanged, T3C-B39 / migration 0040): a Super Admin gives the profile a role on the Users page. Until then the signed-in user sees only "Your account has no access yet".
   - Nothing in this plan reads, writes or checks `profiles.role_id`, and no migration is needed. A confirmed user with no role must still see the no-access notice (the e2e test proves it).
3. The confirmation email should look like our product, not Supabase's default: The Tidy Team colours, name and tone, and a line telling the person that an administrator still has to give them access.
4. UAT already exists ([0015](../../docs/architecture/0015-UAT-Deployment.md), [docs/deployment.md](../../docs/deployment.md)). Prod does not. On UAT the email goes out through **Supabase's built-in mailer**: at most four people will ever use the system, so we do not set up an external SMTP provider. Auth settings and email templates are **not** pushed by `db push`, so turning confirmation on and installing the branded template on UAT are manual dashboard steps (Phase 2).

## Facts (verified 2026-12-03)

1. `supabase/config.jsonc:122-128` `local_smtp` is enabled. The Supabase CLI is 3.4.0 and runs the mail catcher as **Mailpit v1.31.3** (container `supabase_inbucket_dispatch-tracker`), web UI **and** HTTP API on `http://127.0.0.1:54324`. CI runs `supabase start -x studio,imgproxy,vector` (`.github/workflows/ci.yml:105`), which still starts Mailpit.
2. `supabase/config.jsonc:189` `"site_url": "http://127.0.0.1:3000"`. The app runs on **5173**. Auth emails build their links from `site_url`. Line 193 is `"additional_redirect_urls": ["https://127.0.0.1:3000"],`.
3. `supabase/config.jsonc:261` `"enable_confirmations": false,` (under `auth.email`; the `sms` one at line 308 is a different setting, leave it). Line 260 is the comment `// If enabled, users need to confirm their email address before signing in.`
4. `supabase/config.jsonc:285-291` is a **commented-out** template block (`// Uncomment to customize email template` through `// },`). `supabase/templates/` does not exist yet. A template entry is `"<type>": { "subject": "...", "content_path": "./supabase/templates/<file>.html" }`, where `<type>` is `confirmation` for the sign-up email.
5. `supabase/config.jsonc:231` `"email_sent": 2` (under `auth.rate_limit`). Its comment says it "requires auth.email.smtp to be enabled", so it should not apply to the local Mailpit setup. If the e2e run in Step 4 fails with an "email rate limit" error, stop and report.
6. `src/app/providers/authProvider.ts` `register` (line 18) already handles "no session" by showing "Check your email to confirm your account" and redirecting to `/login`. **No app code changes in this plan.**
7. `e2e/auth.spec.ts` has 2 tests; the second ("someone who signs up has no role and sees only the notice") relies on `enable_confirmations = false` and fails after Step 4 unless rewritten. The suite has 14 tests (the AGENTS.md target is 12; already over). **This plan adds none**: it rewrites that test. `e2e/mailbox.ts` does not exist yet.
8. Seeded users (`supabase/seeds/01_users.sql`) have `email_confirmed_at = now()`, so confirmation does not affect them or `e2e/global.setup.ts`. pgTAP tests insert into `auth.users` directly, so they are unaffected.
9. Brand tokens (`src/shared/brand/theme.ts`, `brand.css`, [0010](../../docs/architecture/0010-Branding.md)): berry-600 `#b61f47` (accent), berry-800 `#79112d`, cocoa-700 `#3e2318` (text), cocoa-500 `#6b402f`, page ground `#f7f7f7`, gold `#f4c77c` (the sparkle in the favicon). Display font Anton (uppercase) and Figtree; **email clients cannot load web fonts**, so the template uses fallbacks (Impact for the wordmark, system sans for text).
10. Unit tests that read repo files use the `/// <reference types="node" />` header and `resolve(process.cwd(), ...)` (see `src/shared/url/listsSyncWithLocation.test.ts`).
11. `docs/deployment.md`: line 47 is the bullet `- Supabase, Authentication, URL Configuration: set the Site URL and the Redirect URL to the site address. `db push` does not push auth settings.`; `## Backups` is at line 70; the `keepalive` row of the "When something fails" table is line 118. The site is `https://dispatch-tracker-uat.pages.dev`.
12. Last architecture doc is `0015-UAT-Deployment.md`; F51 takes **0016**. The decision index is in `AGENTS.md` (line 87 is the 0015 entry), not in `README.md`. `README.md` is kept short (line 32 is the sentence about a new sign-up).
13. `main` is protected: PRs need `lint-and-unit` and `db-and-e2e`, merge commits only. A merge to `main` deploys to UAT after `ci` passes. `supabase/config.jsonc` and `docs/deployment.md` are currently Prettier-clean.
14. **Unverified general knowledge about the built-in hosted mailer** (the owner verified that it works on UAT; the rest is a known-limits note, not a blocker): low hourly send cap, sends from a Supabase address (may land in spam), and may deliver only to members of the Supabase organisation.

## Decisions already made (do not reopen)

- **No database change.** No migration, no pgTAP test. Role assignment is untouched.
- **No external SMTP provider** for UAT (or prod, when it exists): Supabase's built-in mailer is enough for at most four users. Known limits (Fact 14) go in the docs. Custom SMTP later is a new plan.
  - **Reopened (2026-12-03):** the built-in mailer cannot send the branded template. Supabase's changelog (2026-06-03) says new free-tier projects on the default email provider cannot modify their auth email templates. So UAT has **Confirm email** on, but the subject and body are Supabase's default until the sender TODO below is done. Source: https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier
- **Branding is in the email template**, a hand-written HTML file in `supabase/templates/confirmation.html`: table layout, inline CSS, no images, no web fonts, no scripts. The wordmark is text with a gold `✦` (an image would need a public URL and many clients block SVG). Subject: `Confirm your email for The Tidy Team`. The e2e test and a unit test guard the link variable and the brand colours.
- Locally the template is wired in `supabase/config.jsonc`. On UAT the same subject and HTML are pasted into the dashboard by hand (Phase 2); `docs/deployment.md` says so, so the file and the dashboard are kept in step.
- `site_url` = the app URL of each environment. Locally `http://127.0.0.1:5173`. The confirmation link returns there (`/`), signed in.
- The email journey e2e test is **local-only**: it skips itself when `E2E_BASE_URL` is not local (UAT has no Mailpit, and a sign-up there would send real email).
- `register` is **not** changed. After confirming, the person lands signed in at `/` and sees the no-access notice until a Super Admin gives them a role.
- Unconfirmed sign-ups already get a `profiles` row (the trigger fires on insert into `auth.users`) and appear on the Users page. A Super Admin may give them a role before they confirm. Harmless: they cannot sign in until they confirm. Do not add coupling.
- Commit scope for `supabase/config.jsonc` and `supabase/templates/` is `db`; for README, AGENTS.md and `docs/` it is `agents` (as in recent commits).
- The e2e helper talks to Mailpit's HTTP API with Node's built-in `fetch`; no new dependency.

## Open questions (do not block)

- The built-in mailer limits (Fact 14) are unverified. If a UAT user reports no email: check spam, wait an hour, check they are a member of the Supabase organisation.
- Prod does not exist. When it does, repeat Phase 2 there.
- The Users page shows no email address or "confirmed?" state (known limit in 0002). Out of scope.
- A dark-mode variant or an image logo for the email. Out of scope.

## TODO (later, not part of this plan): sender via Hostinger SMTP

- **When:** after the main landing page is done (hosting and email on Hostinger).
- **What:** point Supabase's custom SMTP at the Hostinger mail server, so the branded template can be used on UAT. Confirm email is already on, so Phase 2 then only installs the template (step 3) and checks the branded email (step 5).
- **How:** Supabase dashboard, Authentication, SMTP Settings. Enter the host, port, username, password and sender address of a mailbox on the Hostinger domain. This is a dashboard setting, not a third-party integration. No code change.
- **To verify before doing it:** Hostinger's SMTP host and ports, whether the mailbox has a sending limit per hour or day, and whether the domain's SPF, DKIM and DMARC records already cover it (the landing page work may set these up). Sender name and address should match the landing page's domain.
- **Then:** paste the branded template again if it has changed, do Phase 2 steps 2 to 5, and update [0016](../../docs/architecture/0016-Email-Confirmation.md) and [deployment](../../docs/deployment.md) "Auth emails" to name the sender.
- **Not decided:** whether prod uses the same Hostinger mailbox.

## Out of scope

- Any migration, RLS, `app_permissions` or `profiles` change.
- Changing how roles are assigned.
- The forgot-password flow and its branded email (that is T3C-F52).
- Magic links, OTP, resend-confirmation button, the Invite and Change-email templates.
- Custom SMTP, a sending domain, or any provider signup.
- Prod setup, `deploy-*.yml` changes, a Playwright smoke test on UAT.

## Steps

### Phase 1: code, config, tests, docs

#### Step 0: branch and baseline

No backup needed: no migration and no data change.

```bash
git fetch origin
git switch -c feat/T3C-F51-Email-Confirmation-Flow origin/main
git status --short
pnpm db:start
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:54324/api/v1/messages
```

**Gate / Expect**: the branch is created from `origin/main`; `git status --short` shows only untracked plan files and possibly `M deno.lock` (do not stage them); the curl prints `200`. If curl does not print `200`, stop and report.

#### Step 1: point Auth at the real app URL

Edit `supabase/config.jsonc`.

Find (line 189):

```
    "site_url": "http://127.0.0.1:3000",
```

Replace with:

```
    "site_url": "http://127.0.0.1:5173",
```

Find (line 193):

```
    "additional_redirect_urls": ["https://127.0.0.1:3000"],
```

Replace with:

```
    "additional_redirect_urls": ["http://127.0.0.1:5173"],
```

Restart so Auth reads the new config:

```bash
pnpm db:stop && pnpm db:start
```

**Gate**: `grep -n -E '"site_url"|"additional_redirect_urls"' supabase/config.jsonc`
**Expect**: line 189 shows `http://127.0.0.1:5173` and line 193 shows `["http://127.0.0.1:5173"]`; `pnpm db:start` finished without error.

Commit 1.

#### Step 2: add the Mailpit helper for e2e

Create `e2e/mailbox.ts` (final code):

```ts
// The local mail catcher. `supabase start` runs Mailpit; its web page and HTTP API share one port.
const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? 'http://127.0.0.1:54324'

interface MessageSummary {
  ID: string
  Subject: string
}

interface Message {
  HTML: string
}

export interface AuthEmail {
  subject: string
  html: string
  // The link in the email that points at the auth server (confirmation or password reset).
  link: string
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

// Waits for an email to `to` whose subject contains `subject` (case-insensitive) and carries an auth
// link, then returns it. Throws when no such email arrives in time. Use a unique address per test so
// old mail never matches.
export async function waitForAuthEmail(
  to: string,
  subject: string,
  timeoutMs = 15_000,
): Promise<AuthEmail> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const search = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)
    if (search.ok) {
      const { messages } = (await search.json()) as { messages: MessageSummary[] }
      const match = messages.find((m) => m.Subject.toLowerCase().includes(subject.toLowerCase()))
      if (match) {
        const res = await fetch(`${MAILPIT_URL}/api/v1/message/${match.ID}`)
        const { HTML: html } = (await res.json()) as Message
        const link = /href="([^"]*\/auth\/v1\/verify[^"]*)"/.exec(html)?.[1]
        if (link) return { subject: match.Subject, html, link: link.replaceAll('&amp;', '&') }
      }
    }
    await sleep(500)
  }
  throw new Error(`No "${subject}" email with an auth link arrived for ${to} within ${String(timeoutMs)} ms`)
}
```

```bash
pnpm exec prettier --write e2e/mailbox.ts
```

**Gate**: `pnpm lint && pnpm typecheck`
**Expect**: both exit 0. If `typecheck` does not cover `e2e/` or lint reports a rule violation in this file, stop and report.

Commit 2.

#### Step 3: the branded confirmation email, and a unit test that guards it

Create `supabase/templates/confirmation.html` (final text):

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Confirm your email</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #f7f7f7">
    <table
      role="presentation"
      width="100%"
      cellpadding="0"
      cellspacing="0"
      border="0"
      bgcolor="#f7f7f7"
      style="background-color: #f7f7f7"
    >
      <tr>
        <td align="center" style="padding: 32px 16px">
          <table
            role="presentation"
            width="560"
            cellpadding="0"
            cellspacing="0"
            border="0"
            bgcolor="#ffffff"
            style="width: 100%; max-width: 560px; background-color: #ffffff; border-radius: 12px"
          >
            <tr>
              <td
                bgcolor="#b61f47"
                style="
                  background-color: #b61f47;
                  border-radius: 12px 12px 0 0;
                  padding: 20px 32px;
                  font-family: Impact, 'Arial Narrow', Arial, sans-serif;
                  font-size: 22px;
                  letter-spacing: 0.04em;
                  text-transform: uppercase;
                  color: #ffffff;
                "
              >
                <span style="color: #f4c77c">&#10022;</span>&nbsp;The Tidy Team
              </td>
            </tr>
            <tr>
              <td
                style="
                  padding: 32px;
                  font-family: Figtree, -apple-system, 'Segoe UI', Arial, sans-serif;
                  font-size: 16px;
                  line-height: 1.5;
                  color: #3e2318;
                "
              >
                <h1
                  style="
                    margin: 0 0 16px;
                    font-family: Impact, 'Arial Narrow', Arial, sans-serif;
                    font-size: 26px;
                    font-weight: normal;
                    letter-spacing: 0.02em;
                    text-transform: uppercase;
                    color: #3e2318;
                  "
                >
                  Confirm your email
                </h1>
                <p style="margin: 0 0 16px">
                  Welcome to Dispatch Tracker. Please confirm that
                  <strong>{{ .Email }}</strong> is your email address to finish creating your
                  account.
                </p>
                <p style="margin: 0 0 24px">
                  <a
                    href="{{ .ConfirmationURL }}"
                    style="
                      display: inline-block;
                      padding: 12px 28px;
                      border-radius: 999px;
                      background-color: #b61f47;
                      color: #ffffff;
                      font-weight: 700;
                      text-decoration: none;
                    "
                    >Confirm email</a
                  >
                </p>
                <p style="margin: 0 0 16px">
                  After you confirm, an administrator still has to give your account access. Until
                  then you will see a notice that your account has no access yet.
                </p>
                <p style="margin: 0 0 8px; font-size: 14px; color: #6b402f">
                  If the button does not work, copy this link into your browser:
                </p>
                <p style="margin: 0 0 24px; font-size: 14px; color: #6b402f; word-break: break-all">
                  {{ .ConfirmationURL }}
                </p>
                <p style="margin: 0; font-size: 14px; color: #6b402f">
                  If you did not sign up, you can ignore this email.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
```

Create `src/shared/brand/emailTemplates.test.ts` (final code):

```ts
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Vitest runs from the repo root (pnpm test:all), so the path is taken from the working directory.
const TEMPLATES = resolve(process.cwd(), 'supabase/templates')

function template(name: string) {
  return readFileSync(resolve(TEMPLATES, name), 'utf8')
}

// The auth emails are hand-written HTML (email clients cannot use our CSS or fonts). The Supabase
// variables inside them are what make them work, so a careless edit must fail here.
describe('confirmation email', () => {
  const html = template('confirmation.html')

  it('has the confirmation link on the button', () => {
    expect(html).toContain('href="{{ .ConfirmationURL }}"')
  })

  it('uses the brand colours: berry, cocoa and the near-white ground', () => {
    expect(html).toContain('#b61f47')
    expect(html).toContain('#3e2318')
    expect(html).toContain('#f7f7f7')
  })

  it('carries the brand name and says an administrator gives access', () => {
    expect(html).toContain('The Tidy Team')
    expect(html).toContain('an administrator still has to give your account access')
  })

  it('loads nothing from the network', () => {
    expect(html).not.toMatch(/<img|<script|<link|@import|url\(/i)
  })
})
```

Edit `supabase/config.jsonc`. Find (lines 285-291, exact):

```
      // Uncomment to customize email template
      // "template": {
      //   "invite": {
      //     "subject": "You have been invited",
      //     "content_path": "./supabase/templates/invite.html"
      //   }
      // },
```

Replace with:

```
      // Branded email templates (The Tidy Team). Local only: a hosted project keeps its templates in
      // the dashboard (Authentication, Email Templates), so paste the file there when it changes.
      "template": {
        "confirmation": {
          "subject": "Confirm your email for The Tidy Team",
          "content_path": "./supabase/templates/confirmation.html"
        }
      },
```

```bash
pnpm exec prettier --write supabase/templates/confirmation.html src/shared/brand/emailTemplates.test.ts supabase/config.jsonc
git diff --stat supabase/config.jsonc
```

**Expect** (diff): `supabase/config.jsonc` shows only the Step 1 lines (if Step 1 is already committed, only this template block). If Prettier changed other lines of `supabase/config.jsonc`, stop and report.

**Gate**: `pnpm exec vitest run src/shared/brand/emailTemplates.test.ts && pnpm lint && pnpm typecheck`
**Expect**: 4 tests pass (Prettier must not have broken the `href="{{ .ConfirmationURL }}"` line; if it did, stop and report); lint and typecheck exit 0.

Commit 3 (template and its config: `supabase/templates/confirmation.html`, `supabase/config.jsonc`), Commit 4 (its test).

#### Step 4: turn confirmations on and rewrite the sign-up e2e test (one commit, so no commit is red)

Edit `supabase/config.jsonc`.

Find (lines 260-261):

```
      // If enabled, users need to confirm their email address before signing in.
      "enable_confirmations": false,
```

Replace with:

```
      // If enabled, users need to confirm their email address before signing in. On: a sign-up proves
      // it owns the address first. Locally the email lands in Mailpit, http://127.0.0.1:54324.
      "enable_confirmations": true,
```

Do not touch the `sms` `enable_confirmations`; `grep -n enable_confirmations supabase/config.jsonc` must show one `true` (auth.email) and one `false` (sms).

Replace the **whole content** of `e2e/auth.spec.ts` with (final code):

```ts
import { expect, test } from '@playwright/test'
import { waitForAuthEmail } from './mailbox'

// Signed out. Signing in is covered by global.setup.ts, which signs in every seeded role.
test.use({ storageState: { cookies: [], origins: [] } })

test('a visitor is sent to /login', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible()
})

// Local only: needs the mail catcher (Mailpit) that `supabase start` runs, and
// supabase/config.jsonc with enable_confirmations = true. It skips itself against a hosted
// environment (UAT): that has no Mailpit, and signing up there would send real email.
// The user it creates stays until `pnpm db:reset`. One journey, because it is one user's way in:
// sign up -> cannot sign in -> confirm by email -> signed in but no role.
// Confirming the email never gives a role.
const isLocalStack = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(
  process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173',
)

test('sign up, confirm by email, and still have no role', async ({ page }) => {
  test.skip(!isLocalStack, 'needs the local Mailpit, so it only runs against the local stack')
  const email = `signup-${String(Date.now())}@example.com`
  const password = 'a-long-password-123'

  await test.step('sign up asks for the email to be confirmed', async () => {
    await page.goto('/register')
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: /sign up|register/i }).click()
    await expect(page.getByText('Check your email to confirm your account')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })

  await test.step('signing in before confirming is refused', async () => {
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: /sign in/i }).click()
    await expect(page.getByText(/email not confirmed/i)).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })

  await test.step('the email is branded, and its link signs in a user who has no role', async () => {
    const mail = await waitForAuthEmail(email, 'confirm')
    expect(mail.subject).toBe('Confirm your email for The Tidy Team')
    expect(mail.html).toContain('The Tidy Team')
    expect(mail.html).toContain('#b61f47')

    await page.goto(mail.link)
    await expect(page.getByText('Your account has no access yet')).toBeVisible()
    // No page content: neither the dashboard nor any list.
    await expect(page.getByTestId('btn-invoke-edge')).toHaveCount(0)
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })
})
```

```bash
pnpm exec prettier --write e2e/auth.spec.ts supabase/config.jsonc
pnpm db:stop && pnpm db:start
```

**Gate**: `pnpm exec playwright test e2e/auth.spec.ts`
**Expect**: the 3 setup sign-ins and the 2 tests in `auth.spec.ts` pass (5 passed, 0 skipped). If a step fails, stop and report the failing step name and the Playwright error text. Do not edit assertions to make them pass. Likely suspects to *report*: the subject differs from "Confirm your email for The Tidy Team" (the template config did not load: check `supabase/config.jsonc` and the restart), a label or button text differs from the Refine register or login page, or an "email rate limit" error (Fact 5).

Then look at the email once: `pnpm dev`, sign up as `look-2@example.com` at `http://127.0.0.1:5173/register`, and open `http://127.0.0.1:54324`.

**Expect**: the message "Confirm your email for The Tidy Team" shows a berry header band with a gold sparkle and the name in capitals, a cocoa heading, a berry pill button "Confirm email", the note about the administrator, and a plain-text fallback link. Report anything that looks broken. Do not click the link (the account is a throwaway; it stays until `pnpm db:reset`).

Commit 5. (The config flip and the test rewrite are one commit: separated, the old test would fail on the flipped config, and a red commit is not allowed.)

#### Step 5: document

Create `docs/architecture/0016-Email-Confirmation.md` (final text):

```markdown
# 0016 Email confirmation

- Ticket: T3C-F51
- Plan: `.claude/plans/T3C-F51-Email-Confirmation-Flow.md`
- Date: 2026-12-03
- Status: implemented (local). UAT is switched on by hand, see [deployment](../deployment.md). Prod is not built.
- Builds on: [0001 Role-based access](0001-Role-Based-Access.md), [0002 User management](0002-User-Management.md), [0010 Branding](0010-Branding.md), [0015 UAT deployment](0015-UAT-Deployment.md)

## Summary

A new sign-up must confirm its email address before it can sign in. The email carries The Tidy Team
branding. Confirming is separate from role assignment.

## Two gates, kept separate

1. **Identity: email confirmation.** `auth.email.enable_confirmations = true` in
   `supabase/config.jsonc` locally. On UAT it is the **Confirm email** switch in the Supabase dashboard,
   because `db push` does not push auth settings. Until the person clicks the link in the email, signing
   in fails with "Email not confirmed".
2. **Authorisation: a role.** Unchanged. A Super Admin gives the profile a role on the Users page
   (`admin_update_profile`). A signed-in user with no role sees only "Your account has no access yet".

Neither gate reads or writes the other. Confirming an email never gives a role, and giving a role does not
confirm an email. The `profiles` row is created when the person signs up (before they confirm), so a Super
Admin can see it and assign a role early; the person still cannot sign in until they confirm.

## How it works

- `authProvider.register` calls `supabase.auth.signUp`. With confirmations on there is no session, so the
  app shows "Check your email to confirm your account" and returns to `/login`.
- The link in the email goes to the auth server, which verifies it and sends the person to the Site URL,
  signed in. Auth only redirects to URLs in its allow list (the Site URL and the Redirect URLs).

## The branded email

- `supabase/templates/confirmation.html` is the email body, with the subject set in
  `supabase/config.jsonc` (`auth.email.template.confirmation`). It uses the brand colours from
  [0010](0010-Branding.md): berry header band, cocoa text, near-white ground, a gold sparkle character.
- It is plain HTML with inline CSS and tables, because email clients cannot load our fonts or style
  sheets: the wordmark falls back to Impact and the text to the system sans font. It has no images, so
  nothing is blocked or needs a public URL.
- `{{ .ConfirmationURL }}` and `{{ .Email }}` are Supabase variables; do not remove them.
  `src/shared/brand/emailTemplates.test.ts` fails if the link, the brand colours or the "an administrator
  gives access" line go missing, or if the file starts loading something from the network.
- Locally the file is used as soon as the stack restarts. On a hosted project the template is **not**
  pushed: paste the subject and HTML into the dashboard (Authentication, Email Templates, Confirm sign
  up) whenever the file changes. See [deployment](../deployment.md).

## Who sends the email

- **Local:** `supabase start` runs a mail catcher (Mailpit). Open `http://127.0.0.1:54324` to read every
  email the local auth server sends. Nothing leaves the machine. `e2e/mailbox.ts` reads it through
  Mailpit's HTTP API and `e2e/auth.spec.ts` follows the link.
- **UAT (and prod when it exists):** Supabase's **built-in mailer**. No external SMTP provider, on purpose:
  at most four people will use the system, and the built-in mailer was checked to work on UAT.
- If the number of users grows, or emails stop arriving, set up custom SMTP in the dashboard
  (Authentication, SMTP Settings) and update this file.

## Known limits

- The built-in mailer is meant for light use: a low hourly cap, a Supabase sender address (the email may
  land in spam), and it may deliver only to members of the Supabase organisation.
- The Users page shows no email address and no "confirmed" state.
- The email journey e2e test runs against the local stack only. UAT has no Mailpit, and signing up there
  would send real email.
- Email clients differ: the template is checked in Mailpit only, not in Gmail, Outlook or on a phone.
```

Edit `docs/deployment.md` (three edits).

Edit 6a. Find (line 47):

```
- Supabase, Authentication, URL Configuration: set the Site URL and the Redirect URL to the site address. `db push` does not push auth settings.
```

Replace with:

```
- Supabase, Authentication, URL Configuration: set the Site URL and the Redirect URL to the site address (the confirmation link returns there). `db push` does not push auth settings.
- Supabase, Authentication, Sign In / Providers, Email: turn **Confirm email** on, after you have installed the template (next bullet) and understood "Auth emails". Leave SMTP on Supabase's built-in mailer.
- Supabase, Authentication, Email Templates, Confirm sign up: paste the subject and the HTML from `supabase/templates/confirmation.html`. Email templates are not pushed either; paste again whenever the file changes.
```

Edit 6b. Find:

```
## Backups

- Run it from Actions, `backup`
```

Replace with:

```
## Auth emails (sign-up confirmation)

Sign-up sends an email. Locally it lands in Mailpit (http://127.0.0.1:54324). On UAT it goes out through **Supabase's built-in mailer**: there is no external SMTP provider, on purpose, because at most four people use the system. The reasons are in [0016](architecture/0016-Email-Confirmation.md).

- A new sign-up must click the link in the confirmation email before it can sign in. Confirming does not give a role: a Super Admin does that on the Users page.
- The look of the email is the file `supabase/templates/confirmation.html`. Locally it is used automatically. On UAT, paste the subject and HTML into Authentication, Email Templates, Confirm sign up, whenever the file changes.
- The built-in mailer is meant for light use. It has a low hourly cap, sends from a Supabase address (check spam) and may deliver only to members of the Supabase organisation. If someone says no email came: check spam, wait an hour, check they are a member of the organisation. If it keeps failing, set up custom SMTP in the dashboard (Authentication, SMTP Settings) and note it here.
- Test with a real mailbox you own. The email journey e2e test (`e2e/auth.spec.ts`) only runs against the local stack.

## Backups

- Run it from Actions, `backup`
```

Edit 6c. Find the `keepalive` row of the "When something fails" table (line 118; its text starts `| `keepalive` fails with 5xx`). View the file first and copy that row exactly, then replace it with itself followed by these two rows (same cell padding; Prettier realigns the table):

```
| Sign-in says "Email not confirmed"                           | the person has not clicked the confirmation link. Check spam, or see "Auth emails".          |
| No confirmation email arrives                                | see "Auth emails": spam, hourly cap, organisation membership of the recipient                |
```

Edit `README.md`. Find (line 32):

```
A new sign-up has no role and sees nothing until a Super Admin gives one on the Users page.
```

Replace with:

```
A new sign-up must confirm its email address before it can sign in, and then has no role and sees nothing until a Super Admin gives one on the Users page. Locally the emails are not sent anywhere: read them in Mailpit at http://127.0.0.1:54324.
```

Edit `AGENTS.md` (two edits).

Edit 6d. Find (line 87):

```
- Deployment: [0015 UAT deployment](docs/architecture/0015-UAT-Deployment.md). A merge to `main` deploys to UAT after `ci` passes.
```

Replace with:

```
- Deployment: [0015 UAT deployment](docs/architecture/0015-UAT-Deployment.md). A merge to `main` deploys to UAT after `ci` passes.
- Sign-up confirmation: [0016 Email confirmation](docs/architecture/0016-Email-Confirmation.md).
```

Edit 6e. Find (line 98, a substring):

```
A new sign-up has **no role** and sees nothing until a Super Admin gives one (see [0001](docs/architecture/0001-Role-Based-Access.md)).
```

Replace with:

```
A new sign-up must first confirm its email address ([0016](docs/architecture/0016-Email-Confirmation.md)), and then has **no role** and sees nothing until a Super Admin gives one (see [0001](docs/architecture/0001-Role-Based-Access.md)).
```

If any "Find" text is not found exactly once, stop and report what you found instead.

```bash
pnpm exec prettier --write README.md docs/deployment.md docs/architecture/0016-Email-Confirmation.md AGENTS.md
```

Prettier may re-align the `docs/deployment.md` table columns: expected. Do not run `prettier --write` on any other file.

**Gate**: `pnpm format:check`
**Expect**: passes, or fails only for files this plan did not touch (list them in your report; do not reformat them).

Commit 6.

#### Step 6: full gate

```bash
pnpm db:reset
pnpm test:all
```

**Expect**: lint, typecheck, vitest, pgTAP, Deno and Playwright all pass. If a failure is in a file this plan did not touch, stop and report; do not fix it.

**Hand over to the owner now.** Push and the PR happen only when asked. Phase 2 starts after the PR is merged and `deploy-uat` is green.

### Phase 2: switch it on for UAT (by hand, in the dashboard, after merge and deploy)

**Partly blocked.** Confirm email is already on for UAT, so step 4 is done. The emails are Supabase's default until the sender TODO above is done. Steps 3 (template) and 5 (check the branded email) wait for it: the built-in mailer ignores the template.

For the person with Supabase dashboard access to the UAT project. Not for the implementing agent. About ten minutes. No commits. Nobody else is signing up while you do this, so the window in which a sign-up could be stuck is minutes.

1. Check the merged PR's `ci` and `deploy-uat` runs are green.
2. Supabase UAT project, Authentication, URL Configuration. **Expect** Site URL `https://dispatch-tracker-uat.pages.dev` and the same address in the Redirect URLs. Fix and save if not.
3. Authentication, Email Templates, **Confirm sign up**: set the subject to `Confirm your email for The Tidy Team` and paste the whole content of `supabase/templates/confirmation.html` as the message body. Save. (Dashboard wording may differ slightly.)
4. Authentication, Sign In / Providers, Email: turn **Confirm email** on. Save.
5. Check the journey with a mailbox you own (a plus-address of a team mailbox is fine): `/register` on UAT, **Expect** "Check your email to confirm your account". Try to sign in before confirming, **Expect** "Email not confirmed". **Expect** the email within a few minutes (check spam), branded as in Step 4 (berry band, pill button). Click the button, **Expect** "Your account has no access yet". Leave that account as it is (no role, harmless), or give it a role on the Users page if it is a real new user.
6. **If no email arrives:** turn **Confirm email** off again at once (people who already have accounts are unaffected) and see `docs/deployment.md` "Auth emails". Do not leave confirmation on without a working mailer.
7. Note anything surprising (an email in spam, a delay) in `docs/deployment.md` "Auth emails".

When prod exists, repeat steps 2 to 5 there.

## Rollback

- Unpushed: `git reset --hard <commit before Commit 1>` on the feature branch.
- Pushed or merged: `git revert` the six commits in reverse order, then `pnpm db:stop && pnpm db:start` so the local auth server rereads `supabase/config.jsonc`.
- No data or schema changed, so nothing to restore. Users created while confirmations were on stay; they are ordinary confirmed or unconfirmed `auth.users` rows.
- UAT (after Phase 2): turning **Confirm email** off in the dashboard reopens sign-up without email proof; do that only deliberately, for example if emails stop arriving and nobody can sign in. People who signed up but never confirmed remain unconfirmed; confirm them from Supabase, Authentication, Users if needed. The dashboard template can stay or be reset to Supabase's default.

## Conventional commits

Branch: `feat/T3C-F51-Email-Confirmation-Flow`
PR title: `feat(db): require email confirmation with a branded email`

Stage explicit paths. Every body is optional; every footer is `Refs: T3C-F51` then the `Co-Authored-By` line.

1. `chore(db): point auth redirects at the web app url`. Stage: `supabase/config.jsonc` (the `site_url` and `additional_redirect_urls` lines only; later steps change the file again).
2. `test(e2e): add a Mailpit helper for auth emails`. Stage: `e2e/mailbox.ts`.
3. `feat(db): add the branded confirmation email`. Stage: `supabase/templates/confirmation.html`, `supabase/config.jsonc` (the template block only).
4. `test(web): guard the confirmation email template`. Stage: `src/shared/brand/emailTemplates.test.ts`.
5. `feat(db): require email confirmation on sign-up`. Body: "The e2e sign-up test is rewritten in the same commit because it assumed confirmations were off." Stage: `supabase/config.jsonc`, `e2e/auth.spec.ts`.
6. `docs(agents): document email confirmation`. Body: "Records that UAT uses Supabase's built-in mailer and how to switch confirmation and the template on there." Stage: `README.md`, `AGENTS.md`, `docs/deployment.md`, `docs/architecture/0016-Email-Confirmation.md`.

Phase 2 has no commits.
