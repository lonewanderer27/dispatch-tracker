import { test, expect, type Page } from '@playwright/test'
import { AUTH } from './constants'

const USER_EDIT_URL = '/users/edit/22222222-2222-2222-2222-222222222222'

test.use({ storageState: AUTH.superAdmin })

async function renameUser(page: Page, name: string) {
  await page.goto(USER_EDIT_URL)
  const field = page.getByLabel('Display name')
  await expect(field).not.toHaveValue('')
  await field.fill(name)
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page.getByRole('cell', { name, exact: true })).toBeVisible()
}

test('a Super Admin sees Users and changes a display name', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Users' }).click()
  await expect(page.getByRole('cell', { name: 'Local User', exact: true })).toBeVisible()
  try {
    await renameUser(page, 'Local User (edited)')
  } finally {
    await renameUser(page, 'Local User') // leave the seeded user as we found it
  }
})

test.describe('as a normal user', () => {
  test.use({ storageState: AUTH.user })
  test('the Users menu item is hidden and /users redirects home', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Invoiced revenue')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('link', { name: 'Companies' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0)
    await page.goto('/users')
    await expect(page).toHaveURL(/\/$/)
  })
})
