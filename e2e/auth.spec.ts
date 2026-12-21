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
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible()
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(oldPassword)
    await page.getByRole('button', { name: /sign in/i }).click()
    // Our own notification title, not GoTrue's wording, which changes between Supabase CLI versions.
    await expect(page.getByText('Login failed')).toBeVisible()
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
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible()
    await page.getByLabel('Email').fill(email)
    await expect(page.getByLabel('Email')).toHaveValue(email)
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
