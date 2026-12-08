import { test, expect, type Page } from '@playwright/test'
import { AUTH } from './constants'

test.use({ storageState: AUTH.admin })

// antd marks required fields with a leading "*" in the accessible name, e.g. "* Name".
function textField(page: Page, label: string) {
  return page.getByRole('textbox', { name: new RegExp(`^\\* ?${label}$`) })
}

async function pickOption(page: Page, field: string, option: string) {
  const combobox = page.getByRole('combobox', { name: field })
  await combobox.click()
  // Lists with many rows only load ten options, so search first.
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
  await page.getByRole('checkbox', { name: 'Add a contact now' }).check()
  await textField(page, 'First name').fill('Test')
  await textField(page, 'Last name').fill(last)
  await textField(page, 'Contact number').fill('0412 345 678')
  await page.getByRole('button', { name: /save/i }).click()
  // The list URL, not /clients/create: wait for the save to finish before the next step navigates.
  await expect(page).toHaveURL(/\/clients(\?|$)/)
  await page.goto(`/clients?q=${encodeURIComponent(client)}`)
  await page.getByRole('row', { name: client }).getByRole('button', { name: 'edit' }).click()
  // Wait for the record to load first, or the loaded value overwrites the typed one.
  await expect(textField(page, 'Name')).toHaveValue(client)
  await textField(page, 'Name').fill(edited)
  await page.getByRole('button', { name: /save/i }).click()
  // The list URL, not /clients/create: wait for the save to finish before the next step navigates.
  await expect(page).toHaveURL(/\/clients(\?|$)/)
  await page.goto(`/clients?q=${encodeURIComponent(edited)}`)
  await expect(page.getByRole('cell', { name: edited, exact: true })).toBeVisible()

  // Contact: the one made with the client is on its Edit page. Rename it, then add a second one.
  await page.goto(`/clients?q=${encodeURIComponent(edited)}`)
  await page.getByRole('row', { name: edited }).getByRole('button', { name: 'edit' }).click()
  await expect(textField(page, 'Last name')).toHaveValue(last)
  await textField(page, 'Last name').fill(lastEdited)
  await page.getByRole('button', { name: 'Update', exact: true }).click()
  await expect(page.getByText('Contact updated')).toBeVisible()
  await page.getByRole('button', { name: 'Add contact' }).click()
  // Wait for the blank form first, or the reset that follows the click clears the typed name.
  await expect(textField(page, 'First name')).toHaveValue('')
  await textField(page, 'First name').fill('Extra')
  await textField(page, 'Last name').fill(last)
  await textField(page, 'Contact number').fill('0400 000 000')
  await page.getByRole('button', { name: 'Create contact' }).click()
  await expect(page.getByText('Contact added')).toBeVisible()

  // The Clients list shows both contacts: names, and numbers as entered.
  await page.goto(`/clients?q=${encodeURIComponent(edited)}`)
  const row = page.getByRole('row', { name: edited })
  await expect(row).toContainText(`Test ${lastEdited}`)
  await expect(row).toContainText('0412 345 678')
  await expect(row).toContainText(`Extra ${last}`)
  await expect(row).toContainText('0400 000 000')

  // The list search finds the client by a contact's last name.
  await page.goto('/clients')
  await page.getByRole('textbox', { name: 'Search clients or contacts' }).fill(lastEdited)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('cell', { name: edited, exact: true })).toBeVisible()

  // Delete the client.
  await page.goto(`/clients?q=${encodeURIComponent(edited)}`)
  await page.getByRole('row', { name: edited }).getByRole('button', { name: 'delete' }).click()
  await page.getByRole('tooltip').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('cell', { name: edited, exact: true })).toHaveCount(0)
})
