import { test as setup, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { AUTH } from './constants'

// Local seed only, see supabase/seeds/01_users.sql.
const ACCOUNTS = [
  { file: AUTH.user, email: 'user@example.com', password: 'user-password-123' },
  { file: AUTH.admin, email: 'admin@example.com', password: 'admin-password-123' },
  { file: AUTH.superAdmin, email: 'superadmin@example.com', password: 'superadmin-password-123' },
]

for (const { file, email, password } of ACCOUNTS) {
  setup(`sign in as ${email} and save the session`, async ({ page }) => {
    mkdirSync('e2e/.auth', { recursive: true })
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: /sign in/i }).click()
    await page.waitForLoadState('networkidle')
    // Wait a moment for the app to render after auth
    await page.waitForTimeout(1000)
    await expect(page.getByTestId('btn-invoke-edge')).toBeVisible({ timeout: 10_000 })
    await page.context().storageState({ path: file })
  })
}
