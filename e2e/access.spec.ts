import { expect, test } from '@playwright/test'

// Signed in as the seeded User (the project default, see playwright.config.ts).
test('a User can read but not change data, and cannot open Users', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('btn-invoke-edge')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0)
  await page.goto('/users')
  await expect(page).toHaveURL(/\/$/)

  await page.goto('/clients')
  await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
  await expect(page.getByRole('button', { name: /create/i })).toBeDisabled()

  await page.goto('/cleaning-types')
  await expect(
    page.getByRole('row', { name: 'Deep' }).getByRole('button', { name: 'edit' }),
  ).toBeDisabled()
})
