import { test, expect } from '@playwright/test'
import { AUTH } from './constants'

test.describe('Color motifs', () => {
  test.use({ storageState: AUTH.user })

  test('a User sees the colour but cannot edit a cleaning type', async ({ page }) => {
    await page.goto('/cleaning-types')
    const deepRow = page.getByRole('row', { name: 'Deep' })
    await expect(deepRow.locator('.ant-tag')).toBeVisible()
    await expect(deepRow.getByRole('button', { name: 'edit' })).toBeDisabled()
  })

  test('the Clients and Cleaners lists show companies as coloured pills', async ({ page }) => {
    await page.goto('/clients')
    const firstClient = page.locator('tbody tr.ant-table-row').first()
    await expect(firstClient.locator('.ant-tag').first()).toBeVisible()

    await page.goto('/cleaners')
    const firstCleaner = page.locator('tbody tr.ant-table-row').first()
    await expect(firstCleaner.locator('.ant-tag').first()).toBeVisible()
  })
})

test.describe('Color motifs - Admin', () => {
  test.use({ storageState: AUTH.admin })

  test.skip('an Admin changes a cleaning type colour and the jobs list shows it')
})
