import { test, expect, type Page } from '@playwright/test'
import { AUTH } from './constants'

test.use({ storageState: AUTH.admin })

async function gotoCreate(page: Page) {
  await page.goto('/cleaning-statuses/create')
  // Wait for the form to be interactive by checking for the Name textbox with a longer timeout
  await page.waitForSelector('text=Name', { timeout: 10000 })
  await page.waitForLoadState('networkidle')
}

async function gotoList(page: Page) {
  await page.goto('/cleaning-statuses')
  await page.waitForLoadState('networkidle')
}

async function pickOption(page: Page, field: string, option: string) {
  // Click the select container, not the inner input: the selected-item pill overlays the input
  // and intercepts pointer events.
  const select = page
    .locator('.ant-select')
    .filter({ has: page.getByRole('combobox', { name: field }) })
  await select.click()
  await page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
    .getByText(option, { exact: true })
    .click()
  await expect(page.locator('.ant-select-selection-item').filter({ hasText: option })).toBeVisible()
}

test('an Admin creates a cleaning status with a custom sort order, edits it, and sees the order column', async ({
  page,
}) => {
  const stamp = Date.now()
  const name = `E2E Status ${stamp}`
  const nameInput = page.getByRole('textbox', { name: /^\*?\s*Name$/ })
  const orderInput = page.getByRole('spinbutton', { name: /^\*?\s*Order$/ })

  // Create
  await gotoCreate(page)
  await nameInput.fill(name)
  await pickOption(page, 'Color', 'Lime')
  await orderInput.fill('5')
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page).toHaveURL(/\/cleaning-statuses/)

  // Verify the new row appears with the sort order
  await gotoList(page)
  const row = page.getByRole('row', { name: name })
  await expect(row.getByRole('cell', { name: '5', exact: true })).toBeVisible()

  // Edit: change sort order
  await row.getByRole('button', { name: 'edit' }).click()
  await page.waitForLoadState('networkidle')
  await expect(nameInput).toHaveValue(name)
  await orderInput.fill('99')
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page).toHaveURL(/\/cleaning-statuses/)

  // Verify the updated sort order
  await gotoList(page)
  const editedRow = page.getByRole('row', { name: name })
  await expect(editedRow.getByRole('cell', { name: '99', exact: true })).toBeVisible()
})

test('sort order column is visible and table sorts by it by default', async ({ page }) => {
  await gotoList(page)

  // The table should show the Order column (label "Order" for the sort_order field)
  await expect(page.getByRole('columnheader', { name: 'Order' })).toBeVisible()

  // Default sort should be by sort_order ascending (Booked=1 first, Done=4 last)
  // The first row's first cell is the sort_order (1), second cell is the name 'Booked'
  const firstStatusNameCell = page.locator('tbody tr.ant-table-row').first().locator('td').nth(1)
  await expect(firstStatusNameCell).toContainText('Booked')
})

test('Reorder shows Save and Cancel, and Cancel restores the saved order', async ({ page }) => {
  await gotoList(page)
  const names = page.locator('tbody tr.ant-table-row td:nth-child(2)')
  // The table renders after the network is idle, so wait for a second row before reading them.
  await expect(names.nth(1)).toBeVisible()
  const before = await names.allTextContents()
  expect(before.length).toBeGreaterThan(1)

  await page.getByRole('button', { name: /reorder/i }).click()
  await expect(page.getByRole('button', { name: /save/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /^(close )?cancel$/i })).toBeVisible()

  // Keyboard drag: focus the first row, lift it, move it down one slot and drop it.
  const firstRow = page.locator('tbody tr.ant-table-row').first()
  await firstRow.focus()
  // dnd-kit attaches its key listeners on the next tick, so pause between presses.
  await page.keyboard.press('Space')
  await page.waitForTimeout(300)
  await page.keyboard.press('ArrowDown')
  await page.waitForTimeout(300)
  await page.keyboard.press('Space')
  await expect(names.first()).not.toHaveText(before[0] ?? '')

  await page.getByRole('button', { name: /^(close )?cancel$/i }).click()
  await expect(page.getByRole('button', { name: /reorder/i })).toBeVisible()
  expect(await names.allTextContents()).toEqual(before)
})
