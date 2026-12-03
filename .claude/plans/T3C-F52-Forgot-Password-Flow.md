# T3C-F52 Forgot-password flow

> **Implementer**: Follow the steps in order. Run every gate and compare with "Expect". Stop and report (do not fix) on any mismatch, or when the code does not match the Facts. Do not `git add -A`, commit or push unless asked. Phase 2 is for a person with Supabase dashboard access: stop after Step 8 and hand over.

Sibling plan: [T3C-F51 Email confirmation flow](T3C-F51-Email-Confirmation-Flow.md). **F51 must be merged to `main` first.** F52 reuses what F51 adds: the Auth URL fix, the Mailpit helper `e2e/mailbox.ts`, the branded-template pattern and the docs it wrote. Step 0 checks that.

## Why

1. Today a user who forgets their password has no way back in: `/login` links to `/forgot-password`, but the route does not exist and `authProvider` has no `forgotPassword` or `updatePassword`.
2. With email confirmation on (F51) a person has a confirmed address on file, so a reset email is the safe way back in.
3. The reset email should look like the confirmation email: The Tidy Team branding (F51's pattern).
4. Like F51, on UAT the email goes through **Supabase's built-in mailer** (at most four users, no external SMTP). The Redirect URL list and the email template are dashboard settings, not pushed by `db push`, so installing them on UAT is manual (Phase 2).
5. Resetting a password is **not** role assignment: the reset link signs the person in, and a person without a role still sees only "Your account has no access yet". Nothing in this plan reads, writes or checks `profiles.role_id`, and no migration is needed.

## Facts (verified 2026-12-03, before F51 is merged: Step 0 checks the F51 facts)

What F51 will have changed (verify in Step 0; if any is missing, stop and report):

1. `supabase/config.jsonc` has `"site_url": "http://127.0.0.1:5173"`, `"additional_redirect_urls": ["http://127.0.0.1:5173"],`, `"enable_confirmations": true` under `auth.email`, and a `template` block under `auth.email` with a `confirmation` entry:
   ```
         "template": {
           "confirmation": {
             "subject": "Confirm your email for The Tidy Team",
             "content_path": "./supabase/templates/confirmation.html"
           }
         },
   ```
2. `supabase/templates/confirmation.html`, `src/shared/brand/emailTemplates.test.ts` (a `describe('confirmation email', ...)` block, with a `template(name)` helper) and `e2e/mailbox.ts` (exports `waitForAuthEmail(to, subject, timeoutMs?)` returning `{ subject, html, link }`) exist.
3. `e2e/auth.spec.ts` has 2 tests; the second is `sign up, confirm by email, and still have no role`, with an `isLocalStack` skip guard.
4. `docs/architecture/0016-Email-Confirmation.md` exists; `AGENTS.md` has the line `- Sign-up confirmation: [0016 Email confirmation](docs/architecture/0016-Email-Confirmation.md).`; `docs/deployment.md` has a section `## Auth emails (sign-up confirmation)`.

Facts that do not depend on F51:

5. `src/app/providers/authProvider.ts`: `login` line 10, `register` line 18, `logout` line 37. The file ends with `} satisfies AuthProvider`. F51 does not touch it.
6. `src/app/App.tsx`: the signed-out routes are inside `<Authenticated key="authenticated-outer" ...>` (line 64), which **redirects any signed-in user to `/`**. `/register` is the last route in that group (line 74), followed by `</Route>` then `</Routes>` (line 78). F51 does not touch it.
7. A password-recovery link signs the user in (it carries a session) and lands on `/update-password`. So `/update-password` **must not** sit inside the `authenticated-outer` group, or the signed-in user is bounced to `/` before they can set a password.
8. Refine's `AuthPage` supports `type="forgotPassword"` (field `email`) and `type="updatePassword"` (fields `password`, `confirmPassword`). It calls `authProvider.forgotPassword({ email })` and `authProvider.updatePassword({ password, confirmPassword })`. Its login page already links to `/forgot-password`. Button texts: "Send reset instructions", "Update". Labels on the update page: "New Password", "Confirm New Password".
9. `src/app/providers/authProvider.test.ts`: the mock object `const auth = {` ends with `  getUser: vi.fn(),` (line 8). The `it('onError logs out ...` test starts at line 134.
10. `supabase/config.jsonc:231` `"email_sent": 2` (under `auth.rate_limit`). Its comment says it "requires auth.email.smtp to be enabled", so it should not apply to the local Mailpit setup. The e2e journey sends 2 emails (confirm, reset). If the run in Step 6 fails with an "email rate limit" error, stop and report.
11. The suite has 14 e2e tests (AGENTS.md target is 12; already over). **This plan adds none**: it extends the one journey test F51 rewrote.
12. Brand tokens and the email constraints are in F51 (Facts 9 and Decisions): berry `#b61f47`, cocoa `#3e2318`, ground `#f7f7f7`, gold `#f4c77c`; inline CSS, no images, no web fonts.
13. The next free architecture number after F51's 0016 is **0017**. `main` is protected (PRs need `lint-and-unit` and `db-and-e2e`; merge commits only; a merge deploys to UAT after `ci`).
14. The site is `https://dispatch-tracker-uat.pages.dev`. `public/` has no `_redirects` file (Cloudflare Pages then serves `index.html` for unknown paths, which a deep link to `/update-password` needs).

## Decisions already made (do not reopen)

- **No database change.** No migration, no pgTAP test. Role assignment is untouched.
- **No external SMTP provider** (same decision as F51). Known mailer limits are in F51's docs.
- Use Refine's `AuthPage` for both new pages; no custom page components.
- The reset email asks Auth to redirect to `${window.location.origin}/update-password`, so no code differs between local and UAT. Each environment's Redirect URL list must contain `<its address>/update-password`.
- Forgot-password never reveals whether an account exists: the success message is the same for every address (Supabase already returns success for unknown emails).
- The branded reset email follows F51's pattern: `supabase/templates/recovery.html`, subject `Reset your password for The Tidy Team`, wired in `supabase/config.jsonc` under `auth.email.template.recovery`. (F51's title promises branding for the confirmation email only; this plan applies the same look to the reset email so the two do not look like different products. If you would rather ship the default Supabase reset email, drop Step 5 and its commits: nothing else depends on it, but the e2e assertion on the subject and the docs lines about the template must go too.)
- Three-click rule for the person: forgot-password page, email, set-password page. No resend button, no "change password while signed in".
- The email journey e2e test stays **local-only** (skips itself when `E2E_BASE_URL` is not local).
- Commit scope for `supabase/config.jsonc` and `supabase/templates/` is `db`; for AGENTS.md and `docs/` it is `agents`.

## Open questions (do not block)

- The reset-email wording is mine; the owner may want to change it.
- Prod does not exist. When it does, repeat Phase 2 there.
- The reset link's lifetime is the Supabase default (one hour). Not changed.

## Out of scope

- Any migration, RLS, `app_permissions` or `profiles` change.
- Changing how roles are assigned.
- The confirmation email and sign-up confirmation (that is T3C-F51).
- Custom SMTP, a sending domain, any provider signup.
- Magic links, OTP, change-email flows, the Invite and Magic-link templates.
- Prod setup, `deploy-*.yml` changes, a Playwright smoke test on UAT.

## Steps

### Phase 1: code, config, tests, docs

#### Step 0: branch and verify F51 is in

```bash
git fetch origin
git switch -c feat/T3C-F52-Forgot-Password-Flow origin/main
git status --short
grep -n -E '"site_url"|"additional_redirect_urls"|enable_confirmations|confirmation.html' supabase/config.jsonc
ls supabase/templates/confirmation.html e2e/mailbox.ts src/shared/brand/emailTemplates.test.ts docs/architecture/0016-Email-Confirmation.md
grep -n "Sign-up confirmation:" AGENTS.md
grep -n "^## Auth emails" docs/deployment.md
pnpm db:start
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:54324/api/v1/messages
```

**Gate / Expect**: the branch is created from `origin/main`; `git status --short` shows only untracked plan files and possibly `M deno.lock` (do not stage them); the grep shows `site_url` `5173`, the redirect list `["http://127.0.0.1:5173"]`, `enable_confirmations` `true` (auth.email) and `false` (sms), and the `confirmation.html` path; every `ls` file exists; `AGENTS.md` and `docs/deployment.md` show the F51 lines; curl prints `200`. If anything is missing, **stop and report: F51 is not merged**.

#### Step 1: let Auth redirect to the update-password page

Edit `supabase/config.jsonc`.

Find:

```
    "additional_redirect_urls": ["http://127.0.0.1:5173"],
```

Replace with:

```
    "additional_redirect_urls": ["http://127.0.0.1:5173", "http://127.0.0.1:5173/update-password"],
```

```bash
pnpm exec prettier --write supabase/config.jsonc
git diff --stat
```

**Gate**: `grep -n '"additional_redirect_urls"' supabase/config.jsonc`
**Expect**: the line lists both URLs (Prettier may split it over several lines; both must be there) and `git diff --stat` shows only `supabase/config.jsonc`.

(The local stack is restarted once, in Step 5, after the template is wired too.)

Commit 1.

#### Step 2: add `forgotPassword` and `updatePassword` to the auth provider

Edit `src/app/providers/authProvider.ts`.

Find (line 37, the first line of `logout`):

```
  logout: async () => {
```

Replace with (the two new methods, then the same line):

```
  forgotPassword: async ({ email }: { email: string }) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/update-password`,
    })
    if (error) {
      return { success: false, error: { name: 'Reset failed', message: error.message } }
    }
    // The same message for every address: it must not reveal whether an account exists.
    return {
      success: true,
      successNotification: {
        message: 'Check your email',
        description: 'If an account exists for that address, we sent a link to reset the password.',
      },
      redirectTo: '/login',
    }
  },

  updatePassword: async ({ password }: { password: string }) => {
    // The recovery link signed the user in, so this updates the signed-in user.
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      return { success: false, error: { name: 'Update failed', message: error.message } }
    }
    return {
      success: true,
      successNotification: { message: 'Password updated', description: 'You are signed in.' },
      redirectTo: '/',
    }
  },

  logout: async () => {
```

**Gate**: `pnpm typecheck`
**Expect**: exits 0 with no errors.

#### Step 3: register the two routes

Edit `src/app/App.tsx`.

Find (lines 73-78, exact):

```
              <Route
                path="/register"
                element={<AuthPage type="register" title={<BrandTitle collapsed={false} />} />}
              />
            </Route>
          </Routes>
```

Replace with:

```
              <Route
                path="/register"
                element={<AuthPage type="register" title={<BrandTitle collapsed={false} />} />}
              />
              <Route
                path="/forgot-password"
                element={
                  <AuthPage type="forgotPassword" title={<BrandTitle collapsed={false} />} />
                }
              />
            </Route>

            {/* Outside both groups on purpose: the recovery link signs the user in, and the
                signed-out group would redirect a signed-in user away before the password is set. */}
            <Route
              path="/update-password"
              element={<AuthPage type="updatePassword" title={<BrandTitle collapsed={false} />} />}
            />
          </Routes>
```

If the find text is not found exactly once, stop and report.

```bash
pnpm exec prettier --write src/app/App.tsx src/app/providers/authProvider.ts
```

**Gate**: `pnpm lint && pnpm typecheck`
**Expect**: both exit 0 with no warnings or errors.

Commit 2 (`src/app/App.tsx`, `src/app/providers/authProvider.ts`).

#### Step 4: unit tests for the two methods

Edit `src/app/providers/authProvider.test.ts`.

Edit 4a. Find (line 8):

```
  getUser: vi.fn(),
```

Replace with:

```
  getUser: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
```

Edit 4b. Find (line 134):

```
  it('onError logs out on 401 and 403, and ignores other errors', async () => {
```

Replace with (new tests first, then the same line):

```
  it('forgotPassword asks for a reset email that returns to /update-password', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null })
    const res = await authProvider.forgotPassword({ email: 'a@b.co' })
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('a@b.co', {
      redirectTo: `${window.location.origin}/update-password`,
    })
    expect(res.success).toBe(true)
    expect(res.redirectTo).toBe('/login')
    expect(res.successNotification?.message).toBe('Check your email')
  })

  it('forgotPassword surfaces the supabase error message', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({
      data: {},
      error: { message: 'Email rate limit exceeded' },
    })
    const res = await authProvider.forgotPassword({ email: 'a@b.co' })
    expect(res.success).toBe(false)
    expect(res.error?.message).toBe('Email rate limit exceeded')
  })

  it('updatePassword sets the new password and redirects home', async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: null })
    const res = await authProvider.updatePassword({ password: 'a-new-password-456' })
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'a-new-password-456' })
    expect(res.success).toBe(true)
    expect(res.redirectTo).toBe('/')
  })

  it('updatePassword surfaces the supabase error message', async () => {
    auth.updateUser.mockResolvedValue({
      data: {},
      error: { message: 'Auth session missing!' },
    })
    const res = await authProvider.updatePassword({ password: 'a-new-password-456' })
    expect(res.success).toBe(false)
    expect(res.error?.message).toBe('Auth session missing!')
  })

  it('onError logs out on 401 and 403, and ignores other errors', async () => {
```

```bash
pnpm exec prettier --write src/app/providers/authProvider.test.ts
```

**Gate**: `pnpm exec vitest run src/app/providers/authProvider.test.ts`
**Expect**: all tests in the file pass (the 4 new ones included).

Commit 3 (`src/app/providers/authProvider.test.ts`).

#### Step 5: the branded reset email, wired in and guarded

Create `supabase/templates/recovery.html` (final text):

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Reset your password</title>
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
                  Reset your password
                </h1>
                <p style="margin: 0 0 16px">
                  We got a request to reset the password for
                  <strong>{{ .Email }}</strong> on Dispatch Tracker. Choose a new one with the
                  button below.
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
                    >Reset password</a
                  >
                </p>
                <p style="margin: 0 0 16px">
                  The link can be used once and stops working after a short time.
                </p>
                <p style="margin: 0 0 8px; font-size: 14px; color: #6b402f">
                  If the button does not work, copy this link into your browser:
                </p>
                <p style="margin: 0 0 24px; font-size: 14px; color: #6b402f; word-break: break-all">
                  {{ .ConfirmationURL }}
                </p>
                <p style="margin: 0; font-size: 14px; color: #6b402f">
                  If you did not ask for this, you can ignore this email. Your password stays the
                  same.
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

Edit `supabase/config.jsonc`. Find (the end of the F51 `confirmation` entry; whitespace exact, or Prettier's equivalent if Step 1 reformatted nearby lines):

```
          "content_path": "./supabase/templates/confirmation.html"
        }
      },
```

Replace with:

```
          "content_path": "./supabase/templates/confirmation.html"
        },
        "recovery": {
          "subject": "Reset your password for The Tidy Team",
          "content_path": "./supabase/templates/recovery.html"
        }
      },
```

Replace the **whole content** of `src/shared/brand/emailTemplates.test.ts` with (final code; the confirmation block is F51's, unchanged):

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

describe('password reset email', () => {
  const html = template('recovery.html')

  it('has the reset link on the button', () => {
    expect(html).toContain('href="{{ .ConfirmationURL }}"')
  })

  it('uses the brand colours: berry, cocoa and the near-white ground', () => {
    expect(html).toContain('#b61f47')
    expect(html).toContain('#3e2318')
    expect(html).toContain('#f7f7f7')
  })

  it('carries the brand name and says the password stays the same if ignored', () => {
    expect(html).toContain('The Tidy Team')
    expect(html).toContain('Your password stays the')
  })

  it('loads nothing from the network', () => {
    expect(html).not.toMatch(/<img|<script|<link|@import|url\(/i)
  })
})
```

```bash
pnpm exec prettier --write supabase/templates/recovery.html src/shared/brand/emailTemplates.test.ts supabase/config.jsonc
pnpm db:stop && pnpm db:start
```

If Prettier re-wrapped the sentence "Your password stays the same." in `recovery.html` so the test text `Your password stays the` no longer matches, stop and report (do not change the test).

**Gate**: `pnpm exec vitest run src/shared/brand/emailTemplates.test.ts && pnpm lint && pnpm typecheck`
**Expect**: 8 tests pass (4 confirmation, 4 reset); lint and typecheck exit 0; `pnpm db:start` finished without error.

Commit 4 (`supabase/templates/recovery.html`, `supabase/config.jsonc` template block), Commit 5 (`src/shared/brand/emailTemplates.test.ts`).

#### Step 6: extend the e2e journey with the reset

Replace the **whole content** of `e2e/auth.spec.ts` with (final code; the first test and the first three steps are F51's, unchanged except for the test name and the shared `password`):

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
// The user it creates stays until `pnpm db:reset`. One journey, because it is one user's whole path:
// sign up -> cannot sign in -> confirm by email -> signed in but no role -> forgot password ->
// new password -> signed in again. Confirming the email or resetting the password never gives a role.
const isLocalStack = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(
  process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173',
)

test('sign up, confirm by email, reset the password, and still have no role', async ({ page }) => {
  test.skip(!isLocalStack, 'needs the local Mailpit, so it only runs against the local stack')
  const email = `signup-${String(Date.now())}@example.com`
  const oldPassword = 'a-long-password-123'
  const newPassword = 'another-long-password-456'

  await test.step('sign up asks for the email to be confirmed', async () => {
    await page.goto('/register')
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(oldPassword)
    await page.getByRole('button', { name: /sign up|register/i }).click()
    await expect(page.getByText('Check your email to confirm your account')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })

  await test.step('signing in before confirming is refused', async () => {
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(oldPassword)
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

  await test.step('forgot password sends a reset link', async () => {
    await page.getByRole('link', { name: /forgot password/i }).click()
    await expect(page).toHaveURL(/\/forgot-password$/)
    await page.getByLabel('Email').fill(email)
    await page.getByRole('button', { name: 'Send reset instructions' }).click()
    await expect(page.getByText('Check your email')).toBeVisible()
  })

  await test.step('the reset email is branded, and its link lets the user set a new password', async () => {
    const mail = await waitForAuthEmail(email, 'reset')
    expect(mail.subject).toBe('Reset your password for The Tidy Team')
    expect(mail.html).toContain('The Tidy Team')
    expect(mail.html).toContain('#b61f47')

    await page.goto(mail.link)
    await expect(page).toHaveURL(/\/update-password/)
    await page.getByLabel('New Password', { exact: true }).fill(newPassword)
    await page.getByLabel('Confirm New Password', { exact: true }).fill(newPassword)
    await page.getByRole('button', { name: 'Update' }).click()
    // Still no role: resetting a password does not give access.
    await expect(page.getByText('Your account has no access yet')).toBeVisible()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  await test.step('the new password signs in, the old one does not', async () => {
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(oldPassword)
    await page.getByRole('button', { name: /sign in/i }).click()
    await expect(page.getByText(/invalid login credentials/i)).toBeVisible()

    await page.getByLabel('Password').fill(newPassword)
    await page.getByRole('button', { name: /sign in/i }).click()
    await expect(page.getByText('Your account has no access yet')).toBeVisible()
  })
})
```

```bash
pnpm exec prettier --write e2e/auth.spec.ts
```

**Gate**: `pnpm exec playwright test e2e/auth.spec.ts`
**Expect**: the 3 setup sign-ins and the 2 tests in `auth.spec.ts` pass (5 passed, 0 skipped). If a step fails, stop and report the failing step name and the Playwright error text. Do not edit assertions to make them pass. Likely suspects to *report*: the reset subject differs (the `recovery` template did not load: check the config and that Step 5 restarted the stack), the link lands on `/` instead of `/update-password` (Step 1's redirect URL did not take effect), a label or button text differs from Fact 8, or an "email rate limit" error (Fact 10).

Then look at the reset email once: `pnpm dev`, open `http://127.0.0.1:5173/forgot-password`, enter `user@example.com`, send, and open `http://127.0.0.1:54324`. **Expect**: "Reset your password for The Tidy Team" with the same berry band and gold sparkle as the confirmation email, a cocoa heading, a berry pill button "Reset password" and a fallback link. Do **not** click the link or change the seeded password (global setup depends on it). Report anything that looks broken.

Commit 6 (`e2e/auth.spec.ts`).

#### Step 7: document

Create `docs/architecture/0017-Password-Reset.md` (final text):

```markdown
# 0017 Password reset

- Ticket: T3C-F52
- Plan: `.claude/plans/T3C-F52-Forgot-Password-Flow.md`
- Date: 2026-12-03
- Status: implemented (local). UAT is switched on by hand, see [deployment](../deployment.md). Prod is not built.
- Builds on: [0016 Email confirmation](0016-Email-Confirmation.md), [0001 Role-based access](0001-Role-Based-Access.md), [0010 Branding](0010-Branding.md)

## Summary

Anyone can reset a forgotten password by email. The email carries The Tidy Team branding. Resetting a
password never gives a role.

## How it works

- `/forgot-password` (Refine `AuthPage`) calls `authProvider.forgotPassword`, which calls
  `supabase.auth.resetPasswordForEmail` with `redirectTo = <origin>/update-password`. The message is the
  same whether or not the address has an account.
- The reset link in the email signs the person in and lands on `/update-password`, which calls
  `authProvider.updatePassword` (`supabase.auth.updateUser({ password })`).
- `/update-password` is outside the signed-out route group on purpose: that group redirects signed-in
  users away, and the reset link signs the person in.
- Auth only redirects to URLs in its allow list. `<site address>/update-password` must be in the Redirect
  URLs, or the reset link lands on the home page and the person cannot set a password. Locally it is in
  `supabase/config.jsonc` (`auth.additional_redirect_urls`); on UAT it is set in the dashboard.
- A person without a role who resets their password is signed in and sees "Your account has no access
  yet", as after confirming their email ([0016](0016-Email-Confirmation.md)).

## The branded email

- `supabase/templates/recovery.html`, with the subject in `supabase/config.jsonc`
  (`auth.email.template.recovery`). Same look and constraints as the confirmation email (see 0016): table
  layout, inline CSS, brand colours, no images, no web fonts.
- `{{ .ConfirmationURL }}` and `{{ .Email }}` are Supabase variables; do not remove them.
  `src/shared/brand/emailTemplates.test.ts` guards the link, the brand colours and the closing line.
- On a hosted project the template is **not** pushed: paste the subject and HTML into the dashboard
  (Authentication, Email Templates, Reset password) whenever the file changes.

## Who sends the email

Same as [0016](0016-Email-Confirmation.md): Mailpit locally, Supabase's built-in mailer on UAT, no
external SMTP provider. The email journey e2e test (`e2e/auth.spec.ts`) covers sign-up, confirmation and
reset against the local stack only.

## Known limits

- Same mailer limits as 0016 (hourly cap, spam folder, organisation members only).
- There is no "change password while signed in" page and no resend button.
- The reset link lasts the Supabase default (one hour) and works once.
```

Edit `docs/deployment.md`. First view the file, since F51 changed it. Then (all anchors are F51's text; each must be found exactly once, otherwise stop and report what you found).

Edit 7a. Find:

```
- Supabase, Authentication, URL Configuration: set the Site URL and the Redirect URL to the site address (the confirmation link returns there). `db push` does not push auth settings.
```

Replace with:

```
- Supabase, Authentication, URL Configuration: set the Site URL to the site address, and add two Redirect URLs: the site address and `<site address>/update-password`. The confirmation link returns to the site address; the password reset link returns to `/update-password`, and if that is not in the list it lands on the home page and the person cannot set a password. `db push` does not push auth settings.
```

Edit 7b. Find:

```
- Supabase, Authentication, Email Templates, Confirm sign up: paste the subject and the HTML from `supabase/templates/confirmation.html`. Email templates are not pushed either; paste again whenever the file changes.
```

Replace with:

```
- Supabase, Authentication, Email Templates, Confirm sign up: paste the subject and the HTML from `supabase/templates/confirmation.html`. Email templates are not pushed either; paste again whenever the file changes.
- Supabase, Authentication, Email Templates, Reset password: paste the subject and the HTML from `supabase/templates/recovery.html`.
```

Edit 7c. Find: `## Auth emails (sign-up confirmation)` Replace with: `## Auth emails (sign-up confirmation and password reset)`

Edit 7d. Find: `Sign-up sends an email.` Replace with: `Sign-up and forgot-password each send an email.`

Edit 7e. Find: `The reasons are in [0016](architecture/0016-Email-Confirmation.md).` Replace with: `The reasons are in [0016](architecture/0016-Email-Confirmation.md) and [0017](architecture/0017-Password-Reset.md).`

Edit 7f. Find:

```
- The look of the email is the file `supabase/templates/confirmation.html`. Locally it is used automatically. On UAT, paste the subject and HTML into Authentication, Email Templates, Confirm sign up, whenever the file changes.
```

Replace with:

```
- The look of the emails is the files in `supabase/templates/` (`confirmation.html`, `recovery.html`). Locally they are used automatically. On UAT, paste the subject and HTML into Authentication, Email Templates (Confirm sign up, Reset password) whenever a file changes.
```

Edit 7g. Find:

```
- Test with a real mailbox you own. The email journey e2e test (`e2e/auth.spec.ts`) only runs against the local stack.
```

Replace with:

```
- Test with a real mailbox you own. The email journey e2e test (`e2e/auth.spec.ts`) only runs against the local stack.
- To check password reset: on `/forgot-password` enter your own email. The link must open the "Set New Password" form. If it opens the home page, `<site address>/update-password` is missing from the Redirect URLs.
```

Edit 7h. In the "When something fails" table, find the row that starts `| No confirmation email arrives` (copy it exactly from the file) and replace it with itself followed by these two rows (same cell padding; Prettier realigns the table):

```
| Reset link opens the home page, not the new-password form    | `<site address>/update-password` is missing from the Redirect URLs in the Supabase dashboard |
| No password reset email arrives                              | see "Auth emails": spam, hourly cap, organisation membership of the recipient                |
```

Edit `AGENTS.md`. Find:

```
- Sign-up confirmation: [0016 Email confirmation](docs/architecture/0016-Email-Confirmation.md).
```

Replace with:

```
- Sign-up confirmation: [0016 Email confirmation](docs/architecture/0016-Email-Confirmation.md). Password reset: [0017 Password reset](docs/architecture/0017-Password-Reset.md).
```

```bash
pnpm exec prettier --write AGENTS.md docs/deployment.md docs/architecture/0017-Password-Reset.md
```

Prettier may re-align the `docs/deployment.md` table columns: expected. Do not run `prettier --write` on any other file.

**Gate**: `pnpm format:check`
**Expect**: passes, or fails only for files this plan did not touch (list them in your report; do not reformat them).

Commit 7.

#### Step 8: full gate

```bash
pnpm db:reset
pnpm test:all
```

**Expect**: lint, typecheck, vitest, pgTAP, Deno and Playwright all pass. If a failure is in a file this plan did not touch, stop and report; do not fix it.

**Hand over to the owner now.** Push and the PR happen only when asked. Phase 2 starts after the PR is merged and `deploy-uat` is green.

### Phase 2: switch it on for UAT (by hand, in the dashboard, after merge and deploy)

For the person with Supabase dashboard access to the UAT project. Not for the implementing agent. About ten minutes. No commits. Assumes F51's Phase 2 is done (the mailer is known to work).

1. Check the merged PR's `ci` and `deploy-uat` runs are green, and open `https://dispatch-tracker-uat.pages.dev/forgot-password`. **Expect** the "Forgot your password?" form (not a blank page or a 404; a deep link needs Cloudflare's single-page fallback, Fact 14).
2. Supabase UAT project, Authentication, URL Configuration. Add Redirect URL `https://dispatch-tracker-uat.pages.dev/update-password` (keep the existing site-address entry). Save.
3. Authentication, Email Templates, **Reset password**: **only if custom SMTP is already set up** (see [0017](../../docs/architecture/0017-Password-Reset.md), "The branded email", and [deployment](../../docs/deployment.md), "Auth emails"), set the subject to `Reset your password for The Tidy Team` and paste the whole content of `supabase/templates/recovery.html` as the message body. Save. (Dashboard wording may differ slightly.) While the built-in mailer is in use, Supabase ignores custom templates on UAT: skip this step. The reset email is then Supabase's default (unbranded) and step 4 checks only that it arrives and works.
4. On `/forgot-password` enter your own email (an account you can sign in to). **Expect** "Check your email" and an email within a few minutes (check spam). With custom SMTP and the pasted template it is branded (berry band, pill button "Reset password"); with the built-in mailer it is Supabase's default and that is expected. Click the button. **Expect** the "Set New Password" form, not the home page. Set a new password (note it in the password manager) and **expect** to be signed in. If the link opens the home page, step 2 did not save: fix it and try again.
5. Sign out and sign in with the new password. **Expect** it works.
6. Note anything surprising (an email in spam, a delay) in `docs/deployment.md` "Auth emails".

When prod exists, repeat steps 2 to 5 there.

## Rollback

- Unpushed: `git reset --hard <commit before Commit 1>` on the feature branch.
- Pushed or merged: `git revert` the seven commits in reverse order, then `pnpm db:stop && pnpm db:start` so the local auth server rereads `supabase/config.jsonc`. Reverting removes the reset page; `/login` then links to a missing route again (the state before F52).
- No data or schema changed, so nothing to restore. A password someone already reset stays reset.
- UAT (after Phase 2): the dashboard Reset password template and the extra Redirect URL can stay (harmless) or be reset to Supabase's default.

## Conventional commits

Branch: `feat/T3C-F52-Forgot-Password-Flow`
PR title: `feat(web): add the forgot-password flow with a branded email`

Stage explicit paths. Every body is optional; every footer is `Refs: T3C-F52` then the `Co-Authored-By` line.

1. `chore(db): allow the update-password redirect locally`. Stage: `supabase/config.jsonc` (the `additional_redirect_urls` line only).
2. `feat(web): add forgot-password and update-password routes`. Stage: `src/app/App.tsx`, `src/app/providers/authProvider.ts`.
3. `test(web): cover forgot-password and update-password`. Stage: `src/app/providers/authProvider.test.ts`.
4. `feat(db): add the branded password reset email`. Stage: `supabase/templates/recovery.html`, `supabase/config.jsonc` (the template block only).
5. `test(web): guard the password reset email template`. Stage: `src/shared/brand/emailTemplates.test.ts`.
6. `test(e2e): cover the password reset in the sign-up journey`. Stage: `e2e/auth.spec.ts`.
7. `docs(agents): document password reset`. Body: "Records the redirect URL and the reset template to set on UAT." Stage: `AGENTS.md`, `docs/deployment.md`, `docs/architecture/0017-Password-Reset.md`.

Phase 2 has no commits.
