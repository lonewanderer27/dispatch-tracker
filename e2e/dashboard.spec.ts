import { expect, test } from '@playwright/test'
import { AUTH } from './constants'

test.use({ storageState: AUTH.user })

test.describe('Dashboard', () => {
  test('renders KPIs, worklists and charts for User role, and keeps period in URL', async ({
    page,
  }) => {
    await page.goto('/')

    // 6 KPI cards and 4 Operations worklists render
    await expect(page.getByText('Invoiced revenue')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Cash collected', { exact: true })).toBeVisible()
    await expect(page.getByText('Outstanding receivables')).toBeVisible()
    await expect(page.getByText('Understaffed upcoming')).toBeVisible()

    // @ant-design/charts canvases render on the unified dashboard
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 15_000 })

    // Changing the period updates the URL and survives a page reload
    await page.locator('.dashboard-dates-wide').getByText('Last 3 months').click()
    await expect(page).toHaveURL(/period=last_3_months/)
    await page.reload()
    await expect(page).toHaveURL(/period=last_3_months/)

    // Clicking a worklist drill-down navigates to Cleaning Jobs with status filter active
    await page.getByRole('link', { name: 'View all' }).first().click()
    await expect(page).toHaveURL(/\/cleaning-jobs\?status=/)
  })
})
