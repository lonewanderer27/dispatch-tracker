# T3C-NNN Trim the Playwright suite to the journeys only it can prove

> **Seed file names changed on 2026-12-03.** The seeds are now one file per table, numbered in load order, and `config.jsonc` lists them. Mapping from the old names used below: `02_reference_data.sql` is now `02_companies.sql`, `03_cleaning_types.sql`, `04_cleaning_statuses.sql`, `05_property_types.sql`, `06_areas.sql` and `07_items.sql`; `03_roster.sql` is now `08_clients.sql`, `09_contacts.sql`, `10_cleaners.sql` and `11_company_cleaners.sql`; `04_cleaning_jobs.sql` is now `12_properties.sql` to `16_cleaning_feedbacks.sql` (its clients and contacts moved to `08` and `09`); `05_cleaning_job_areas_items.sql` is now `17_cleaning_job_areas.sql` and `18_cleaning_job_items.sql`; `06_preferred_cleaners.sql` is now `19_preferred_cleaners.sql`. Where a step says to add rows to `02_reference_data.sql`, add them to the file for that table, or to a new file numbered after the tables it references and registered in `config.jsonc`. The body below is unchanged from when the plan was written.

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Stage explicit paths only. Every new file below is given in full: copy it exactly.

## Why

`pnpm test:e2e` takes about 58 s locally (and about twice that in CI) for 20 tests. Three causes:

1. Most of the tests re-check what the vitest and pgTAP suites already prove: column order, pill colours, sort arrows, filter chips, the empty state, the hover tooltip. A browser on the real stack adds nothing to those checks except time.
2. Every test except two signs in through the login form, about 1 s each.
3. `workers: 1` and `fullyParallel: false` run everything in series, and three tests load the clients list with `pageSize=1000` (5 to 14 s each) just to find one row.

The goal: keep only the e2e tests that prove something the other suites cannot (sign-in and roles, writes that persist through RLS, data that crosses features, the edge function), sign in once per role, find rows with a URL filter, and run in parallel.

A draft of this exact suite was run on 2026-11-28 against the local stack: **12 passed, 33 s on 1 worker, 21 s on 4 workers** (twice, no flakes). The current suite took 58 s on the same machine.

## Facts (verified 2026-11-28)

1. Branch `main`, clean apart from untracked plan files of other tickets. Last architecture doc is `docs/architecture/0009-Remove-Todos.md`, so the new one is `0010`.
2. `playwright.config.ts`:
   - line 1 `import { defineConfig, devices } from '@playwright/test'`
   - line 8 `  fullyParallel: false,`, line 9 `  workers: 1,`
   - line 24 `      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/user.json' },`
3. `e2e/constants.ts` is one line, `export const AUTH_FILE = 'e2e/.auth/user.json'`. Only `e2e/global.setup.ts` imports it (lines 3 and 15).
4. `e2e/` holds: `cleaning-jobs.spec.ts` (9 tests), `color-motifs.spec.ts` (3), `dispatch.spec.ts` (2), `edge-function.spec.ts` (1), `login.spec.ts` (1), `signup-no-role.spec.ts` (1), `users.spec.ts` (2), `global.setup.ts` (1 setup test), `stub-exchange-server.ts`, `constants.ts`. Baseline run: `20 passed`.
5. `.gitignore` line 40 ignores `e2e/.auth`, so the new saved sessions are never committed.
6. Seeded accounts (`supabase/seeds/01_users.sql`): `user@example.com` / `user-password-123` (User, profile id `22222222-2222-2222-2222-222222222222`, display name `Local User`), `admin@example.com` / `admin-password-123`, `superadmin@example.com` / `superadmin-password-123`. The seeded Deep cleaning type is `purple` (`supabase/seeds/02_reference_data.sql` line 16). The seeded user's time zone is `America/Edmonton`.
7. `ClientList.tsx` and `ContactList.tsx` call `useTable({ syncWithLocation: true, ... })`, so Refine reads `filters[0][field]`, `filters[0][operator]`, `filters[0][value]` from the URL and asks the database for the matching rows only. Verified in the draft run: `/clients?filters[0][field]=name&filters[0][operator]=eq&filters[0][value]=...` shows the one client. `clients` has no `created_at`, so a sort cannot be used instead.
8. A Refine antd table with no rows shows `<div class="ant-empty-description">No data</div>`. `getByText('No data')` matches two elements (the svg `<title>` too), so the spec uses `.ant-empty-description`.
9. ESLint already covers `e2e/**/*.ts` with type checking off (`eslint.config.js` line 96). `tsc -b` does not include `e2e/` (`tsconfig.app.json` includes `src` only). `pnpm exec prettier --check README.md AGENTS.md playwright.config.ts e2e` passes today.
10. Where every removed e2e check is already covered:

| Removed e2e test | Covered by |
| --- | --- |
| cleaning-jobs: every column, newest first, ten to a page | `CleaningJobList.test.tsx` "shows every column, in order", "asks for the newest jobs first ..."; ten rows and the pager stay in the new status test |
| cleaning-jobs: pills in their seeded colours | `CleaningJobList.test.tsx` "shows Company, Status and each Cleaning Type as a pill in its colour"; the DB colour reaching the page stays in `color-motifs.spec.ts` |
| cleaning-jobs: date range, cleaning type, feedback filters | `CleaningJobFilterBar.test.tsx`, `api.test.ts` "sends the chosen filters ...", `get_cleaning_jobs.test.sql` (type, feedback), `get_cleaning_jobs_date_range.test.sql` |
| cleaning-jobs: empty state and a way back | `CleaningJobList.test.tsx` "filters by a date range and shows the empty state with a way back" |
| cleaning-jobs: assignee first name, full name on hover | `CleaningJobList.test.tsx` "shows only the first name of a cleaner and the full name on hover" |
| cleaning-jobs: Scheduled Date flips; third click returns to newest first | `CleaningJobList.test.tsx` "flips the Scheduled Date order ...", "returns to newest first ...", "does not offer sorting on feedback"; `get_cleaning_jobs.test.sql` sort cases |
| color-motifs: a User sees the colour but cannot edit | edit disabled: new `access.spec.ts`; colour: `ColorMotifSelect.test.tsx`, `CleaningJobList.test.tsx` |
| color-motifs: Clients and Company cleaners pills | `ClientList.test.tsx`, `CompanyCleanerList.test.tsx`, `CompanyTag.test.tsx` |
| dispatch: User sees Clients and Contacts read-only | new `access.spec.ts` |
| users: Users menu hidden for a User, `/users` redirects | new `access.spec.ts` |
| login.spec, signup-no-role.spec | moved unchanged into new `auth.spec.ts` |

## Decisions already made (do not reopen)

- **What stays in e2e**: a test stays only if it needs the real browser on the real stack. The final suite is 9 tests plus 3 setup sign-ins:
  - `auth.spec.ts`: signed-out redirect; a sign-up gets no role.
  - `access.spec.ts`: one User journey (no Users link, `/users` redirects, Create and Edit disabled).
  - `users.spec.ts`: a Super Admin renames a user.
  - `clients.spec.ts` (replaces `dispatch.spec.ts`): an Admin creates and edits a client and a contact, then deletes the client and its contact goes with it (the cascade, instead of deleting the contact by hand).
  - `cleaning-jobs.spec.ts`: real jobs load and the status filter narrows them on the server; the time zone choice persists.
  - `color-motifs.spec.ts`: an Admin's colour change reaches the jobs list.
  - `edge-function.spec.ts`: unchanged.
- **Sign in once per role**: `global.setup.ts` signs in User, Admin and Super Admin through the form and saves `e2e/.auth/user.json`, `admin.json`, `super-admin.json`. Specs pick one with `test.use({ storageState: AUTH.<role> })`; the project default stays the User. The login form is still exercised by the setup.
- **Find rows by URL filter**, never `pageSize=1000`: `listWhere(resource, field, value)` in `e2e/constants.ts`.
- **Parallel**: `fullyParallel: true`, `workers: 4` locally and in CI. Shared seeded data is safe because each test that changes it (Deep's colour, the User's time zone, the User's display name) restores it in `finally`, and no other test asserts that value. `retries: process.env.CI ? 1 : 0` stays.
- The convention goes into `AGENTS.md` and `docs/architecture/0010-E2E-Test-Scope.md` so new features do not grow the suite back.
- Open question (does not block): CI could also cache `~/.cache/ms-playwright` and replace `sleep 10` in `.github/workflows/ci.yml` with a readiness poll. Not part of this plan.
- Open question (does not block): if CI shows flakes at 4 workers, drop to `workers: process.env.CI ? 2 : 4`. The draft run showed 2 workers is barely faster than 1, so 4 is the default.

## Out of scope

- Any change under `src/`, `supabase/` or `.github/`.
- New vitest or pgTAP tests (the map in Fact 10 shows none are missing).
- `e2e/edge-function.spec.ts` and `e2e/stub-exchange-server.ts` (unchanged).
- Switching the web server from `pnpm dev` to a production build.

## Steps

### Phase 1: sign in once per role

#### Step 0: baseline

Make sure the local stack, the exchange stub and the functions server are up (as in the README), and the seed is untouched.

```bash
supabase status >/dev/null && echo stack-up
docker ps --format '{{.Names}}' | grep -x exchange-stub
git switch -c feat/T3C-NNN-Lean-E2E-Suite
pnpm exec playwright test --reporter=dot
```

**Expect:** `stack-up`, `exchange-stub`, `Switched to a new branch 'feat/T3C-NNN-Lean-E2E-Suite'`, then `20 passed`. If a test fails because seeded data was left changed by an earlier run, run `pnpm db:reset` once and repeat; if it still fails, stop and report.

#### Step 1: saved sessions for every role

Replace `e2e/constants.ts` with:

```ts
// Saved sign-ins, one per seeded role. Local seed only, see supabase/seeds/01_users.sql.
export const AUTH = {
  user: 'e2e/.auth/user.json',
  admin: 'e2e/.auth/admin.json',
  superAdmin: 'e2e/.auth/super-admin.json',
} as const

// A list page filtered on one column, e.g. /clients?filters[0][field]=name&... The lists use
// syncWithLocation, so Refine reads the filter from the URL and asks the database for that row
// only, instead of loading every seeded row.
export function listWhere(resource: string, field: string, value: string) {
  const query = new URLSearchParams({
    'filters[0][field]': field,
    'filters[0][operator]': 'eq',
    'filters[0][value]': value,
  })
  return `/${resource}?${query.toString()}`
}
```

Replace `e2e/global.setup.ts` with:

```ts
import { test as setup, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { AUTH } from './constants'

// Local seed only, see supabase/seeds/01_users.sql.
const ACCOUNTS = [
  { file: AUTH.user, email: 'user@example.com', password: 'user-password-123' },
  { file: AUTH.admin, email: 'admin@example.com', password: 'admin-password-123' },
  { file: AUTH.superAdmin, email: 'superadmin@example.com', password: 'superadmin-password-123' },
]

for (const { file, email, password } of ACCOUNTS) {
  setup(`sign in as ${email} and save the session`, async ({ page }) => {
    mkdirSync('e2e/.auth', { recursive: true })
    await page.goto('/login')
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: /sign in/i }).click()
    await expect(page.getByTestId('btn-invoke-edge')).toBeVisible()
    await page.context().storageState({ path: file })
  })
}
```

Edit `playwright.config.ts`:

- find `import { defineConfig, devices } from '@playwright/test'`
  replace with
  ```ts
  import { defineConfig, devices } from '@playwright/test'
  import { AUTH } from './e2e/constants'
  ```
- find `      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/user.json' },`
  replace with `      use: { ...devices['Desktop Chrome'], storageState: AUTH.user },`

**Gate:**

```bash
pnpm exec prettier --check playwright.config.ts e2e && pnpm lint && pnpm exec playwright test --reporter=dot
ls e2e/.auth
```

**Expect:** `All matched files use Prettier code style!`, lint exits 0, `22 passed` (the 20 old tests plus two more setup sign-ins), and `ls` lists `admin.json  super-admin.json  user.json`.

Commit 1 (see Conventional commits).

### Phase 2: keep only the journeys

#### Step 2: new and rewritten specs

Create `e2e/auth.spec.ts`:

```ts
import { expect, test } from '@playwright/test'

// Signed out. Signing in is covered by global.setup.ts, which signs in every seeded role.
test.use({ storageState: { cookies: [], origins: [] } })

test('a visitor is sent to /login', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible()
})

// Local only: supabase/config.jsonc has enable_confirmations = false, so a sign-up gets a session at once.
// The user it creates stays until `pnpm db:reset`.
test('someone who signs up has no role and sees only the notice', async ({ page }) => {
  const email = `signup-${String(Date.now())}@example.com`
  await page.goto('/register')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('a-long-password-123')
  await page.getByRole('button', { name: /sign up|register/i }).click()

  await expect(page.getByText('Your account has no access yet')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  // No page content: neither the dashboard buttons nor any list.
  await expect(page.getByTestId('btn-invoke-edge')).toHaveCount(0)
})
```

Create `e2e/access.spec.ts`:

```ts
import { expect, test } from '@playwright/test'

// Signed in as the seeded User (the project default, see playwright.config.ts).
test('a User can read but not change data, and cannot open Users', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('btn-invoke-edge')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0)
  await page.goto('/users')
  await expect(page).toHaveURL(/\/$/)

  await page.goto('/clients')
  await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
  await expect(page.getByRole('button', { name: /create/i })).toBeDisabled()

  await page.goto('/cleaning-types')
  await expect(
    page.getByRole('row', { name: 'Deep' }).getByRole('button', { name: 'edit' }),
  ).toBeDisabled()
})
```

Replace `e2e/users.spec.ts` with:

```ts
import { test, expect, type Page } from '@playwright/test'
import { AUTH } from './constants'

const USER_EDIT_URL = '/users/edit/22222222-2222-2222-2222-222222222222'

test.use({ storageState: AUTH.superAdmin })

async function renameUser(page: Page, name: string) {
  await page.goto(USER_EDIT_URL)
  const field = page.getByLabel('Display name')
  await expect(field).not.toHaveValue('')
  await field.fill(name)
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page.getByRole('cell', { name, exact: true })).toBeVisible()
}

test('a Super Admin sees Users and changes a display name', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Users' }).click()
  await expect(page.getByRole('cell', { name: 'Local User', exact: true })).toBeVisible()
  try {
    await renameUser(page, 'Local User (edited)')
  } finally {
    await renameUser(page, 'Local User') // leave the seeded user as we found it
  }
})
```

Create `e2e/clients.spec.ts`:

```ts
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
  await expect(page).toHaveURL(/\/clients$/)
  await page.goto(listWhere('clients', 'name', client))
  await page.getByRole('row', { name: client }).getByRole('button', { name: 'edit' }).click()
  // Wait for the record to load first, or the loaded value overwrites the typed one.
  await expect(textField(page, 'Name')).toHaveValue(client)
  await textField(page, 'Name').fill(edited)
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page).toHaveURL(/\/clients$/)
  await page.goto(listWhere('clients', 'name', edited))
  await expect(page.getByRole('cell', { name: edited, exact: true })).toBeVisible()

  // Contact: create for the client, check the number is kept as entered, then rename it.
  await page.goto('/contacts/create')
  await pickOption(page, 'Client', edited)
  await textField(page, 'First name').fill('Test')
  await textField(page, 'Last name').fill(last)
  await textField(page, 'Contact number').fill('0412 345 678')
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page).toHaveURL(/\/contacts$/)
  await page.goto(listWhere('contacts', 'last_name', last))
  const contact = page.getByRole('row', { name: `Test ${last}` })
  await expect(contact.getByRole('cell', { name: '0412 345 678', exact: true })).toBeVisible()
  await contact.getByRole('button', { name: 'edit' }).click()
  await expect(textField(page, 'Last name')).toHaveValue(last)
  await textField(page, 'Last name').fill(lastEdited)
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page).toHaveURL(/\/contacts$/)
  await page.goto(listWhere('contacts', 'last_name', lastEdited))
  await expect(page.getByRole('cell', { name: `Test ${lastEdited}` })).toBeVisible()

  // Delete the client: its contacts go with it.
  await page.goto(listWhere('clients', 'name', edited))
  await page.getByRole('row', { name: edited }).getByRole('button', { name: 'delete' }).click()
  await page.getByRole('tooltip').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('cell', { name: edited, exact: true })).toHaveCount(0)
  await page.goto(listWhere('contacts', 'last_name', lastEdited))
  await expect(page.locator('.ant-empty-description')).toHaveText('No data')
})
```

Replace `e2e/cleaning-jobs.spec.ts` with:

```ts
import { test, expect, type Page } from '@playwright/test'

// Signed in as the seeded User. Local seed only (supabase/seeds/04_cleaning_jobs.sql): hundreds of
// jobs from Aug to Dec 2026. Columns, pills, sorting and the filter bar are covered by the vitest
// tests next to src/features/cleaning-jobs/; these tests prove the page works on the real database.

function dataRows(page: Page) {
  return page.locator('tbody tr.ant-table-row')
}

async function openCleaningJobs(page: Page) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Cleaning Jobs' }).click()
  await expect(page.getByRole('columnheader', { name: 'Scheduled Date' })).toBeVisible()
  await expect(dataRows(page).first()).toBeVisible()
}

// Types into the zone select so the option is rendered (the list has hundreds of zones).
async function chooseZone(page: Page, zone: string) {
  const select = page.getByTestId('time-zone-select')
  // Click the select itself: the selected value sits on top of its search input.
  await select.click()
  await page.keyboard.type(zone)
  // The option text is also repeated in a hidden accessibility list, so target the visible option.
  await page
    .locator(
      '.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option-content',
    )
    .getByText(zone, { exact: true })
    .click()
}

test('lists the seeded jobs and filters them by status on the server', async ({ page }) => {
  await openCleaningJobs(page)
  await expect(dataRows(page)).toHaveCount(10)
  // Hundreds of jobs: the pager shows more than one page.
  await expect(page.locator('.ant-pagination-item').last()).not.toHaveText('1')

  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByRole('combobox', { name: 'Status' }).click()
  await page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
    .getByText('Done', { exact: true })
    .click()
  const filters = page.getByRole('group', { name: 'Active filters' })
  await expect(filters.getByText('Status: Done')).toBeVisible()
  // Every row that is left is Done (column 2 is Status).
  await expect(dataRows(page).first()).toBeVisible()
  const rows = await dataRows(page).count()
  for (let i = 0; i < rows; i++) {
    await expect(dataRows(page).nth(i).locator('td').nth(2)).toHaveText('Done')
  }

  await filters.getByRole('button', { name: 'Clear all' }).click()
  await expect(filters).toHaveCount(0)
  await expect(dataRows(page)).toHaveCount(10)
})

test('shows the schedule in the time zone the user chooses and remembers it', async ({ page }) => {
  await openCleaningJobs(page)

  const firstDate = () => dataRows(page).first().locator('td').nth(3)
  const select = page.getByTestId('time-zone-select')
  await expect(select).toContainText('America/Edmonton')
  const edmonton = await firstDate().textContent()

  try {
    await chooseZone(page, 'UTC')
    await expect(select).toContainText('UTC')
    await expect(firstDate()).not.toHaveText(edmonton ?? '')

    // The choice is saved on the profile, so it survives a reload.
    await page.reload()
    await expect(page.getByTestId('time-zone-select')).toContainText('UTC')
  } finally {
    // Put the seeded user back to the default so reruns start the same way.
    await chooseZone(page, 'America/Edmonton')
    await expect(page.getByTestId('time-zone-select')).toContainText('America/Edmonton')
  }
})
```

Replace `e2e/color-motifs.spec.ts` with:

```ts
import { test, expect, type Page } from '@playwright/test'
import { AUTH } from './constants'

// Local seed only (supabase/seeds/02_reference_data.sql): the Deep cleaning type is purple.
const TYPE = 'Deep'
const SEEDED_LABEL = 'Purple'
const SEEDED_CLASS = /ant-tag-purple/

test.use({ storageState: AUTH.admin })

// The visible dropdown (antd keeps closed ones in the page, hidden).
function openDropdown(page: Page) {
  return page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
}

// Opens the cleaning type's Edit page, picks a colour by its label and saves.
async function setTypeColor(page: Page, name: string, label: string) {
  await page.goto('/cleaning-types')
  await page.getByRole('row', { name }).getByRole('button', { name: 'edit' }).click()
  // Wait for the record to load first, or the loaded value overwrites the picked one.
  await expect(page.getByRole('textbox', { name: /Name$/ })).toHaveValue(name)
  // Click the select itself: the chosen pill sits on top of its input.
  await page.locator('.ant-form-item', { hasText: 'Color' }).locator('.ant-select').click()
  await openDropdown(page)
    .locator('.ant-select-item-option')
    .getByText(label, { exact: true })
    .click()
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page.getByRole('columnheader', { name: 'Name' })).toBeVisible()
}

function typePill(page: Page, name: string) {
  return page.getByRole('row', { name }).locator('.ant-tag', { hasText: name })
}

// No other test may check the colour of Deep: this one changes it while the others run.
test('an Admin changes a cleaning type colour and the jobs list shows it', async ({ page }) => {
  test.setTimeout(60_000)
  await page.goto('/cleaning-types')
  await expect(typePill(page, TYPE)).toHaveClass(SEEDED_CLASS)

  try {
    await setTypeColor(page, TYPE, 'Red')
    await expect(typePill(page, TYPE)).toHaveClass(/ant-tag-red/)

    // The Cleaning Jobs list, filtered to Deep jobs: every Deep pill is red now.
    await page.getByRole('link', { name: 'Cleaning Jobs' }).click()
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
    await page.getByRole('button', { name: 'Filters' }).click()
    const type = page.getByRole('combobox', { name: 'Cleaning type' })
    await type.click()
    await type.fill(TYPE)
    await openDropdown(page).getByText(TYPE, { exact: true }).click()
    await expect(
      page.getByRole('group', { name: 'Active filters' }).getByText(`Cleaning type: ${TYPE}`),
    ).toBeVisible()
    const pills = page.locator('tbody tr.ant-table-row .ant-tag', { hasText: /^Deep$/ })
    await expect(pills.first()).toBeVisible()
    for (const pill of await pills.all()) await expect(pill).toHaveClass(/ant-tag-red/)
  } finally {
    // Put the seeded colour back so reruns start the same way.
    await setTypeColor(page, TYPE, SEEDED_LABEL)
    await expect(typePill(page, TYPE)).toHaveClass(SEEDED_CLASS)
  }
})
```

#### Step 3: delete the specs that moved

```bash
git rm e2e/dispatch.spec.ts e2e/login.spec.ts e2e/signup-no-role.spec.ts
```

**Gate:**

```bash
ls e2e
pnpm exec prettier --check e2e && pnpm lint && pnpm exec playwright test --reporter=dot
```

**Expect:** `ls` shows exactly `access.spec.ts auth.spec.ts cleaning-jobs.spec.ts clients.spec.ts color-motifs.spec.ts constants.ts edge-function.spec.ts global.setup.ts stub-exchange-server.ts users.spec.ts` (plus the ignored `.auth`), Prettier and lint pass, then `12 passed`, still on one worker (about 30 to 35 s).

Commit 2.

### Phase 3: run in parallel

#### Step 4: four workers

Edit `playwright.config.ts`:

- find
  ```ts
    fullyParallel: false,
    workers: 1,
  ```
  replace with
  ```ts
    fullyParallel: true,
    workers: 4,
  ```

**Gate** (twice, to catch tests that collide on shared data):

```bash
pnpm exec prettier --check playwright.config.ts && pnpm exec playwright test --reporter=dot && pnpm exec playwright test --reporter=dot
```

**Expect:** Prettier passes, then `12 passed` twice, each run about 20 to 25 s and with no `flaky` line. Then run the full gate:

```bash
pnpm test:all
```

**Expect:** exit 0.

Commit 3.

### Phase 4: document the rule

#### Step 5: architecture doc

Create `docs/architecture/0010-E2E-Test-Scope.md`:

````markdown
# 0010 E2E test scope

- Ticket: T3C-NNN
- Plan: `.claude/plans/T3C-NNN-Lean-E2E-Suite.md`
- Date: 2026-11-28
- Status: implemented

## Context

The Playwright suite had grown to 20 tests and about 58 s locally (twice that in CI). Most of them
re-checked columns, pill colours, sorting and filter chips that the vitest component tests and the
pgTAP tests already prove. Every test signed in through the login form, ran on one worker, and
some loaded a thousand clients to find one row.

## Decision

- An e2e test exists only for what needs a real browser on the real stack: signing in and what
  each role may see or do, writes that persist through RLS, data that crosses features (a colour
  changed on one page shown on another), saved preferences, and the edge function. Anything a
  component or pgTAP test can check is checked there instead.
- `e2e/global.setup.ts` signs in each seeded role once (User, Admin, Super Admin) and saves the
  session under `e2e/.auth/` (git-ignored). Specs pick a session with
  `test.use({ storageState: AUTH.<role> })` from `e2e/constants.ts`; the default is the User.
- Specs find a row with `listWhere(resource, field, value)`, a list URL with a Refine filter,
  never by loading every row.
- The suite runs `fullyParallel` on 4 workers. A test that changes seeded data restores it in
  `finally`, and no other test asserts that value.

## Consequences

- 9 tests plus 3 setup sign-ins; about 21 s locally on 4 workers.
- A new feature adds an e2e test only for a journey that meets the rule above, usually one per
  feature at most.
````

#### Step 6: README and AGENTS.md

Edit `README.md`:

- find `e2e/                           Playwright specs and the Frankfurter stub`
  replace with `e2e/                           Playwright journeys, saved sign-ins per role and the Frankfurter stub`
- find `Todos removal: [0009 Remove todos](docs/architecture/0009-Remove-Todos.md).`
  replace with `Todos removal: [0009 Remove todos](docs/architecture/0009-Remove-Todos.md). E2E tests: [0010 E2E test scope](docs/architecture/0010-E2E-Test-Scope.md).`

Edit `AGENTS.md`:

- find (line 29)
  ```markdown
  - Every new table gets RLS, explicit grants, policies that call `has_permission`, its own rows in `app_permissions`, and a pgTAP isolation test (see the README checklist).
  ```
  replace with that same line, followed directly by this new line:
  ```markdown
  - Playwright tests are for journeys only: what needs a real browser on the real stack (sign-in and roles, writes that persist, data crossing features, the edge function). Columns, pills, sorting, filter chips and empty states are checked in the vitest test next to the component. Sign in with a saved session (`test.use({ storageState: AUTH.<role> })` from `e2e/constants.ts`), never through the login form; find rows with `listWhere`, never a huge page size. A test that changes seeded data restores it in `finally`, and no other test asserts that value. See [0010](docs/architecture/0010-E2E-Test-Scope.md).
  ```

**Gate:**

```bash
pnpm exec prettier --check README.md AGENTS.md docs/architecture/0010-E2E-Test-Scope.md
```

**Expect:** `All matched files use Prettier code style!`. If Prettier only wants to rewrap the new doc, run `pnpm exec prettier --write docs/architecture/0010-E2E-Test-Scope.md` and check again; if it wants to change `README.md` or `AGENTS.md` lines you did not edit, stop and report.

Commits 4, 5 and 6.

## Rollback

Each phase is its own commit, so revert from the newest: `git revert <sha>` for commits 6 to 1 as needed. Phase 3 alone (`workers: 1`, `fullyParallel: false`) is the first thing to revert if CI turns flaky. Delete the extra saved sessions with `rm -f e2e/.auth/admin.json e2e/.auth/super-admin.json` (they are git-ignored). No data migration is involved; if a failed run left seeded data changed, `pnpm db:reset`.

## Conventional commits

Branch: `feat/T3C-NNN-Lean-E2E-Suite`

1. `test(e2e): sign in each seeded role once in the setup project`
   - stage: `e2e/constants.ts e2e/global.setup.ts playwright.config.ts`
2. `test(e2e): keep only the journeys the other suites cannot prove`
   - stage: `e2e/auth.spec.ts e2e/access.spec.ts e2e/users.spec.ts e2e/clients.spec.ts e2e/cleaning-jobs.spec.ts e2e/color-motifs.spec.ts e2e/dispatch.spec.ts e2e/login.spec.ts e2e/signup-no-role.spec.ts` (the last three are the `git rm` deletions)
   - body: the removed checks are covered by the vitest and pgTAP tests listed in the plan.
3. `test(e2e): run the e2e specs in parallel on four workers`
   - stage: `playwright.config.ts`
4. `docs(e2e): document the e2e test scope`
   - stage: `docs/architecture/0010-E2E-Test-Scope.md README.md`
5. `docs(agents): add the e2e journeys-only convention`
   - stage: `AGENTS.md`
6. `docs(plans): add the lean e2e suite plan`
   - stage: `.claude/plans/T3C-NNN-Lean-E2E-Suite.md`

Every commit ends with:

```
Refs: T3C-NNN
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

PR title: `test(e2e): trim the Playwright suite to journeys and run in parallel`
