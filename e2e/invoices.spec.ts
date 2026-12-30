import { test, expect, type Page } from '@playwright/test'
import { AUTH } from './constants'

test.use({ storageState: AUTH.admin })

async function pickClient(page: Page, name: string) {
  const combobox = page.getByRole('combobox', { name: 'Client' })
  await combobox.click()
  await combobox.fill(name)
  await page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
    .getByText(name, { exact: true })
    .click()
}

async function pickBilledCompany(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Company' }).click()
  await page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
    .getByText(name, { exact: true })
    .click()
}

test('an Admin previews client and Maids in Pink templates, saves a Maids in Pink draft, and voids it', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const description = `E2E Template Check ${Date.now()}`

  await page.goto('/invoices/create')
  await expect(
    page.locator('.ant-select-selection-item', { hasText: 'The Tidy Team' }),
  ).toBeVisible()

  // 1. Client billing uses the default Tidy Team client template (TTC - Invoice look) with Qty only; Style dropdown is hidden when no other template exists.
  await pickClient(page, 'Sam Newbie')
  await expect(page.getByRole('combobox', { name: 'Style' })).toBeHidden()
  await page.getByLabel('Item 1 description').fill(description)
  await page.getByLabel('Item 1 unit price').fill('150')

  const preview = page.frameLocator('iframe[title="Invoice preview"]')
  await expect(preview.getByText('The Tidy Team', { exact: true })).toBeVisible()
  await expect(preview.locator('body')).toContainText('Dally Summers')
  await expect(preview.locator('body')).toContainText('Sam Newbie')
  await expect(preview.locator('body')).toContainText('Item Description')
  await expect(preview.locator('body')).toContainText('Qty')
  await expect(preview.locator('body')).not.toContainText('Total Manpower Hours')
  await expect(preview.locator('body')).toContainText('Business No.: 750172363')
  await expect(preview.locator('body')).not.toContainText('Payment Terms')
  await expect(preview.locator('body')).not.toContainText('TOTAL DUE')

  // 1b. User can toggle Columns to Qty & Hours and back to Qty.
  await page.getByLabel('Columns:').getByText('Qty & Hours', { exact: true }).click()
  await page.getByLabel('Item 1 hours').fill('3')
  await expect(preview.locator('body')).toContainText('Qty')
  await expect(preview.locator('body')).toContainText('Hours')
  await expect(preview.locator('body')).toContainText('Total Manpower Hours')
  await page.getByLabel('Columns:').getByText('Qty', { exact: true }).click()
  await expect(preview.locator('body')).not.toContainText('Total Manpower Hours')

  // 2. Switching to Maids in Pink selects its company_billed_to_id template (Hours only) and clears default notes/terms.
  await page.getByText('Company', { exact: true }).click()
  await pickBilledCompany(page, 'Maids in Pink')
  await expect(page.getByRole('combobox', { name: 'Style' })).toBeHidden()
  await page.getByLabel('Item 1 hours').fill('5')
  await expect(page.getByLabel('Notes')).toHaveValue('')
  await expect(page.getByLabel('Terms and conditions')).toHaveValue('')

  await expect(preview.locator('body')).toContainText('The Tidy Team')
  await expect(preview.locator('body')).not.toContainText('Dally Summers')
  await expect(preview.locator('body')).toContainText('Maids in Pink')
  await expect(preview.locator('body')).toContainText('Date / Customer')
  await expect(preview.locator('body')).toContainText('Service Address')
  await expect(preview.locator('body')).toContainText('Hours')
  await expect(preview.locator('body')).not.toContainText('Qty')
  await expect(preview.locator('body')).toContainText('Total Manpower Hours')
  await expect(preview.locator('body')).toContainText('Payment Terms')
  await expect(preview.locator('body')).toContainText(
    'Please reference invoice Assigned on save with payment.',
  )
  await expect(preview.locator('body')).toContainText('Thank you for your business!')
  await expect(preview.locator('body')).toContainText('regular-cleaning partner rate of $30.00')
  await expect(preview.locator('body')).toContainText('TOTAL DUE')

  // 3. Switching back to Client restores the default client template and default notes/terms.
  await page.getByText('Client', { exact: true }).click()
  await expect(page.getByLabel('Notes')).toHaveValue(/Business No\.: 750172363/)
  await expect(preview.locator('body')).toContainText('Sam Newbie')
  await expect(preview.locator('body')).toContainText('Business No.: 750172363')
  await expect(preview.locator('body')).not.toContainText('TOTAL DUE')

  // 4. Switch back to Maids in Pink, add customer, service address, hours and optional tip, save as draft, verify InvoiceShow, then void.
  await page.getByText('Company', { exact: true }).click()
  await page.getByLabel('Item 1 customer').fill('Wren Whitcombe')
  await page.getByLabel('Item 1 service address').fill('42 Oak Ave, Edmonton, AB')
  await page.getByLabel('Item 1 hours').fill('5')
  await page.getByLabel('Tip').fill('20')
  await expect(preview.locator('body')).toContainText('Wren Whitcombe')
  await expect(preview.locator('body')).toContainText('42 Oak Ave, Edmonton, AB')
  await expect(preview.locator('body')).toContainText('Total Manpower Hours')
  await expect(preview.locator('body')).toContainText('Tip')
  await expect(preview.locator('body')).toContainText('$20.00')
  await expect(preview.locator('body')).toContainText('TOTAL DUE')
  await page.getByRole('button', { name: 'Save as draft' }).click()
  await expect(page).toHaveURL(/\/invoices(\?|$)/)

  const draftRow = page.getByRole('row', { name: /Maids in Pink.*Draft/ }).first()
  await draftRow.getByRole('button', { name: 'View' }).click()
  await expect(page).toHaveURL(/\/invoices\/show\//)

  await expect(page.getByText('Template default')).toHaveCount(2)
  const savedFrame = page.frameLocator('iframe[title="Invoice"]')
  await expect(savedFrame.locator('body')).toContainText('Wren Whitcombe')
  await expect(savedFrame.locator('body')).toContainText('42 Oak Ave, Edmonton, AB')
  await expect(savedFrame.locator('body')).toContainText('Date / Customer')
  await expect(savedFrame.locator('body')).toContainText('Total Manpower Hours')
  await expect(savedFrame.locator('body')).toContainText('Payment Terms')
  await expect(savedFrame.locator('body')).toContainText('Please reference invoice TT-')
  await expect(savedFrame.locator('body')).toContainText('Thank you for your business!')

  await page.getByRole('button', { name: 'Void' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Void invoice' }).click()
  await expect(page.getByText('Void', { exact: true })).toBeVisible()
})

test('an Admin records a partial payment and then settles an invoice in full', async ({ page }) => {
  test.setTimeout(60_000)

  await page.goto('/invoices/create')
  await pickClient(page, 'Sam Newbie')
  await page.getByLabel('Item 1 description').fill(`Partial Pay E2E ${Date.now()}`)
  await page.getByLabel('Item 1 unit price').fill('100')
  await page.getByRole('button', { name: /Save$/ }).click()
  await expect(page).toHaveURL(/\/invoices\/show\//)

  // 1. Record a partial payment ($52.50 of $105.00 = 50% downpayment).
  await page.getByRole('button', { name: 'Record payment' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Partial payment').click()
  await dialog.getByRole('button', { name: /50%/ }).click()
  await dialog.getByLabel('Reference').fill('DEP-E2E')
  await dialog.getByLabel('Note').fill('Deposit via e-transfer')
  await dialog.getByRole('button', { name: 'Record partial payment' }).click()
  await expect(dialog).toBeHidden()

  await expect(page.getByText('50% Downpayment')).toBeVisible()
  await expect(page.locator('.ant-tag', { hasText: 'Partially Paid' })).toBeVisible()
  await expect(page.locator('.ant-steps-item-title', { hasText: 'Partially Paid' })).toBeVisible()
  await expect(page.getByText('DEP-E2E')).toBeVisible()
  await expect(page.getByText('Deposit via e-transfer')).toBeVisible()

  // 2. Settle remaining balance via Mark as fully paid.
  await page.getByRole('button', { name: 'Mark paid' }).click()
  await page.getByRole('dialog').getByLabel('Reference').fill('BAL-E2E')
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as fully paid' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await expect(page.locator('.ant-tag', { hasText: 'Fully Paid' })).toBeVisible()
  await expect(page.locator('.ant-steps-item-title', { hasText: 'Fully Paid' })).toBeVisible()
  await expect(page.getByText('BAL-E2E')).toBeVisible()

  // 3. Clean up: unmark paid and void so seeded data stays clean.
  await page.getByRole('button', { name: 'Unmark paid' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Unmark paid' }).click()
  await expect(page.getByText('No payments recorded yet')).toBeVisible()

  await page.getByRole('button', { name: 'Void' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Void invoice' }).click()
  await expect(page.getByText('Void', { exact: true })).toBeVisible()
})
