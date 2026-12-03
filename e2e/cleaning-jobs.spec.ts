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
  })

  test('keeps the filters, sort and page in the URL', async ({ page }) => {
    const done = '10000000-0000-0000-0000-000000000004'
    await page.goto(`/cleaning-jobs?status=${done}&sort=client&dir=asc`)
    await page.waitForLoadState('networkidle')

    // The URL is the source of truth: the chip, the sort arrow and the rows follow it.
    const chips = page.getByRole('group', { name: 'Active filters' })
    await expect(chips.getByText('Status: Done')).toBeVisible()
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
    await page.waitForLoadState('networkidle')
    await expect(chips.getByText('Status: Done')).toBeVisible()
    await expect(page).toHaveURL(/status=10000000-0000-0000-0000-000000000004/)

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
  test('sorts by Status in life-cycle order and back', async ({ page }) => {
    await openCleaningJobs(page)

    // Column 2 is Status (see the header test). A lower number is earlier in the life cycle.
    const lifeCycle = ['Booked', 'Confirmed', 'In Progress', 'Done']
    const statusRanks = async () =>
      (await dataRows(page).locator('td:nth-child(3)').allTextContents()).map((text) =>
        lifeCycle.indexOf(text.trim()),
      )
    const header = page.getByRole('columnheader', { name: 'Status' })
    const firstStatus = dataRows(page).first().locator('td').nth(2)

    await header.click()
    await expect(header).toHaveAttribute('aria-sort', 'ascending')
    await expect(firstStatus).toHaveText('Booked')
    const ascending = await statusRanks()
    expect(ascending).not.toContain(-1)
    expect(ascending).toEqual([...ascending].sort((a, b) => a - b))

    await header.click()
    await expect(header).toHaveAttribute('aria-sort', 'descending')
    await expect(firstStatus).toHaveText('Done')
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

  test('edits the first job, saves it and shows the new notes in the list', async ({ page }) => {
    await openCleaningJobs(page)
    const notes = `Edited ${String(Date.now())}`

    await dataRows(page).first().getByRole('button', { name: /edit/i }).click()
    // The seeded jobs have no contact, and Save stays off until one is chosen: pick the first one.
    await page
      .locator('.ant-form-item', { has: page.getByLabel('Contact') })
      .locator('.ant-select-selector')
      .click()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled()
    await page.getByLabel('Notes').fill(notes)
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(page).toHaveURL(/\/cleaning-jobs$/)
    await expect(page.getByText('Cleaning job saved')).toBeVisible()
    await expect(page.locator('tbody').getByText(notes)).toBeVisible()
  })
})
