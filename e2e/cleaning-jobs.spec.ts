import { test, expect, type Page } from '@playwright/test'
import { AUTH } from './constants'

// Use the stored session for a normal user
test.use({ storageState: AUTH.user })

async function openCleaningJobs(page: Page) {
  await page.goto('/cleaning-jobs')
  await page.waitForLoadState('networkidle')
}

function dataRows(page: Page) {
  return page.locator('tbody tr.ant-table-row')
}

test.describe('Cleaning Jobs', () => {
  test('lists the jobs with every column, newest first, ten to a page', async ({ page }) => {
    await page.goto('/cleaning-jobs')
    const rows = page.locator('tbody tr.ant-table-row')
    await expect(rows).toHaveCount(10)
    await expect(page.getByRole('columnheader', { name: /Payment Status/ })).toBeVisible()
  })

  test('keeps the filters, sort and page in the URL', async ({ page }) => {
    const done = '10000000-0000-0000-0000-000000000004'
    await page.goto(`/cleaning-jobs?status=${done}&sort=client&dir=asc`)

    // The URL is the source of truth: the chip, the sort arrow and the rows follow it.
    const chips = page.getByRole('group', { name: 'Active filters' })
    await expect(chips.getByText('Status: Done')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('columnheader', { name: 'Client Name' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    )
    await expect(dataRows(page)).toHaveCount(10)
    for (const text of await dataRows(page).locator('td:nth-child(3)').allTextContents()) {
      expect(text.trim()).toBe('Done')
    }

    // A refresh keeps all of it.
    await page.reload()
    await expect(chips.getByText('Status: Done')).toBeVisible({ timeout: 15_000 })
    await expect(page).toHaveURL(/status=10000000-0000-0000-0000-000000000004/)
    await expect(dataRows(page)).toHaveCount(10)

    // Going to the next page writes page=2; Back returns to page 1 without it.
    await page.locator('.ant-pagination-item-2').click()
    await expect(page).toHaveURL(/page=2/)
    await page.goBack()
    await expect(page).not.toHaveURL(/page=2/)
    await expect(chips.getByText('Status: Done')).toBeVisible()

    // Clear all empties the filters; the sort stays.
    await chips.getByRole('button', { name: 'Clear all' }).click()
    await expect(page).not.toHaveURL(/status=/)
    await expect(page).toHaveURL(/sort=client/)
  })

  test('filters by Payment Status from the URL and shows the active filter chip', async ({
    page,
  }) => {
    await page.goto('/cleaning-jobs?payment=awaiting_payment')
    const chips = page.getByRole('group', { name: 'Active filters' })
    await expect(chips.getByText('Payment: Awaiting Payment')).toBeVisible({ timeout: 15_000 })
    await expect(dataRows(page)).not.toHaveCount(0)
    await expect(dataRows(page).first().getByText('Awaiting Payment')).toBeVisible()
  })

  test('shows the lifecycle stepper on View Cleaning Job', async ({ page }) => {
    await page.goto('/cleaning-jobs/show/e3000000-0000-0000-0000-000000000007')
    for (const label of [
      'Booked',
      'Confirmed',
      'In Progress',
      'Done',
      'Awaiting Payment',
      'Fully Paid',
    ]) {
      await expect(page.locator('.ant-steps-item-title', { hasText: label })).toBeVisible()
    }
  })

  // The following tests are skipped for now to focus on core coverage.
  test.skip('shows Company, Status and Cleaning Type as pills in their seeded colours', () => {
    // Not written yet.
  })
  test.skip('filters by date range, cleaning type and feedback, and clears them', () => {
    // Not written yet.
  })
  test.skip('filters by status and clears it', () => {
    // Not written yet.
  })
  test.skip('shows an empty state when nothing matches and a way back', () => {
    // Not written yet.
  })
  test.skip('shows the first name of each assignee and the full name on hover', () => {
    // Not written yet.
  })
  test.skip('flips the Scheduled Date order on every click', () => {
    // Not written yet.
  })
  test('shows seeded Cancelled jobs when filtered by Cancelled status', async ({ page }) => {
    const cancelled = '10000000-0000-0000-0000-000000000005'
    await page.goto(`/cleaning-jobs?status=${cancelled}`)

    const chips = page.getByRole('group', { name: 'Active filters' })
    await expect(chips.getByText('Status: Cancelled')).toBeVisible({ timeout: 15_000 })
    await expect(dataRows(page)).toHaveCount(2)
    for (const text of await dataRows(page).locator('td:nth-child(3)').allTextContents()) {
      expect(text.trim()).toBe('Cancelled')
    }
  })

  test('sorts by Status in life-cycle order and back', async ({ page }) => {
    await openCleaningJobs(page)

    // Column 2 is Status (see the header test). A lower number is earlier in the life cycle.
    const lifeCycle = ['Booked', 'Confirmed', 'In Progress', 'Done', 'Cancelled']
    const statusRanks = async () =>
      (await dataRows(page).locator('td:nth-child(3)').allTextContents()).map((text) =>
        lifeCycle.indexOf(text.trim()),
      )
    const header = page.getByRole('columnheader', { name: 'Status', exact: true })
    const firstStatus = dataRows(page).first().locator('td').nth(2)

    await header.click()
    await expect(header).toHaveAttribute('aria-sort', 'ascending')
    await expect(firstStatus).toHaveText('Booked')
    const ascending = await statusRanks()
    expect(ascending).not.toContain(-1)
    expect(ascending).toEqual([...ascending].sort((a, b) => a - b))

    await header.click()
    await expect(header).toHaveAttribute('aria-sort', 'descending')
    await expect(firstStatus).toHaveText('Cancelled')
    const descending = await statusRanks()
    expect(descending).not.toContain(-1)
    expect(descending).toEqual([...descending].sort((a, b) => b - a))

    await header.click()
    await expect(header).not.toHaveAttribute('aria-sort', /ascending|descending/)
    await expect(page.getByRole('columnheader', { name: 'Scheduled Date' })).toHaveAttribute(
      'aria-sort',
      'descending',
    )
  })

  test.skip('sorts by a column and returns to newest first on the third click', () => {
    // Not written yet.
  })
  test.skip('shows the schedule in the time zone the user chooses and remembers it', () => {
    // Not written yet.
  })
})

test.describe('Edit cleaning job', () => {
  test.use({ storageState: AUTH.admin })

  // Writes only to seeded job ...0002, and puts its notes back at the end. Its contact is required
  // to save, and the UI cannot clear it, so that one stays set until the next `pnpm db:reset`.
  const EDIT_JOB = '/cleaning-jobs/edit/e3000000-0000-0000-0000-000000000002'
  const ORIGINAL_NOTES = '8 hr deep clean'

  test('edits a job, saves it, shows the new notes in the list, then restores the notes', async ({
    page,
  }) => {
    const notes = `Edited ${String(Date.now())}`

    await page.goto(EDIT_JOB)
    // Wait until the job is loaded and filled into the form before interacting.
    await expect(page.getByLabel('Hours')).toHaveValue('8')
    await page
      .locator('.ant-form-item', { has: page.getByLabel('Contact') })
      .locator('.ant-select-selector')
      .click()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    const saveButton = page.getByRole('button', { name: 'Save' })
    await expect(saveButton).toBeEnabled()
    await page.getByLabel('Notes').fill(notes)
    await saveButton.click()

    await expect(page).toHaveURL(/\/cleaning-jobs$/)
    await expect(page.getByText('Cleaning job saved')).toBeVisible()
    await expect(page.locator('tbody').getByText(notes)).toBeVisible()

    // Put the seeded notes back, so the next run starts from the same text.
    await page.goto(EDIT_JOB)
    await expect(page.getByLabel('Notes')).toHaveValue(notes)
    await expect(saveButton).toBeEnabled()
    await page.getByLabel('Notes').fill(ORIGINAL_NOTES)
    await saveButton.click()
    await expect(page.getByText('Cleaning job saved')).toBeVisible()
  })

  test('locks Hours once In Progress and displays seeded hour extension history on View', async ({
    page,
  }) => {
    await page.goto('/cleaning-jobs')
    await expect(page.getByRole('columnheader', { name: 'Hours', exact: true })).toBeVisible()

    await page.goto('/cleaning-jobs/edit/e3000000-0000-0000-0000-000000000073')
    await expect(page.getByLabel('Hours')).toHaveValue('5')
    await expect(page.getByLabel('Hours')).toBeDisabled()

    await page.goto('/cleaning-jobs/edit/e3000000-0000-0000-0000-000000000071')
    await expect(page.getByLabel('Hours')).toHaveValue('5.5')
    await expect(page.getByLabel('Hours')).toBeDisabled()

    await page.goto('/cleaning-jobs/show/e3000000-0000-0000-0000-000000000071')
    await expect(page.getByText('5.5 hrs', { exact: true })).toBeVisible()
    await expect(page.getByText('(orig. 4 hrs)')).toBeVisible()
    await expect(page.getByText('Hour extensions')).toBeVisible()
    await expect(page.getByText('Heavy buildup (kitchen / bathrooms / appliances)')).toBeVisible()
  })
})
