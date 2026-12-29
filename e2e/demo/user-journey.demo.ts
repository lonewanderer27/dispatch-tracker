import { expect, test, type Browser, type Page } from '@playwright/test'
import { waitForAuthEmail } from '../mailbox'
import { field, humanClick, humanType, pause, pickNthOption, pickOption, showCursor } from './human'

// A slow, human-paced walk through the app, recorded to video (see playwright.demo.config.ts).
// Local stack only: it needs Mailpit for the confirmation email and the seeded Super Admin.
// Run: pnpm db:start, then pnpm demo. The video lands in e2e/demo/output/.

const stamp = String(Date.now()).slice(-6)
const EMAIL = `demo-${stamp}@example.com`
const PASSWORD = 'a-long-password-123'
// Real-sounding Canadian names; one is picked per run. `pnpm db:reset` clears earlier runs' clients.
const NAMES = [
  ['Priya', 'Sandhu'],
  ['Olena', 'Kowalchuk'],
  ['Hannah', 'MacDonald'],
  ['Wei', 'Chen'],
  ['Dylan', 'Cardinal'],
  ['Liam', 'Gauthier'],
]
const [FIRST, LAST] = NAMES[Number(stamp) % NAMES.length]
const CLIENT = `${FIRST} ${LAST}`

async function signIn(page: Page, email: string, password: string) {
  await humanType(page, page.getByLabel('Email', { exact: true }), email)
  await humanType(page, page.getByLabel('Password', { exact: true }), password)
  await humanClick(page, page.getByRole('button', { name: /sign in/i }))
}

// Off camera: a Super Admin gives the new user a role. Sign-up never grants one.
async function grantAdminRole(browser: Browser) {
  const context = await browser.newContext()
  const admin = await context.newPage()
  await admin.goto('/login')
  await admin.getByLabel('Email', { exact: true }).fill('superadmin@example.com')
  await admin.getByLabel('Password', { exact: true }).fill('superadmin-password-123')
  await admin.getByRole('button', { name: /sign in/i }).click()
  await expect(admin.getByText('Invoiced revenue')).toBeVisible({ timeout: 15_000 })
  await admin.goto('/users')
  const row = admin.locator('tbody tr.ant-table-row').filter({ hasText: 'No role' }).last()
  await row.getByRole('link').click()
  await admin.getByLabel('Role', { exact: true }).click()
  await admin
    .locator('.ant-select-item-option')
    .filter({ hasText: /^Admin$/ })
    .click()
  await admin.getByRole('button', { name: /save/i }).click()
  await expect(admin).toHaveURL(/\/users(\?|$)/)
  await context.close()
}

test('sign up, create a job, set preferred cleaners, edit and sort', async ({ page, browser }) => {
  await showCursor(page)

  await test.step('sign up', async () => {
    await page.goto('/register')
    await pause(page, 1200)
    await humanType(page, page.getByLabel('Email', { exact: true }), EMAIL)
    await humanType(page, page.getByLabel('Password', { exact: true }), PASSWORD)
    await humanClick(page, page.getByRole('button', { name: /sign up|register/i }))
    await expect(page.getByText('Check your email to confirm your account')).toBeVisible()
    await pause(page, 1500)
  })

  await test.step('confirm the email', async () => {
    const mail = await waitForAuthEmail(EMAIL, 'confirm')
    await page.goto(mail.link)
    await expect(page.getByText('Your account has no access yet')).toBeVisible()
    await pause(page, 2000)
  })

  await grantAdminRole(browser)

  await test.step('log in', async () => {
    await humanClick(page, page.getByRole('button', { name: 'Sign out' }))
    await expect(page).toHaveURL(/\/login$/)
    await signIn(page, EMAIL, PASSWORD)
    await expect(page.getByText('Invoiced revenue')).toBeVisible({ timeout: 15_000 })
    await pause(page, 1500)
  })

  await test.step('create a cleaning job for a new client', async () => {
    await humanClick(page, page.getByRole('link', { name: 'Cleaning Jobs' }))
    await humanClick(page, page.getByRole('button', { name: /create/i }))
    await expect(page.getByText('Create cleaning job').first()).toBeVisible()

    // When and what
    await pickNthOption(page, page.getByLabel('Company', { exact: true }), 0)
    // Date and time with the picker's buttons. Typing a date is not supported yet (see the notes).
    await humanClick(page, page.getByLabel('Date and time', { exact: true }))
    const picker = page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)')
    await humanClick(
      page,
      picker.locator('.ant-picker-cell-in-view .ant-picker-cell-inner').getByText(/^15$/),
    )
    const columns = picker.locator('.ant-picker-time-panel-column')
    await humanClick(page, columns.nth(0).getByText(/^10$/))
    await humanClick(page, columns.nth(1).getByText(/^00$/))
    await humanClick(page, columns.nth(2).getByText(/^AM$/))
    await humanClick(page, picker.getByRole('button', { name: 'OK' }))
    await pause(page)
    await pickNthOption(page, page.getByLabel('Cleaning type', { exact: true }), 0)
    await page.keyboard.press('Escape')

    // New client: type a name nobody has, then enroll it from the dropdown footer.
    await humanType(page, page.getByLabel('Client', { exact: true }), CLIENT)
    await pause(page, 1000)
    await humanClick(page, page.getByRole('button', { name: 'New client' }))
    await humanType(page, page.getByLabel('Contact number', { exact: true }), '(780) 555-0142')

    // New property, then preview it on Google Maps.
    await pickNthOption(page, page.getByLabel('Property type', { exact: true }), 0)
    await humanType(page, page.getByLabel('Square feet', { exact: true }), '1450')
    await humanType(page, page.getByLabel('Address line 1', { exact: true }), '11237 76 Avenue NW')
    await humanType(page, page.getByLabel('City', { exact: true }), 'Edmonton')
    await humanType(page, page.getByLabel('Province / state', { exact: true }), 'AB')
    await humanType(page, page.getByLabel('Postal code', { exact: true }), 'T6G 0K1')
    await humanType(page, page.getByLabel('Country code', { exact: true }), 'CA')
    const popupPromise = page.waitForEvent('popup')
    await humanClick(page, page.getByRole('button', { name: 'Preview in Google Maps' }))
    const maps = await popupPromise
    await pause(page, 3000)
    await maps.close()
    await humanType(
      page,
      page.getByLabel('Parking instructions', { exact: true }),
      'Street parking on 76 Avenue, plug in the block heater in winter',
    )

    // Job details
    await humanType(page, page.getByLabel('Estimated hours', { exact: true }), '4')
    await humanType(page, page.getByLabel('Rate (CAD)', { exact: true }), '400')
    await humanType(
      page,
      page.getByLabel('Notes', { exact: true }),
      'Please take off shoes at the door. Focus on the kitchen and the windows.',
    )
    await pause(page, 1200)

    await humanClick(page, page.getByRole('button', { name: 'Save' }))
    await expect(page.getByText('Cleaning job created')).toBeVisible()
    await expect(page).toHaveURL(/\/cleaning-jobs$/)
    await pause(page, 2000)
  })

  await test.step('view the client and assign preferred cleaners', async () => {
    await humanClick(page, page.getByRole('link', { name: 'Clients' }))
    await expect(page).toHaveURL(/\/clients/)
    const search = page
      .getByRole('searchbox')
      .or(page.getByPlaceholder(/search/i))
      .first()
    await humanType(page, search, LAST)
    await page.keyboard.press('Enter')
    const row = page.locator('tbody tr.ant-table-row').filter({ hasText: LAST })
    await expect(row).toBeVisible()
    await pause(page, 1000)
    await humanClick(page, row.getByRole('link').last())
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue(CLIENT)
    await pause(page, 1500)

    const preferred = field(page, 'Preferred cleaners').locator('.ant-select').first()
    await pickNthOption(page, preferred, 0)
    await pickNthOption(page, preferred, 1)
    await page.keyboard.press('Escape')
    await pause(page, 1200)
    await humanClick(page, page.getByRole('button', { name: 'Save' }))
    await expect(page).toHaveURL(/\/clients(\?|$)/)
    await pause(page, 1500)
  })

  await test.step('quick edit: change the status and the cleaning type', async () => {
    await humanClick(page, page.getByRole('link', { name: 'Cleaning Jobs' }))
    const row = page.locator('tbody tr.ant-table-row').filter({ hasText: LAST })
    await expect(row).toBeVisible()
    await pause(page, 1000)
    await humanClick(page, row.locator('a[href*="/edit/"]'))
    await expect(page.getByLabel('Status', { exact: true })).toBeVisible()
    await pause(page, 1200)

    await pickOption(page, page.getByLabel('Status', { exact: true }), 'Confirmed')
    // Add a second cleaning type to the job.
    await pickNthOption(page, page.getByLabel('Cleaning type', { exact: true }), 1)
    await page.keyboard.press('Escape')
    await pause(page, 1200)
    await humanClick(page, page.getByRole('button', { name: 'Save' }))
    await expect(page.getByText('Cleaning job saved')).toBeVisible()
    await pause(page, 1500)
  })

  await test.step('sort the list by cleaning type and by status', async () => {
    for (const column of ['Cleaning Type', 'Status']) {
      const header = page.getByRole('columnheader', { name: column })
      await humanClick(page, header)
      await expect(header).toHaveAttribute('aria-sort', 'ascending')
      await pause(page, 1800)
      await humanClick(page, header)
      await expect(header).toHaveAttribute('aria-sort', 'descending')
      await pause(page, 1800)
    }
    await pause(page, 2000)
  })
})
