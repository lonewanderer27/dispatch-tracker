import { test, expect, type Page } from '@playwright/test'
import { AUTH, listWhere } from './constants'

test.use({ storageState: AUTH.admin })

// antd marks required fields with a leading "*" in the accessible name, e.g. "* Name".
function textField(page: Page, label: string) {
  return page.getByRole('textbox', { name: new RegExp(`^\\* ?${label}$`) })
}

async function pickOption(page: Page, field: string, option: string) {
  const combobox = page.getByRole('combobox', { name: field })
  await combobox.click()
  // Lists with many rows (the seed has hundreds of clients) only load ten options, so search first.
  await combobox.fill(option)
  await page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
    .getByText(option, { exact: true })
    .click()
  await expect(page.locator('.ant-select-selection-item').filter({ hasText: option })).toBeVisible()
}

test('an Admin creates and edits a client and its contact, then deletes the client', async ({
  page,
}) => {
  test.setTimeout(60_000)
  // Unique per run, so reruns never collide with rows left by an earlier run.
  const stamp = Date.now()
  const client = `E2E Client ${stamp}`
  const edited = `${client} Renamed`
  const last = `Person${stamp}`
  const lastEdited = `Persona${stamp}`

  // Client: create, then rename.
  await page.goto('/clients/create')
  await pickOption(page, 'Company', 'The Tidy Team')
  await textField(page, 'Name').fill(client)
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page).toHaveURL(/\/clients/)
  await page.goto(listWhere('clients', 'name', client))
  await page.getByRole('row', { name: client }).getByRole('button', { name: 'edit' }).click()
  // Wait for the record to load first, or the loaded value overwrites the typed one.
  await expect(textField(page, 'Name')).toHaveValue(client)
  await textField(page, 'Name').fill(edited)
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page).toHaveURL(/\/clients/)
  await page.goto(listWhere('clients', 'name', edited))
  await expect(page.getByRole('cell', { name: edited, exact: true })).toBeVisible()

  // Contact: create for the client, check the number is kept as entered, then rename it.
  await page.goto('/contacts/create')
  await pickOption(page, 'Client', edited)
  await textField(page, 'First name').fill('Test')
  await textField(page, 'Last name').fill(last)
  await textField(page, 'Contact number').fill('0412 345 678')
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page).toHaveURL(/\/contacts/)
  await page.goto(listWhere('contacts', 'last_name', last))
  const contact = page.getByRole('row', { name: `Test ${last}` })
  await expect(contact.getByRole('cell', { name: '0412 345 678', exact: true })).toBeVisible()
  await contact.getByRole('button', { name: 'edit' }).click()
  await expect(textField(page, 'Last name')).toHaveValue(last)
  await textField(page, 'Last name').fill(lastEdited)
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page).toHaveURL(/\/contacts/)
  await page.goto(listWhere('contacts', 'last_name', lastEdited))
  await expect(page.getByRole('row', { name: `Test ${lastEdited}` })).toBeVisible()

  // Delete the client: its contacts go with it.
  await page.goto(listWhere('clients', 'name', edited))
  await page.getByRole('row', { name: edited }).getByRole('button', { name: 'delete' }).click()
  await page.getByRole('tooltip').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('cell', { name: edited, exact: true })).toHaveCount(0)
  await page.goto(listWhere('contacts', 'last_name', lastEdited))
  await expect(page.locator('.ant-empty-description')).toHaveText('No data')
})
