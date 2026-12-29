import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { AUTH } from '../constants'

const OUT_DIR = path.resolve(process.cwd(), 'docs-site/src/assets/screenshots')
const DONE_STATUS_ID = '10000000-0000-0000-0000-000000000004'

mkdirSync(OUT_DIR, { recursive: true })

async function snap(page: Page, fileName: string) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(300)
  await page.screenshot({ path: path.join(OUT_DIR, fileName) })
}

test.describe('Unauthenticated screens', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('login and forgot password', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible()
    await snap(page, '02-login.png')

    await page.goto('/forgot-password')
    await expect(page.getByLabel('Email')).toBeVisible()
    await snap(page, '03-forgot-password.png')
  })
})

test.describe('Read-only User view', () => {
  test.use({ storageState: AUTH.user })

  test('cleaning jobs read-only list', async ({ page }) => {
    await page.goto('/cleaning-jobs')
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
    await snap(page, '04-user-readonly-jobs.png')
  })
})

test.describe('Admin screens and modals', () => {
  test.use({ storageState: AUTH.admin })

  test('dashboard and profile preferences', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Invoiced revenue')).toBeVisible({ timeout: 15_000 })
    await snap(page, '01-dashboard-overview.png')

    await page.goto('/profile')
    await expect(page.getByTestId('time-zone-select')).toBeVisible()
    await snap(page, '05-profile-preferences.png')

    await page.getByText('Dark', { exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await snap(page, '06-dark-mode.png')

    await page.getByText('Auto', { exact: true }).click()
    await expect(page.getByRole('radio', { name: 'Auto' })).toBeChecked()
    await expect(page.getByText('Display preferences')).toBeVisible()
  })

  test('cleaning jobs list, multi-select, create, and edit', async ({ page }) => {
    await page.goto('/cleaning-jobs')
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
    await page.getByRole('button', { name: /show filters/i }).click()
    await expect(page.getByRole('button', { name: /hide filters/i })).toBeVisible()
    await snap(page, '07-cleaning-jobs-list.png')

    await page.goto(`/cleaning-jobs?status=${DONE_STATUS_ID}`)
    const checkboxes = page.locator('tbody tr.ant-table-row .ant-checkbox-input:not([disabled])')
    await expect(checkboxes.first()).toBeVisible()
    const count = await checkboxes.count()
    await checkboxes.nth(0).check()
    if (count > 1) {
      await checkboxes.nth(1).check()
    }
    await expect(page.getByRole('region', { name: 'Selected jobs actions' })).toBeVisible()
    await snap(page, '08-cleaning-jobs-multi-select.png')

    await page.goto('/cleaning-jobs/create')
    await expect(page.getByText('When and what')).toBeVisible()
    await snap(page, '09-cleaning-job-create.png')

    await page.goto('/cleaning-jobs/edit/e3000000-0000-0000-0000-000000000001')
    await expect(page.getByText('Duplicate recurring clean')).toBeVisible()
    await snap(page, '10-cleaning-job-edit.png')
  })

  test('job lifecycle stepper, cancel, reschedule, post-done, and feedback', async ({ page }) => {
    await page.goto('/cleaning-jobs/show/e3000000-0000-0000-0000-000000000007')
    await expect(page.locator('.ant-steps-item-title', { hasText: 'Fully Paid' })).toBeVisible()
    await snap(page, '11-cleaning-job-show-stepper.png')

    await page.goto('/cleaning-jobs/edit/e3000000-0000-0000-0000-000000000002')
    await expect(page.getByLabel('Status')).toBeVisible()
    await page.locator('.ant-select-selector', { hasText: 'Booked' }).click()
    await page.locator('.ant-select-item-option', { hasText: /^Cancelled$/ }).click()
    await page.getByRole('button', { name: /save/i }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await snap(page, '12-cancel-job-modal.png')
    await page.getByRole('button', { name: 'Keep job' }).click()

    await page.goto('/cleaning-jobs/show/e3000000-0000-0000-0000-000000000901')
    await expect(page.getByRole('button', { name: 'Reschedule' })).toBeVisible()
    await snap(page, '13-cancelled-job-show.png')
    await page.getByRole('button', { name: 'Reschedule' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await snap(page, '14-reschedule-modal.png')
    await page.getByRole('button', { name: 'Cancel' }).click()

    // Temporarily mark a recurring Confirmed job Done to capture PostDoneChecksModal, then restore it.
    await page.goto('/cleaning-jobs/edit/e3000000-0000-0000-0000-000000000003')
    await expect(page.locator('.ant-select-selector', { hasText: 'Confirmed' })).toBeVisible()
    await page.locator('.ant-select-selector', { hasText: 'Confirmed' }).click()
    await page.locator('.ant-select-item-option', { hasText: /^Done$/ }).click()
    await page.getByRole('button', { name: /save/i }).click()
    await expect(page.getByText('Schedule next clean')).toBeVisible()
    await snap(page, '15-post-done-checks-modal.png')
    await page.getByRole('button', { name: 'Dismiss' }).click()
    await page.goto('/cleaning-jobs/edit/e3000000-0000-0000-0000-000000000003')
    await page.locator('.ant-select-selector', { hasText: 'Done' }).click()
    await page.locator('.ant-select-item-option', { hasText: /^Confirmed$/ }).click()
    await page.getByRole('button', { name: /save/i }).click()
    await expect(page).toHaveURL(/\/cleaning-jobs(\?|$)/)

    await page.goto('/cleaning-jobs/show/e3000000-0000-0000-0000-000000000341')
    await page.getByText('Happy with the result.').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await snap(page, '16-feedback-modal.png')
    await page.getByRole('button', { name: 'Close' }).first().click()

    await page.goto('/cleaning-jobs/show/e3000000-0000-0000-0000-000000000071')
    await expect(page.getByText('Hour extensions')).toBeVisible()
    await expect(page.getByText('5.5 hrs', { exact: true })).toBeVisible()
    await snap(page, '32-cleaning-job-show-extensions.png')

    await page.getByRole('button', { name: 'Extend' }).click()
    const extendDialog = page.getByRole('dialog')
    await expect(extendDialog).toBeVisible()
    await extendDialog.getByRole('button', { name: '+1.5 hrs' }).click()
    await expect(extendDialog.getByText('7 hrs', { exact: true })).toBeVisible()
    await snap(page, '33-extend-hours-modal.png')
    await extendDialog.getByRole('button', { name: 'Cancel' }).click()
  })

  test('invoices create, list, show, mark paid, and payment history', async ({ page }) => {
    await page.goto('/cleaning-jobs/show/e3000000-0000-0000-0000-000000000004')
    await page.getByRole('button', { name: /create invoice/i }).click()
    await expect(page).toHaveURL(/\/invoices\/create/)
    await expect(
      page.frameLocator('iframe[title="Invoice preview"]').locator('body'),
    ).not.toBeEmpty()
    await snap(page, '17-invoice-create-preview.png')

    await page.goto('/invoices')
    await page.getByLabel('Show voided').click()
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
    await snap(page, '18-invoices-list.png')

    await page.goto('/invoices/show/f1000000-0000-0000-0000-000000000002')
    await expect(page.frameLocator('iframe[title="Invoice"]').locator('body')).not.toBeEmpty()
    await snap(page, '19-invoice-show.png')

    await page.getByRole('button', { name: /mark paid/i }).click()
    const paymentDialog = page.getByRole('dialog')
    await paymentDialog.getByText('Partial payment', { exact: true }).click()
    await expect(paymentDialog.getByRole('button', { name: /50%/ })).toBeVisible()
    await snap(page, '20-mark-paid-modal.png')
    await paymentDialog.getByRole('button', { name: 'Cancel' }).click()

    await page.goto('/invoices/show/f1000000-0000-0000-0000-000000000003')
    await expect(page.getByText('EFT-0001')).toBeVisible()
    await page.getByText('EFT-0001').scrollIntoViewIfNeeded()
    await snap(page, '21-invoice-payments-history.png')
  })

  test('clients, cleaners, companies, and reference lists', async ({ page }) => {
    await page.goto('/clients')
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
    await snap(page, '22-clients-list.png')

    await page.goto('/clients/show/e1000000-0000-0000-0000-000000000002')
    await expect(page.getByRole('heading', { name: 'Drew Stanhope' })).toBeVisible()
    await expect(
      page.getByText('21536 Silverton Boulevard, Spruce Grove, AB, T7T 3Y9, CA').first(),
    ).toBeVisible()
    await snap(page, '31-client-show.png')

    await page.goto('/clients/edit/d0000000-0000-0000-0000-000000000002')
    await expect(page.getByText('Preferred cleaners', { exact: true })).toBeVisible()
    await snap(page, '23-client-edit.png')

    await page.goto('/cleaners')
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
    await snap(page, '24-cleaners-list.png')

    await page.locator('tbody tr.ant-table-row').first().getByRole('button').first().click()
    await expect(page.getByText('Capacity hours')).toBeVisible()
    await snap(page, '25-cleaner-hours-modal.png')
    await page.getByRole('button', { name: 'Cancel' }).click()

    await page.goto('/companies')
    await expect(page.getByRole('combobox', { name: 'Default company' })).toBeVisible()
    await snap(page, '26-companies-list.png')

    await page.goto('/companies/edit/b0000000-0000-0000-0000-000000000001')
    await expect(page.getByLabel('Billing name')).toBeVisible()
    await snap(page, '27-company-edit.png')

    await page.goto('/cleaning-statuses')
    await page.getByRole('button', { name: /reorder/i }).click()
    await expect(page.getByRole('button', { name: /save/i })).toBeVisible()
    await snap(page, '28-cleaning-statuses.png')
  })
})

test.describe('Super Admin screens', () => {
  test.use({ storageState: AUTH.superAdmin })

  test('users list and edit', async ({ page }) => {
    await page.goto('/users')
    const userRow = page.locator('tbody tr.ant-table-row').filter({ hasText: 'User' }).first()
    await expect(userRow).toBeVisible()
    await snap(page, '29-users-list.png')

    await userRow.getByRole('link').click()
    await expect(page.getByLabel('Role')).toBeVisible()
    await snap(page, '30-user-edit.png')
  })
})
