# T3C-D125 End-user documentation site with Astro Starlight and Playwright screenshots

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked. Note any pre-existing uncommitted/untracked files in `git status --short` before starting.

## Why

Dispatch Tracker now covers 13 feature areas—including cleaning job scheduling, recurring cadences, cancellation and rescheduling, invoicing with partial payments, client/contact/property management, cleaner capacity hours, subcontractor billing, role-based access, display preferences, and reference lists—each with role-gated actions and workflow rules enforced by the database and UI. Currently the repository only has technical developer documentation (`README.md`, `AGENTS.md`, `docs/architecture/`, `docs/deployment.md`). End-users (dispatchers, read-only staff, and Super Admins) need a fast, searchable, task-oriented manual built with **Astro Starlight** (`astro` + `@astrojs/starlight`) that ships built-in offline full-text search (Pagefind), pure static HTML, and up-to-date screenshots of every screen and modal captured automatically via Playwright against the seeded local app.

## Facts (verified 2026-12-28)

1. `package.json`: Root package is `"name": "app"`, `"type": "module"`, Node `24+`, pnpm `10`. Current scripts end at `"exchange-stub"` (line 25).
2. `pnpm-workspace.yaml`: Single line `packages: []`.
3. `.gitignore`: Ignores `dist`, `.vitest`, `coverage`, `playwright-report`, `test-results`, `e2e/.auth`, etc.; does not ignore `docs-site/dist` or `docs-site/.astro`.
4. `.prettierignore`: Contains `dist`, `coverage`, `playwright-report`, `test-results`, `pnpm-lock.yaml`, `src/types/database.types.ts`.
5. `eslint.config.js` lines 27-34 and 99: `globalIgnores(['dist', 'coverage', 'playwright-report', 'test-results', 'supabase/functions/**/*.ts', 'src/types/database.types.ts'])`; root `*.config.{js,ts}` and `e2e/**/*.ts` are linted with `tseslint.configs.strictTypeChecked` and `stylisticTypeChecked`.
6. `playwright.config.ts` and `playwright.demo.config.ts`: `playwright.config.ts` runs `e2e/**/*.spec.ts` with `e2e/global.setup.ts` (creates `e2e/.auth/{user,admin,super-admin}.json`); `playwright.demo.config.ts` runs `e2e/demo/*.demo.ts` separately so it is excluded from `pnpm test:e2e`.
7. `.github/workflows/ci.yml` lines 8-12 and 37-42: `paths-ignore` and `dorny/paths-filter` `code` filter exclude `.agents/**`, `.claude/**`, `docs/**`, and `**/*.md`.
8. `docs/`: Holds `docs/deployment.md` and `docs/architecture/0001-*.md` through `0028-*.md`.
9. `public/favicon.svg` and `src/shared/brand/fonts/`: Contain the Tidy Team sparkle SVG icon (`#b61f47` background, `#f4c77c` sparkle) and font files `Anton-Regular.woff2` and `Figtree-Variable.woff2`.
10. `src/shared/brand/brand.css` lines 20-41: Light tokens `--berry-600: #b61f47`, `--berry-800: #79112d`, `--cocoa-700: #3e2318`, `--cocoa-500: #6b402f`, `--page-ground: #f7f7f7`; dark tokens `--berry-600: #f58aa3`, `--page-ground: #000000`.
11. `src/app/features.ts`: Sidebar order is `Dashboard`, `Users`, `Companies`, `Clients`, `Cleaners`, `Cleaning types`, `Cleaning statuses`, `Recurring types`, `Areas`, `Items`, `Cleaning Jobs`, `Invoices`, plus hidden `Profile` (`/profile`).
12. `src/app/App.tsx` lines 83-102 and `src/app/RoleOutlet.tsx`: Unauthenticated routes are `/login`, `/register`, `/forgot-password`; password reset target is `/update-password`. Signed-in users with no role see `"Your account has no access yet"` and `"Ask an administrator to give you a role, then reload this page."` with a `Sign out` button.
13. `src/app/providers/accessControlProvider.ts` and `src/shared/auth/roles.ts`:
    - `User`: read-only on dispatch resources (`list`/`show`), can edit own `Profile`.
    - `Admin`: create/edit/delete on dispatch tables, cannot open `/users` (`profiles`).
    - `Super Admin`: full dispatch access plus `/users` (`profiles`) to assign roles and companies (cannot change own role).
14. Seeded local record IDs (`supabase/seeds/`):
    - Cleaning jobs: `e3000000-0000-0000-0000-000000000001` (`Confirmed`, recurring monthly), `...0002` (`Booked`), `...0003` (`Confirmed`, recurring bi-weekly), `...0004` (`Done`), `...0007` (`Done`, paid invoice stepper), `...0341` (has feedback `'Happy with the result.'`), `...0901` (`Cancelled`, un-rescheduled).
    - Invoices (`23_invoices.sql`): `f1000000-0000-0000-0000-000000000001` (`Draft`), `...0002` (`Sent`, billed to `Maids in Pink`), `...0003` (`Paid`, with payment `EFT-0001`), `...0004` (`Void`).
    - Clients (`08_clients.sql`): `d0000000-0000-0000-0000-000000000002` (`Harbour Build Pty Ltd`).
    - Companies (`02_companies.sql`): `b0000000-0000-0000-0000-000000000001` (`The Tidy Team`, default, subcontractor for `Maids in Pink` and `Diamond MIP`).
15. Invoice iframe selectors (`e2e/invoices.spec.ts` lines 40 and 98): `iframe[title="Invoice preview"]` on `/invoices/create` and `iframe[title="Invoice"]` on `/invoices/show/:id`. Rendered previews call the local `render-invoice` edge function (`supabase functions serve --env-file supabase/functions/.env` with `ASSETS_PUBLIC_URL=http://127.0.0.1:54321`).

## Decisions already made (do not reopen)

- **Workspace location**: Put the Astro Starlight site in `docs-site/` at the repository root and register `'docs-site'` in `pnpm-workspace.yaml` with package name `@dispatch-tracker/docs` (`private: true`). Keep `docs/` untouched for architecture decision records and `docs/deployment.md`.
- **Astro Starlight stack**: Use `astro` `^7.2.10`, `@astrojs/starlight` `^0.43.3`, `@astrojs/check` `^0.9.6`, and `typescript` `~5.9.3` (fully compatible with Node 24, completely decoupled from the main app's React/Vite dependencies).
- **Content Layer & optimized screenshots**: Use Starlight's Content Layer (`docs-site/src/content.config.ts` with `docsLoader()` and `docsSchema()`). Store Playwright screenshots in `docs-site/src/assets/screenshots/` and reference them with relative Markdown image paths (`../../assets/screenshots/...` or `../../../assets/screenshots/...`) so Astro optimizes them into WebP/AVIF and fails `astro build` automatically if any screenshot is missing.
- **Built-in Pagefind search & Standard Markdown**: Use Starlight's built-in Pagefind offline search (`Cmd+K`) and standard `.md` files with Starlight asides (`:::note`, `:::tip`, `:::caution`, `:::danger`).
- **Playwright screenshot pipeline**:
  - Use a dedicated `playwright.docs.config.ts` (`testDir: './e2e/docs'`, `testMatch: /.*\.docs\.ts/`, `workers: 1`, `viewport: { width: 1440, height: 900 }`, `deviceScaleFactor: 2`) and root script `"docs:screenshots": "playwright test -c playwright.docs.config.ts"`.
  - Reuse `e2e/global.setup.ts` (`AUTH.user`, `AUTH.admin`, `AUTH.superAdmin`) so screenshots run against real seeded local pages without hardcoding credentials in the capture spec.
  - Commit the 30 PNGs in `docs-site/src/assets/screenshots/` so `pnpm docs:build` and CI run completely offline without Docker/Supabase.
  - Non-destructive modals (`CancelJobModal`, `RescheduleJobModal`, `MarkPaidModal`, `FeedbackModal`, `CleanerHoursModal`) are captured before submitting; the single status change used to capture `PostDoneChecksModal` (`e3000000-...0003` -> `Done`) is immediately restored to `Confirmed` afterward.
- **CI integration**:
  - In `.github/workflows/ci.yml`, add `'docs-site/**'` to `on.push.paths-ignore` so docs-only merges to `main` do not run `ci` on push and therefore do not trigger `deploy-uat.yml` (Supabase migrations, edge functions, and web app build).
  - On pull requests, add a `docs` filter (`docs-site/**`) so docs-only PRs run a fast `docs-build` job (`astro check` + `pnpm docs:build`) while skipping the 45-minute `db-and-e2e` Supabase/Playwright job.
- **Cloudflare Pages UAT & Prod deployment (same trunk-based model as the app)**:
  - Mirror [0015-UAT-Deployment.md](docs/architecture/0015-UAT-Deployment.md): `main` deploys to **UAT** automatically and `v*` tags (or manual `workflow_dispatch`) deploy to **Prod**.
  - `.github/workflows/deploy-docs-uat.yml` (`environment: uat`) deploys `docs-site/dist` on `push` to `main` when `docs-site/**`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, or `package.json` changes.
  - `.github/workflows/deploy-docs-prod.yml` (`environment: prod`) deploys `docs-site/dist` on `push: tags: ['v*']` or `workflow_dispatch`.
  - Both read `CLOUDFLARE_DOCS_PAGES_PROJECT` (e.g. `dispatch-tracker-docs-uat` in `uat`, `dispatch-tracker-docs` in `prod`) and optional `DOCS_SITE_URL` from their GitHub Environment, reusing `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
- **Brand styling**: Reuse The Tidy Team colors (`#b61f47` berry-600 accent in light mode, `#f58aa3` in dark mode, `#3e2318` cocoa text, `#f7f7f7` ground), sparkle SVG logo (`docs-site/public/favicon.svg` and `docs-site/src/assets/logo.svg`), and `Anton`/`Figtree` fonts (`docs-site/public/fonts/`).

### Open questions (do not block)

1. **One-time Cloudflare & GitHub Environment setup**: Before merging `deploy-docs-uat.yml` (or cutting a `v*` tag for `deploy-docs-prod.yml`), create the Direct Upload Cloudflare Pages projects (`dispatch-tracker-docs-uat` and `dispatch-tracker-docs`) and add `CLOUDFLARE_DOCS_PAGES_PROJECT` (plus optional `DOCS_SITE_URL`) to the `uat` and `prod` GitHub Environments. If `uat` does not have `CLOUDFLARE_DOCS_PAGES_PROJECT` yet on first merge, `deploy-docs-uat` will fail harmlessly without affecting the app.
2. **In-app Help link**: Adding a link from `src/shared/ui/AppHeader.tsx` to the hosted docs site waits until the docs URL is live.

## Out of scope

- Modifying any application code under `src/`, `supabase/`, or `e2e/*.spec.ts`.
- Adding multi-language i18n setup.
- Modifying `docs/architecture/` ADRs.

---

## Steps

Working directory for every command: the repo root (`dispatch-tracker`).

### Phase 1: Workspace configuration, Astro Starlight scaffold, and brand theme

#### Step 0. Create branch and verify baseline

```bash
git checkout -b feat/T3C-D125-Docs-Site
git status --short
node -v
pnpm -v
```

**Gate:** Run the commands above.
**Expect:** Branch is `feat/T3C-D125-Docs-Site`; `node -v` is `v24.x`; `pnpm -v` is `10.x`. Stop and report if Node `< 20` or pnpm `< 10`.

#### Step 1. Register `docs-site` workspace, ignore rules, and root scripts

1. Edit `pnpm-workspace.yaml`:

Find:

```yaml
packages: []
```

Replace with:

```yaml
packages:
  - 'docs-site'
```

2. Edit `.gitignore`:

Find:

```gitignore
# tests and tooling output
coverage
playwright-report
test-results
```

Replace with:

```gitignore
# tests and tooling output
coverage
playwright-report
test-results
docs-site/dist
docs-site/.astro
```

3. Edit `.prettierignore`:

Find:

```text
src/types/database.types.ts
```

Replace with:

```text
src/types/database.types.ts
docs-site/dist
docs-site/.astro
```

4. Edit `eslint.config.js`:

Find:

```js
  globalIgnores([
    'dist',
    'coverage',
    'playwright-report',
    'test-results',
    'supabase/functions/**/*.ts',
    'src/types/database.types.ts',
  ]),
```

Replace with:

```js
  globalIgnores([
    'dist',
    'coverage',
    'playwright-report',
    'test-results',
    'supabase/functions/**/*.ts',
    'src/types/database.types.ts',
    'docs-site/**',
  ]),
```

5. Edit `package.json`:

Find:

```json
    "test:all": "pnpm lint && pnpm typecheck && pnpm test && pnpm test:db && pnpm test:fn && pnpm test:e2e",
    "exchange-stub": "node --experimental-strip-types e2e/stub-exchange-server.ts"
  },
```

Replace with:

```json
    "test:all": "pnpm lint && pnpm typecheck && pnpm test && pnpm test:db && pnpm test:fn && pnpm test:e2e",
    "exchange-stub": "node --experimental-strip-types e2e/stub-exchange-server.ts",
    "docs:dev": "pnpm --filter @dispatch-tracker/docs dev",
    "docs:build": "pnpm --filter @dispatch-tracker/docs build",
    "docs:serve": "pnpm --filter @dispatch-tracker/docs preview",
    "docs:screenshots": "playwright test -c playwright.docs.config.ts"
  },
```

**Gate:** `pnpm lint && pnpm typecheck && pnpm format:check`
**Expect:** All three commands exit `0` with no errors.

#### Step 2. Create `docs-site` Astro Starlight configuration, brand assets, and styles

Copy the existing logo and brand fonts into `docs-site/`:

```bash
mkdir -p docs-site/public/fonts docs-site/src/assets/screenshots docs-site/src/styles docs-site/src/content/docs
cp public/favicon.svg docs-site/public/favicon.svg
cp public/favicon.svg docs-site/src/assets/logo.svg
cp src/shared/brand/fonts/Anton-Regular.woff2 docs-site/public/fonts/Anton-Regular.woff2
cp src/shared/brand/fonts/Figtree-Variable.woff2 docs-site/public/fonts/Figtree-Variable.woff2
```

Create `docs-site/package.json` in full:

```json
{
  "name": "@dispatch-tracker/docs",
  "type": "module",
  "version": "0.0.0",
  "private": true,
  "scripts": {
    "dev": "astro dev",
    "start": "astro dev",
    "build": "astro build",
    "preview": "astro preview",
    "check": "astro check",
    "astro": "astro"
  },
  "dependencies": {
    "@astrojs/starlight": "^0.43.3",
    "astro": "^7.2.10"
  },
  "devDependencies": {
    "@astrojs/check": "^0.9.6",
    "typescript": "~5.9.3"
  },
  "engines": {
    "node": ">=20.0"
  }
}
```

Create `docs-site/tsconfig.json` in full:

```json
{
  "extends": "astro/tsconfigs/strict"
}
```

Create `docs-site/src/content.config.ts` in full:

```ts
import { defineCollection } from 'astro:content'
import { docsLoader } from '@astrojs/starlight/loaders'
import { docsSchema } from '@astrojs/starlight/schema'

export const collections = {
  docs: defineCollection({
    loader: docsLoader(),
    schema: docsSchema(),
  }),
}
```

Create `docs-site/astro.config.mjs` in full:

```js
import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'

export default defineConfig({
  site: process.env.DOCS_SITE_URL || 'https://dispatch-tracker-docs.pages.dev',
  integrations: [
    starlight({
      title: 'The Tidy Team · User Guide',
      description:
        'How to schedule cleaning jobs, manage clients and cleaners, and send invoices in Dispatch Tracker.',
      favicon: '/favicon.svg',
      logo: {
        src: './src/assets/logo.svg',
        alt: 'The Tidy Team Sparkle',
      },
      customCss: ['./src/styles/custom.css'],
      sidebar: [
        { label: 'Welcome', slug: 'index' },
        {
          label: 'Getting Started',
          autogenerate: { directory: 'getting-started' },
        },
        {
          label: 'Cleaning Jobs',
          autogenerate: { directory: 'cleaning-jobs' },
        },
        {
          label: 'Invoices',
          autogenerate: { directory: 'invoices' },
        },
        {
          label: 'Clients, Cleaners & Companies',
          autogenerate: { directory: 'clients-cleaners-companies' },
        },
        {
          label: 'Reference Lists & Users',
          autogenerate: { directory: 'administration' },
        },
      ],
    }),
  ],
})
```

Create `docs-site/src/styles/custom.css` in full:

```css
@font-face {
  font-family: 'Anton';
  src: url('/fonts/Anton-Regular.woff2') format('woff2');
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: 'Figtree';
  src: url('/fonts/Figtree-Variable.woff2') format('woff2');
  font-weight: 300 900;
  font-style: normal;
  font-display: swap;
}

:root {
  --sl-font: 'Figtree', system-ui, -apple-system, 'Segoe UI', sans-serif;
  --sl-color-accent-low: #4b0a1b;
  --sl-color-accent: #b61f47;
  --sl-color-accent-high: #f9c8d4;
}

:root[data-theme='light'] {
  --sl-color-accent-low: #fde8ee;
  --sl-color-accent: #b61f47;
  --sl-color-accent-high: #79112d;
  --sl-color-bg: #f7f7f7;
  --sl-color-text: #3e2318;
}

:root[data-theme='dark'] {
  --sl-color-accent-low: #4b0a1b;
  --sl-color-accent: #f58aa3;
  --sl-color-accent-high: #fde8ee;
}

.sl-markdown-content h1,
.site-title {
  font-family: 'Anton', 'Impact', 'Arial Narrow', sans-serif;
  font-weight: 400;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.sl-markdown-content img {
  border: 1px solid var(--sl-color-hairline);
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
  height: auto;
  margin: 0.5rem 0 1rem;
  max-width: 100%;
}
```

Create a temporary `docs-site/src/content/docs/index.md` (replaced in Phase 3, allows `astro check` to pass right after `pnpm install`):

```markdown
---
title: Welcome to Dispatch Tracker
description: End-user documentation for Dispatch Tracker.
---

Placeholder home page. Replaced in Phase 3.
```

#### Step 3. Install dependencies and verify Astro Starlight checks

```bash
pnpm install
pnpm --filter @dispatch-tracker/docs check
```

**Gate:** Run the commands above.
**Expect:** `pnpm install` updates `pnpm-lock.yaml` cleanly, and `astro check` exits `0` with no errors.

---

### Phase 2: Automated Playwright screenshot capture (`docs:screenshots`)

#### Step 4. Create `playwright.docs.config.ts` and `e2e/docs/screenshots.docs.ts`

Create `playwright.docs.config.ts` in full:

```ts
import { defineConfig, devices } from '@playwright/test'

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173'

// Captures end-user documentation screenshots into docs-site/src/assets/screenshots/.
// Run locally with `pnpm db:start`, `pnpm db:reset`, and `supabase functions serve` running,
// then execute `pnpm docs:screenshots`. Excluded from `pnpm test:e2e`.
export default defineConfig({
  testDir: './e2e/docs',
  testMatch: /.*\.docs\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [['list']],
  projects: [
    {
      name: 'setup',
      testDir: './e2e',
      testMatch: /global\.setup\.ts/,
    },
    {
      name: 'docs-screenshots',
      testDir: './e2e/docs',
      testMatch: /.*\.docs\.ts/,
      dependencies: ['setup'],
      use: {
        baseURL: BASE_URL,
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 2,
      },
    },
  ],
  webServer: {
    command: 'pnpm dev --host 127.0.0.1 --port 5173 --strictPort',
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
```

Create `e2e/docs/screenshots.docs.ts` in full:

```ts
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
    await expect(page.getByText(/welcome/i)).toBeVisible()
    await snap(page, '01-dashboard-overview.png')

    await page.goto('/profile')
    await expect(page.getByTestId('time-zone-select')).toBeVisible()
    await snap(page, '05-profile-preferences.png')

    await page.getByRole('radio', { name: 'Dark' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await snap(page, '06-dark-mode.png')

    await page.getByRole('radio', { name: 'Auto' }).click()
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
    await page.getByRole('button', { name: /^save$/i }).click()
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
    await page.getByRole('button', { name: /^save$/i }).click()
    await expect(page.getByText('Schedule next clean')).toBeVisible()
    await snap(page, '15-post-done-checks-modal.png')
    await page.getByRole('button', { name: 'Dismiss' }).click()
    await page.goto('/cleaning-jobs/edit/e3000000-0000-0000-0000-000000000003')
    await page.locator('.ant-select-selector', { hasText: 'Done' }).click()
    await page.locator('.ant-select-item-option', { hasText: /^Confirmed$/ }).click()
    await page.getByRole('button', { name: /^save$/i }).click()
    await expect(page).toHaveURL(/\/cleaning-jobs(\?|$)/)

    await page.goto('/cleaning-jobs/show/e3000000-0000-0000-0000-000000000341')
    await page.getByText('Happy with the result.').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await snap(page, '16-feedback-modal.png')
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
    await page.getByRole('radio', { name: 'Partial payment' }).click()
    await expect(page.getByRole('button', { name: '50%' })).toBeVisible()
    await snap(page, '20-mark-paid-modal.png')
    await page.getByRole('button', { name: 'Cancel' }).click()

    await page.goto('/invoices/show/f1000000-0000-0000-0000-000000000003')
    await expect(page.getByText('EFT-0001')).toBeVisible()
    await page.getByText('EFT-0001').scrollIntoViewIfNeeded()
    await snap(page, '21-invoice-payments-history.png')
  })

  test('clients, cleaners, companies, and reference lists', async ({ page }) => {
    await page.goto('/clients')
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
    await snap(page, '22-clients-list.png')

    await page.goto('/clients/edit/d0000000-0000-0000-0000-000000000002')
    await expect(page.getByLabel('Preferred cleaners')).toBeVisible()
    await snap(page, '23-client-edit.png')

    await page.goto('/cleaners')
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible()
    await snap(page, '24-cleaners-list.png')

    await page.locator('tbody tr.ant-table-row').first().getByRole('button').first().click()
    await expect(page.getByText('Capacity hours')).toBeVisible()
    await snap(page, '25-cleaner-hours-modal.png')
    await page.getByRole('button', { name: 'Cancel' }).click()

    await page.goto('/companies')
    await expect(page.getByLabel('Default company')).toBeVisible()
    await snap(page, '26-companies-list.png')

    await page.goto('/companies/edit/b0000000-0000-0000-0000-000000000001')
    await expect(page.getByLabel('Billing name')).toBeVisible()
    await snap(page, '27-company-edit.png')

    await page.goto('/cleaning-statuses')
    await page.getByRole('button', { name: /reorder/i }).click()
    await expect(page.getByRole('button', { name: /^save$/i })).toBeVisible()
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
```

#### Step 5. Capture all 30 screenshots against the local Supabase stack

Ensure local Supabase + edge functions (`render-invoice`) are running and seeded cleanly:

```bash
pnpm db:start
pnpm db:reset
```

If `supabase functions serve` is not already running, ensure `supabase/functions/.env` contains `ASSETS_PUBLIC_URL=http://127.0.0.1:54321` (copy from `supabase/functions/.env.example`), start `supabase functions serve --env-file supabase/functions/.env` in a background terminal, then run:

```bash
pnpm docs:screenshots
ls -1 docs-site/src/assets/screenshots/*.png | wc -l
```

**Gate:** Run `pnpm docs:screenshots` and inspect `ls -1 docs-site/src/assets/screenshots/*.png | wc -l`.
**Expect:** All Playwright capture specs pass (`exit 0`), `30` PNG files (`01-dashboard-overview.png` through `30-user-edit.png`) exist in `docs-site/src/assets/screenshots/`, and spot-checked screenshots show rendered tables, modals, and invoice previews cleanly (no blank iframes or error alerts). If `17` or `19` shows an invoice preview error, verify `supabase functions serve` is running and re-run.

---

### Phase 3: End-user documentation pages (with embedded screenshots)

> Write every file below in full into `docs-site/src/content/docs/`. Image paths are relative to `docs-site/src/assets/screenshots/` (`../../assets/screenshots/...` from `index.md` and `../../../assets/screenshots/...` from subdirectories), so `astro build` optimizes every image and fails if any file is missing. Internal page links use root-relative Starlight URLs (e.g., `/getting-started/sign-in-and-account/`).

#### Step 6. Home page and Getting Started guide

1. Overwrite `docs-site/src/content/docs/index.md`:

```markdown
---
title: Welcome to Dispatch Tracker
description: Daily operations guide for scheduling cleanings, assigning cleaners, managing clients and companies, and sending invoices.
sidebar:
  label: Welcome
  order: 1
---

**Dispatch Tracker** is The Tidy Team's daily operations app for scheduling cleanings, assigning cleaners, tracking job progress and client feedback, managing clients and subcontractors, and creating and tracking invoices.

![Dashboard overview](../../assets/screenshots/01-dashboard-overview.png)

## Choose your starting point

- **New to the app?** Start with [Sign in & Account Setup](/getting-started/sign-in-and-account/) and [Profile & Preferences](/getting-started/profile-and-preferences/) to confirm your email, set your time zone, and pick Light or Dark mode.
- **Dispatchers & Office Admins:** Jump to [Cleaning Jobs List & Filters](/cleaning-jobs/jobs-list-and-filters/), [Creating & Editing Jobs](/cleaning-jobs/create-and-edit-jobs/), and [Creating Invoices](/invoices/creating-invoices/).
- **Read-only team members (`User` role):** Check [Roles & Permissions](/getting-started/roles-and-permissions/) to see what you can view and search across the app.
- **Super Admins:** See [User Management](/administration/user-management/) to assign roles and companies to new sign-ups.

## Sidebar overview

The left navigation menu in the app follows the order below:

| Menu item             | What it is used for                               | Guide                                                              |
| --------------------- | ------------------------------------------------- | ------------------------------------------------------------------ |
| **Dashboard**         | Welcome home screen                               | [Roles & Permissions](/getting-started/roles-and-permissions/)     |
| **Users**             | Assign roles and companies _(Super Admin only)_   | [User Management](/administration/user-management/)                |
| **Companies**         | Default company, billing details, subcontractors  | [Companies](/clients-cleaners-companies/companies/)                |
| **Clients**           | Clients, contacts, properties, preferred cleaners | [Clients](/clients-cleaners-companies/clients/)                    |
| **Cleaners**          | Cleaners, company links, capacity hours           | [Cleaners](/clients-cleaners-companies/cleaners/)                  |
| **Cleaning types**    | Service type tags (e.g. Standard, Deep Clean)     | [Reference Lists](/administration/reference-lists/)                |
| **Cleaning statuses** | Job workflow stages and order                     | [Reference Lists](/administration/reference-lists/)                |
| **Recurring types**   | Cadence options (e.g. Weekly, Bi-weekly)          | [Reference Lists](/administration/reference-lists/)                |
| **Areas**             | Room/area labels used on properties               | [Reference Lists](/administration/reference-lists/)                |
| **Items**             | Checklist items used on properties                | [Reference Lists](/administration/reference-lists/)                |
| **Cleaning Jobs**     | Daily schedule, status updates, feedback          | [Cleaning Jobs](/cleaning-jobs/jobs-list-and-filters/)             |
| **Invoices**          | Draft, issue, print/PDF, payments, void           | [Invoices](/invoices/creating-invoices/)                           |
| **Profile**           | Click your name in the top-right header           | [Profile & Preferences](/getting-started/profile-and-preferences/) |
```

2. Create `docs-site/src/content/docs/getting-started/sign-in-and-account.md`:

```markdown
---
title: Sign in & Account Setup
description: Registering an account, confirming your email, handling the no-role screen, and resetting passwords.
sidebar:
  order: 1
---

## Creating a new account

1. Open the app and click **Sign up** (or go to `/register`).
2. Enter your **Email** and **Password**, then submit.
3. **Confirm your email:** Check your inbox for the confirmation email and click the confirmation link before trying to sign in.

:::note[New accounts start with no access]
After confirming your email and signing in for the first time, you will see:

> **Your account has no access yet**  
> Ask an administrator to give you a role, then reload this page.

A **Super Admin** must assign you a role on the [Users](/administration/user-management/) page before any sidebar pages or data appear.
:::

## Signing in and signing out

- **Sign in:** Go to `/login`, enter your **Email** and **Password**, and click **Sign in**.
- **Sign out:** Click **Logout** at the bottom of the left sidebar (or **Sign out** on the no-access notice).

![Sign in screen](../../../assets/screenshots/02-login.png)

## Resetting a forgotten password

1. On the sign-in screen, click **Forgot password?** (or go to `/forgot-password`).
2. Enter your account **Email** and submit to receive a reset email.
3. Open the reset link in your email. It opens `/update-password`.
4. Enter your new password and save. You can then sign in normally.

![Forgot password screen](../../../assets/screenshots/03-forgot-password.png)
```

3. Create `docs-site/src/content/docs/getting-started/roles-and-permissions.md`:

```markdown
---
title: Roles & Permissions
description: What User, Admin, and Super Admin accounts can view and change across Dispatch Tracker.
sidebar:
  order: 2
---

Every account is assigned one of three roles. Your role controls which buttons and pages appear in the app and what changes the database allows.

| Capability                                                                             | User | Admin | Super Admin |
| -------------------------------------------------------------------------------------- | ---- | ----- | ----------- |
| View Dashboard, Cleaning Jobs, Invoices, Clients, Cleaners, Companies, Reference lists | Yes  | Yes   | Yes         |
| Edit own Profile (time zone & theme)                                                   | Yes  | Yes   | Yes         |
| Create, edit, and delete Clients, Contacts, Properties, Cleaners, Companies            | No   | Yes   | Yes         |
| Create and edit Cleaning Jobs, assign cleaners, change job status, reschedule          | No   | Yes   | Yes         |
| Add and edit job feedback                                                              | No   | Yes   | Yes         |
| Create, edit, issue (`Save`), record payments, unmark paid, and void Invoices          | No   | Yes   | Yes         |
| Edit Reference Lists (Cleaning types, Statuses, Recurring types, Areas, Items)         | No   | Yes   | Yes         |
| Open **Users** page and assign roles or companies                                      | No   | No    | Yes         |

## What a `User` sees vs an `Admin`

If you have the **User** role:

- Action buttons like **Create**, **Edit**, **Delete**, **Add feedback**, **Create invoice**, **Mark paid**, **Void**, and **Reschedule** are hidden.
- Inline table controls on the Cleaning Jobs list (changing status, cleaners, or cleaning types by clicking cells) are disabled; you see read-only colored tags instead.
- Navigating directly to `/cleaning-jobs/create`, `/cleaning-jobs/edit/...`, `/invoices/create`, `/invoices/edit/...`, or `/users` redirects you back to the list or Dashboard.

![Read-only view for User role](../../../assets/screenshots/04-user-readonly-jobs.png)
```

4. Create `docs-site/src/content/docs/getting-started/profile-and-preferences.md`:

```markdown
---
title: Profile & Preferences
description: Setting your preferred display time zone and light/dark theme.
sidebar:
  order: 3
---

Your personal preferences are saved to your account so they follow you across browsers and devices.

## Opening your Profile

Click your avatar (`🦊`) and name in the top-right header bar to open **Profile** (`/profile`).

![Profile display preferences](../../../assets/screenshots/05-profile-preferences.png)

## Time zone (`Show times in`)

All cleaning job schedules, date-range filters, and feedback timestamps are displayed in the time zone chosen here.

- **Pick manually:** Open the **Show times in** dropdown and type a city or region (for example `America/Edmonton` or `America/Toronto`).
- **Match your computer:** Click **Use my device time zone** to switch immediately to your browser's current time zone.

:::tip[Verify your time zone before scheduling]
The **Cleaning Jobs** pagination footer displays `Times in <your time zone>`, and the **Date and time** picker when creating or editing a job shows `Times are in <your time zone>.`
:::

## Theme (`Auto`, `Light`, `Dark`)

Under **Display preferences**, choose one of three options:

- **Auto:** Follows your operating system or browser light/dark setting automatically.
- **Light:** Uses The Tidy Team light theme.
- **Dark:** Uses the high-contrast dark theme.

![Dark mode on Profile page](../../../assets/screenshots/06-dark-mode.png)
```

#### Step 7. Cleaning Jobs guides

1. Create `docs-site/src/content/docs/cleaning-jobs/jobs-list-and-filters.md`:

```markdown
---
title: Cleaning Jobs List & Filters
description: Filtering, searching, sorting, reordering columns, inline edits, and invoicing Done jobs.
sidebar:
  order: 1
---

The **Cleaning Jobs** list (`/cleaning-jobs`) is the main dispatch workspace.

![Cleaning Jobs list with filter panel open](../../../assets/screenshots/07-cleaning-jobs-list.png)

## Date range and filter panel

At the top of the list:

- **Quick date ranges:** Choose **All**, **Next month**, **This week**, **This month**, **Last 3 months**, **Last 6 months**, or **Custom range**. Choosing **Custom range** opens the filter panel and focuses the date picker.
- **Show filters:** Opens multi-select filters for **Cleaner**, **Company**, **Status**, **Client**, **Cleaning type**, **Recurring**, **Payment status** (`No Invoice`, `Draft Invoice`, `Awaiting Payment`, `Downpayment`, `Fully Paid`), **Rating** (`5` down to `0` stars), and **Feedback search**.
- **Active filter chips:** Every active filter appears as a removable tag below the bar. Click the `×` on a chip to remove one filter, or click **Clear filters** when no jobs match.

:::tip[Shareable filtered links]
All filters, search text, sorting, current page, and page size (`10`, `25`, or `50`) are stored in the URL. Bookmark or share the URL to reopen the exact same view.
:::

## Inline editing & shortcuts on the table

- **Reorder columns:** Drag any column header (except **Actions**, which stays pinned on the right) to reorder the table. Your column order is saved in your browser.
- **Sort columns:** Click **Status**, **Scheduled Date**, **Client Name**, **Cleaning Type**, **Recurring**, **Rating**, **Rate (CAD)**, or **Payment Status** headers to sort.
- **Inline edits (Admin / Super Admin):** On non-cancelled jobs, click the **Assignee** cell to assign or unassign cleaners, the **Status** pill to change status, or the **Cleaning Type** pills to update service types.
- **Client name:** Opens the **Clients** list filtered to that client.
- **Address:** Clicking a property address opens it in Google Maps in a new tab.
- **Contact icons:** Phone, Messenger, or WhatsApp icons open or dial directly.
- **Notes (`Read more`):** Long job notes truncate with a **Read more** link that opens the full notes modal.
- **Payment Status pill:** Links directly to the job's active invoice (with tooltip showing invoice number and amount paid/total).

## Selecting Done jobs to invoice together

Admins can tick the checkboxes next to multiple **Done** jobs belonging to the **same company** to create one combined invoice from the banner above the table.

![Multi-select Done jobs banner](../../../assets/screenshots/08-cleaning-jobs-multi-select.png)

## Actions column

- **Eye icon (`Show`):** Opens the read-only [Job Details](/cleaning-jobs/job-status-and-lifecycle/) page.
- **Pencil icon (`Edit`):** Opens [Edit cleaning job](/cleaning-jobs/create-and-edit-jobs/) for active (`Booked`, `Confirmed`, `In Progress`) jobs.
- **Document icon (`Create invoice` / `View invoice`):** On **Done** jobs, starts a new invoice or opens the existing sent/paid invoice in a new tab.
- **Calendar icon (`Reschedule` / `View rescheduled job`):** On **Cancelled** jobs, reschedules once or jumps to the replacement job.
```

2. Create `docs-site/src/content/docs/cleaning-jobs/create-and-edit-jobs.md`:

```markdown
---
title: Creating & Editing Jobs
description: Booking jobs for existing or brand-new clients, assigning cleaners, and editing jobs safely.
sidebar:
  order: 2
---

## Creating a cleaning job

Click **Create** on the Cleaning Jobs list (or go to `/cleaning-jobs/create`). The **Save** button stays disabled until every required field is filled and your time zone has finished loading.

![Create cleaning job form](../../../assets/screenshots/09-cleaning-job-create.png)

### 1. When and what

- **Date and time** _(required)_: Pick the date and time in 15-minute steps (entered in your Profile time zone).
- **Company** _(required)_: Choose which company this booking belongs to. Changing **Company** clears the selected client, contact, property, and assigned cleaners.
- **Cleaning type** _(required)_: Select one or more cleaning types.
- **Recurring** _(optional)_: Pick a recurring cadence or leave empty for **One-Time**. When a cadence is chosen, you can set **Effective from** and **Effective until** dates.

### 2. Client, Contact, and Property

- **Existing client:** Pick **Client**, then choose a **Contact** and **Property** belonging to that client.
  - Need a new contact for an existing client? Open the **Contact** dropdown and choose **New contact** at the bottom of the list.
  - Need a new property for an existing client? Open the **Property** dropdown and choose **New property**.
- **Brand-new client:** Type the client's name in the **Client** search box. When no match appears, click **Enroll new client** to fill in the client, contact, and property fields inline on the same form.
  - On a new property, **Property type**, **Square feet** (`1` to `1,000,000`), **Address line 1**, **City**, **Province / state**, **Postal code**, and 2-letter **Country code** (e.g. `CA`) are required. Use **Preview in Google Maps** to verify the address before saving.

### 3. Job details & Cleaners

- **Estimated hours** _(required)_ and **Rate (CAD)** _(required)_.
- **Pets** _(optional)_ and **Notes** _(optional)_.
- **Assign cleaners** _(optional)_: Lists cleaners who work for the chosen company. Client-preferred cleaners are marked with a star (`★`).

## Editing a cleaning job

Click the **Edit** (pencil) button on an active job to open `/cleaning-jobs/edit/<id>`.

![Edit cleaning job form](../../../assets/screenshots/10-cleaning-job-edit.png)

- **Company** and **Client** are locked on an existing job (a job stays with its original client and company).
- You can update the schedule, **Status**, cleaning types, recurring cadence/dates, contact, property, estimated hours, rate, pets, notes, and cleaners.
- **Cleaners who left the company:** Any cleaner previously assigned to the job who no longer works for the company stays on the job as a locked tag and cannot be removed in the picker.
- **Cancelled jobs:** Cancelled jobs show a warning banner and disable all form fields and **Save**.

:::caution[Simultaneous edits]
If someone else changed the job's status or details while you had the page open, saving refuses to overwrite their change and shows an error asking you to refresh and try again.
:::
```

3. Create `docs-site/src/content/docs/cleaning-jobs/job-status-and-lifecycle.md`:

```markdown
---
title: Job Status, Cancellation & Rescheduling
description: Tracking the job lifecycle stepper, cancelling jobs permanently, and rescheduling once.
sidebar:
  order: 3
---

## Status progress stepper

Open any job's **Show** page (`/cleaning-jobs/show/<id>`) to see the **Status progress** bar at the top. A normal job progresses through:

`Booked` → `Confirmed` → `In Progress` → `Done` → `Awaiting Payment` → _(optional `Partially Paid`)_ → `Fully Paid`

![Cleaning job Show page with lifecycle stepper](../../../assets/screenshots/11-cleaning-job-show-stepper.png)

## Changing status

- **From the list:** Click the colored **Status** pill on a row and pick the new status from the popup.
- **From Edit:** Change the **Status** dropdown and click **Save**.

Changing a job to **Done** automatically triggers the [Post-Done Checks](/cleaning-jobs/recurring-jobs-and-post-done/) workflow.

## Cancelling a cleaning job

Only jobs in **Booked**, **Confirmed**, or **In Progress** can be cancelled. **Done** jobs cannot be cancelled (`Cancelled` is disabled in the status picker once a job is `Done`).

1. Choose **Cancelled** from the status popup on the list or in the **Edit** form.
2. In the **Cancel cleaning job?** modal, optionally enter a **Cancellation reason** (up to 500 characters).
3. Click **Cancel job**.

![Cancel cleaning job modal](../../../assets/screenshots/12-cancel-job-modal.png)

:::danger[Cancelled jobs are permanently locked]
Once cancelled:

- The job cannot be edited or deleted, and its status cannot be changed back.
- Cleaners, cleaning types, recurring settings, feedback, and invoices cannot be added or modified on the cancelled job.
- Cancelled jobs are excluded from cleaner capacity hours calculations.
  :::

![Cancelled cleaning job view](../../../assets/screenshots/13-cancelled-job-show.png)

## Rescheduling a cancelled job

A cancelled job can be rescheduled **once** into a brand-new **Booked** job:

1. Open the cancelled job (from the **Cleaning Jobs** list, **Show**, or **Edit** page) and click **Reschedule**.
2. Pick the **New date and time** (must be in the future; past dates/times are blocked).
3. Click **Reschedule**.

![Reschedule cleaning job modal](../../../assets/screenshots/14-reschedule-modal.png)

Dispatch Tracker creates the new **Booked** job with the same client, contact, property, cleaning types, hours, rate, pets, and notes—and leaves **cleaners unassigned**—then opens the new job's **Edit** page so you can assign cleaners. On the original cancelled job, the button changes to **View rescheduled job**.
```

4. Create `docs-site/src/content/docs/cleaning-jobs/recurring-jobs-and-post-done.md`:

```markdown
---
title: Recurring Jobs & Post-Done Checks
description: Setting recurring cadences, duplicating the next clean, and using the Post-Done Checks modal.
sidebar:
  order: 4
---

## Setting up a recurring job

You can mark a job as recurring when creating it, editing it, or from the **Show** page by clicking **Set recurring** (or **Edit** next to the recurring badge).

- **Recurring:** Choose a cadence (such as `Weekly`, `Bi-weekly`, or `Monthly`). Leave blank for **One-Time**.
- **Effective from / Effective until:** Optional start and end dates defining when the recurring schedule applies.

## Duplicate recurring clean (scheduling the next job)

When a non-cancelled job has a recurring cadence, both the **Show** and **Edit** pages display a **Duplicate recurring clean** card:

- Dispatch Tracker suggests the next date and time based on the recurring cadence and the job's current schedule.
- Adjust the date/time if needed and submit to create the next **Booked** job linked to this one.
- Once scheduled, the card links directly to the newly created next job so you do not accidentally duplicate it twice.

## Post-Done Checks modal

Whenever an Admin or Super Admin marks a job **Done** (from either the **Cleaning Jobs** list status popup or the **Edit** page), the **Post-Done Checks** modal opens automatically:

![Post-Done Checks modal](../../../assets/screenshots/15-post-done-checks-modal.png)

1. **Generate invoice step:**
   - Shows if the job has no invoice yet, or warns if draft/sent invoices already exist for the job.
   - Click to queue invoice creation (or skip).
   - If the job is **One-Time**, choosing to generate an invoice navigates straight to `/invoices/create` prefilled with this job.
2. **Schedule next clean step** _(shown when the job has a recurring cadence and no next clean is scheduled yet)_:
   - Lets you confirm or adjust the next clean's date and time right away, or skip/dismiss.
   - If you queued an invoice in step 1, clicking the button after scheduling takes you directly to the prefilled **Create invoice** screen.
```

5. Create `docs-site/src/content/docs/cleaning-jobs/feedback-and-notes.md`:

```markdown
---
title: Feedback & Job Notes
description: Reading long job notes and viewing, adding, or updating client star ratings and feedback.
sidebar:
  order: 5
---

## Viewing full job notes

In the **Cleaning Jobs** list, long notes are shortened with a **Read more** button. Click **Read more** to open the **Notes** modal for that client's job, or open the job's **Show** page to read the full **Notes** section.

## Viewing, adding, and editing feedback

You can open feedback from:

- Clicking **Add feedback** or an existing comment/star rating in the **Cleaning Jobs** list.
- Opening the **Feedback** card on the job's **Show** page.

![Feedback modal](../../../assets/screenshots/16-feedback-modal.png)

### Navigating multiple feedbacks

When a job has more than one feedback entry, the modal displays one entry at a time (newest first):

- Click **Back** (newer) or **Next** (older), or press the **Left** / **Right** arrow keys on your keyboard.
- The table's **Rating** column shows the rounded star average and `avg of <N>` when multiple feedbacks exist.

### Adding or updating feedback

- **Star rating** _(required, 1 to 5 stars)_ and optional comment text.
- On active (`Booked`, `Confirmed`, `In Progress`, `Done`) jobs, Admins and Super Admins can click **New feedback** or **Update** on an existing entry.
- On **Cancelled** jobs, feedback is strictly read-only.
```

#### Step 8. Invoices guides

1. Create `docs-site/src/content/docs/invoices/creating-invoices.md`:

```markdown
---
title: Creating Invoices
description: Generating invoices from single or multiple Done jobs, syncing line items, and issuing vs saving drafts.
sidebar:
  order: 1
---

Invoices can only link to **Done** cleaning jobs. Totals, subtotal, and GST are calculated on the server and shown in the live preview on the right side of the form.

![Create invoice form with live preview](../../../assets/screenshots/17-invoice-create-preview.png)

## Ways to start an invoice

1. **Single job (Cleaning Jobs list or Show page):** Click the **Create invoice** icon/button on any **Done** job.
2. **Multiple jobs at once (Cleaning Jobs list):**
   - Tick the checkboxes next to two or more **Done** jobs from the **same company**.
   - Click **Create invoice** in the selection banner at the top of the table.
   - Jobs that are not **Done**, belong to a different company, or are already on a non-draft (`Sent`, `Partially Paid`, `Paid`) invoice have disabled checkboxes with a tooltip explaining why.
3. **From the Clients list:** Click the **Create invoice** icon on a client row to pick from that client's uninvoiced **Done** jobs (or start a blank invoice for that client if none exist).
4. **From the Invoices list:** Click **Create** (`/invoices/create`).

:::note[Existing invoice check]
If a selected job is already linked to a **Draft** invoice, Dispatch Tracker shows an **Existing invoices** warning modal offering to view/edit the existing draft or void/replace it with the new invoice.
:::

## Filling out the invoice form

- **Issued by:** Defaults to your assigned company on your User profile, or the **Default company** configured on **Companies**. Shows the issuer's billing name, address, invoice email, contact number, and GST rate.
- **Bill to:** Choose **Client** or **Company** (used when billing a parent company for subcontracted work). A company cannot bill itself.
- **Cleaning jobs:** Add or remove linked **Done** jobs, then click **Sync items from selected jobs** to populate line items automatically (`Service date`, `Customer`, `Qty / Hours`, `Rate`, `Service address`, `Description`).
- **Style:** Choose the invoice template style for the issuing company. If a company-specific template exists for the billed company, it is selected automatically.
- **Invoice date**, **Due date**, and **Tip (optional)**.
- **Line items:** Click **Add item** to add custom lines or edit existing ones.
- **Notes** and **Terms and conditions**.

## Save as draft vs Save (issue)

- **Save as draft:** Saves the invoice in **Draft** status so you can keep editing it later. It cannot be printed or emailed as final yet.
- **Save:** Saves the invoice, marks it **Sent** (it can no longer be edited), and opens your browser's **Print / Save as PDF** dialog immediately.
```

2. Create `docs-site/src/content/docs/invoices/managing-and-printing-invoices.md`:

```markdown
---
title: Viewing, Printing & Voiding Invoices
description: Filtering the Invoices list, printing or saving PDFs, and permanently voiding Draft or Sent invoices.
sidebar:
  order: 2
---

## Finding invoices (`/invoices`)

![Invoices list with Show voided enabled](../../../assets/screenshots/18-invoices-list.png)

Use the toolbar above the **Invoices** table:

- **Search box:** Search by invoice number, billed-to name, or linked job client name (press **Enter** to apply; clear the box to reset).
- **Status:** Multi-select filter (`Draft`, `Sent`, `Partially Paid`, `Paid`, `Void`).
- **Bill From:** Filter by issuing company.
- **Billed To:** Filter by billed company or client.
- **Show voided:** Off by default. Turn this switch on to view voided invoices (shown dimmed in the table).

## Viewing and printing (`/invoices/show/<id>`)

![Invoice Show page with rendered preview](../../../assets/screenshots/19-invoice-show.png)

Open any invoice via the **View** (eye) button or by clicking an invoice link on a Cleaning Job:

- The **Status progress** bar at the top shows linked cleaning job dates alongside the invoice and payment milestones.
- Click **Print / Save as PDF** in the top-right to open the rendered invoice in the print dialog.
  - **Note:** **Print / Save as PDF** is disabled while an invoice is still in **Draft**. Issue the invoice first by opening **Edit** and clicking **Save**.
- When an invoice has more than 5 linked cleaning jobs, click **Show all N jobs** to expand the full list.

## Editing and voiding

- **Edit (pencil icon):** Available only on **Draft** invoices. Once an invoice is **Sent**, it is locked against editing.
- **Void (stop icon):** Available on **Draft** and **Sent** invoices.
  - Voiding is **permanent**—invoices are never deleted and invoice numbers are never reused.
  - Enter an optional **Reason** (up to 500 characters) and click **Void invoice**.
  - To void a **Paid** invoice, you must first click **Unmark paid** (see [Recording & Managing Payments](/invoices/recording-payments/)).
```

3. Create `docs-site/src/content/docs/invoices/recording-payments.md`:

```markdown
---
title: Recording & Managing Payments
description: Recording full or partial payments, checking payment history, and unmarking paid invoices.
sidebar:
  order: 3
---

## Recording a payment (`Mark paid`)

On any **Sent** or **Partially Paid** invoice (from the **Invoices** list or the **Show** page), click **Mark paid** (dollar icon):

![Record payment modal](../../../assets/screenshots/20-mark-paid-modal.png)

1. Review the summary card at the top: **Invoice total**, **Paid so far**, and **Remaining balance**.
2. Choose **Full payment** or **Partial payment**:
   - **Full payment:** Settles the entire remaining balance and changes the invoice status to **Paid**.
   - **Partial payment:** Enter a custom CAD amount or click a quick button (**25%**, **50%**, **75%** of the invoice total). If the payment leaves a balance above `$0.00`, the invoice status becomes **Partially Paid**; if it covers the full remaining balance, the status becomes **Paid**.
3. Fill in **Paid on** (date), and optionally **Method** (`Bank transfer`, `Cheque`, `Cash`, `Card`, `Other`), **Reference**, and **Note**.
4. Submit to record the payment.

## Payment history

On `/invoices/show/<id>` (for any non-draft invoice), the **Payments** section lists every recorded payment with its date, method, reference, note, and amount.

![Invoice payment history section](../../../assets/screenshots/21-invoice-payments-history.png)

## How invoice payments appear on Cleaning Jobs

The **Payment Status** column on the **Cleaning Jobs** list updates automatically based on the job's active (non-void) invoice:

| Cleaning Jobs badge  | Meaning                                                       |
| -------------------- | ------------------------------------------------------------- |
| **No Invoice**       | The job has no active invoice yet                             |
| **Draft Invoice**    | Linked to a **Draft** invoice                                 |
| **Awaiting Payment** | Linked to a **Sent** invoice with `$0` paid                   |
| **X% Downpayment**   | Linked to a **Partially Paid** (or Sent with partial) invoice |
| **Fully Paid**       | Linked to a **Paid** invoice                                  |

## Unmarking a paid invoice

If a **Paid** invoice was marked paid by mistake or needs to be voided:

1. Click **Unmark paid** on the invoice row or **Show** page.
2. Confirm the prompt: **It goes back to Sent and all recorded payments for this invoice will be cleared.**
3. The invoice returns to **Sent** status and all payment records on it are removed.
```

#### Step 9. Clients, Cleaners, Companies & Administration guides

1. Create `docs-site/src/content/docs/clients-cleaners-companies/clients.md`:

```markdown
---
title: Clients, Contacts & Properties
description: Managing clients, preferred cleaners, contacts, property addresses, and invoicing Done jobs from a client.
sidebar:
  order: 1
---

## Clients list (`/clients`)

![Clients list](../../../assets/screenshots/22-clients-list.png)

- **Search & filter:** Search clients by name, filter by **Company**, and sort by **Name** or **Company**.
- **Row details:** Shows the client's company tag, contacts (with clickable phone, Messenger, and WhatsApp icons), property addresses (with Google Maps links), and preferred cleaners.
- **Create invoice shortcut:** Click the **Create invoice** icon on a client row to select from that client's uninvoiced **Done** jobs and jump straight to `/invoices/create`.

## Creating a client (`/clients/create`)

- Enter **Name** _(required)_, choose **Company** _(required)_, and optionally pick **Preferred cleaners** (filtered to cleaners who work for that company).
- Optionally tick **Add a contact now** and/or **Add a property now** to create the first contact and property alongside the client.

## Editing a client (`/clients/edit/<id>`)

![Edit client page with contacts and properties](../../../assets/screenshots/23-client-edit.png)

- **Client details:** Update **Name**, **Company**, or **Preferred cleaners**. Note: changing the client's **Company** clears the **Preferred cleaners** selection so you can pick from the new company's cleaners.
- **Contacts section:** Pick an existing contact from the dropdown to update or delete it, or click **Add** to create another contact (`First name`, `Last name`, `Contact number`, `Messenger link`, `WhatsApp`).
- **Properties section:** Pick an existing property to update or delete it, or add a new property (`Property type`, optional `Square feet`, `Address line 1`, `Address line 2`, `City`, `Province / state`, `Postal code`, `Country code`, `Parking instructions`, and **Preview in Google Maps**).
- If you edit a contact or property and switch away without saving, Dispatch Tracker asks you to confirm before discarding your typed changes.
```

2. Create `docs-site/src/content/docs/clients-cleaners-companies/cleaners.md`:

```markdown
---
title: Cleaners & Capacity Hours
description: Managing cleaner rosters, company assignments, and capacity hour schedules.
sidebar:
  order: 2
---

## Cleaners list (`/cleaners`)

![Cleaners list](../../../assets/screenshots/24-cleaners-list.png)

- **Search & filter:** Search by cleaner name, or filter by **Company** (including **No company** to find unassigned cleaners). Both filters stay in the URL.
- **Companies column:** Displays a colored tag for each company the cleaner works for. Admins can click the `×` on a tag to remove the cleaner from that company (with confirmation).
- **Hours column:** Shows the cleaner's active capacity hours for today (in your Profile time zone), or **Set hours** / **Not set**.

## Creating and editing cleaners

- **Create (`/cleaners/create`):** Enter **First name** _(required)_, optional **Middle name**, **Last name** _(required)_, select one or more **Companies**, and set initial **Capacity hours** (with **Effective from** and optional **Effective until**).
- **Edit (`/cleaners/edit/<id>`):** Update the cleaner's name or company links.

## Managing capacity hours (`Hours` modal)

Click the link in the **Hours** column on any cleaner row to open the **Capacity hours** modal:

![Capacity hours modal](../../../assets/screenshots/25-cleaner-hours-modal.png)

- Shows the cleaner's **Current capacity** and existing effective date periods.
- Enter new hours and choose an **Effective from** date (plus an optional **Effective until** date for temporary overrides, such as vacation or reduced availability).
- Cancelled cleaning jobs are automatically excluded when calculating cleaner utilization against capacity hours.
```

3. Create `docs-site/src/content/docs/clients-cleaners-companies/companies.md`:

```markdown
---
title: Companies, Billing Details & Subcontractors
description: Switching the default company, setting billing details and GST, and configuring subcontractor relationships.
sidebar:
  order: 3
---

## Companies list (`/companies`)

![Companies list](../../../assets/screenshots/26-companies-list.png)

- **Default company:** Admins and Super Admins can pick the **Default company** in the dropdown above the table. New invoices fall back to this company as the issuer when the signed-in user does not have a company set on their profile.
- **Columns:** Displays company **Name** (in its color pill), **Default** badge, **Subcontractor** (`Yes` / `No`), **Works for**, **Sub-contractors**, **Email**, **Invoice** email, **Address** (Google Maps link), **Contact** methods, and **GST** percentage.

## Creating and editing a company (`/companies/create`, `/companies/edit/<id>`)

![Edit company form](../../../assets/screenshots/27-company-edit.png)

- **Identity:** **Name** _(required)_ and **Color** _(required)_ for the company pill across the app.
- **Subcontractor relationships:**
  - **Works for companies:** Select parent companies this company subcontracts for.
  - **Sub-contractors:** Select subcontractor companies that work for this company.
  - **Important rule:** A company with **Sub-contractors** cannot work for another company, and a company that **Works for** another company cannot have subcontractors—when one field has selections, the other hides automatically.
- **Contact methods:** **Email**, **Contact number**, **Messenger link**, **WhatsApp**.
- **Billing details:** **Billing name**, **Invoice email**, **GST percent**, **Address line 1**, **Address line 2**, **City**, **Province or state**, **Postal code**, and **Country code**. These appear on issued invoices when the company is selected as **Issued by** or **Bill to**.
```

4. Create `docs-site/src/content/docs/administration/reference-lists.md`:

```markdown
---
title: Reference Lists & Workflow Setup
description: Configuring cleaning types, statuses, recurring types, property areas, and checklist items.
sidebar:
  order: 1
---

Admins and Super Admins configure the shared options used across Cleaning Jobs and Properties from these sidebar screens. Users with the `User` role can view them read-only.

| Screen                | Route                | What you configure                           | Special features                                |
| --------------------- | -------------------- | -------------------------------------------- | ----------------------------------------------- |
| **Cleaning types**    | `/cleaning-types`    | Service categories (e.g. Standard, Move-Out) | Name + pill **Color**                           |
| **Cleaning statuses** | `/cleaning-statuses` | Job workflow stages                          | Name + pill **Color** + drag-and-drop row order |
| **Recurring types**   | `/recurring-types`   | Cadence options (e.g. Weekly, Bi-weekly)     | Name + pill **Color** + drag-and-drop row order |
| **Areas**             | `/areas`             | Room/area names and descriptions             | Search by name or description                   |
| **Items**             | `/items`             | Cleaning item names and descriptions         | Search by name or description                   |

## Reordering statuses and recurring types

On **Cleaning statuses** and **Recurring types**, Admins can click **Reorder**, drag rows to change `sort_order`, and click **Save**. That order controls how options appear in dropdowns across the Cleaning Jobs screens.

![Cleaning statuses in Reorder mode](../../../assets/screenshots/28-cleaning-statuses.png)

:::caution[Keep core job statuses intact]
Built-in job workflows (`Booked`, `Confirmed`, `In Progress`, `Done`, `Cancelled`) drive the **Status progress** stepper, **Post-Done Checks**, **Invoice** eligibility, and **Reschedule** rules. Avoid renaming or deleting those core statuses.
:::
```

5. Create `docs-site/src/content/docs/administration/user-management.md`:

```markdown
---
title: User Management (Super Admin)
description: Assigning roles and companies to registered users from the Users page.
sidebar:
  order: 2
---

Only accounts with the **Super Admin** role can see **Users** (`/users`) in the sidebar.

![Users list for Super Admin](../../../assets/screenshots/29-users-list.png)

## Reviewing new sign-ups

When someone registers and confirms their email, they appear in the **Users** table with a **`No role`** badge and cannot view any pages until you assign them a role.

## Editing a user (`/users/edit/<id>`)

![Edit user role and company](../../../assets/screenshots/30-user-edit.png)

Click the **Edit** (pencil) button on a user row to set:

- **Display name** _(optional, max 100 characters)_: Shown in the top-right header and welcome greeting.
- **Role** _(required)_: Choose **User**, **Admin**, or **Super Admin** (see [Roles & Permissions](/getting-started/roles-and-permissions/)).
  - **Rule:** You cannot change your own role (`Role` is disabled when editing your own user record).
- **Company** _(optional)_: Assign the user's primary company. When this user creates an invoice, **Issued by** defaults to their assigned company.
```

**Gate:** `pnpm --filter @dispatch-tracker/docs check && pnpm docs:build`
**Expect:** `astro check` exits `0`, and `astro build` builds `docs-site/dist/` with Pagefind search index and all 30 optimized screenshots with zero missing-asset errors.

---

### Phase 4: CI check, repo documentation, and final checks

#### Step 10. Update CI, `README.md`, and `AGENTS.md`

1. Edit `.github/workflows/ci.yml`:

Find:

```yaml
paths-ignore:
  - '.agents/**'
  - '.claude/**'
  - 'docs/**'
  - '**/*.md'
```

Replace with:

```yaml
paths-ignore:
  - '.agents/**'
  - '.claude/**'
  - 'docs/**'
  - 'docs-site/**'
  - '**/*.md'
```

Find:

```yaml
outputs:
  code: ${{ steps.filter.outputs.code }}
steps:
  - uses: actions/checkout@v4

  - uses: dorny/paths-filter@v3
    id: filter
    with:
      predicate-quantifier: every
      filters: |
        code:
          - '**'
          - '!.agents/**'
          - '!.claude/**'
          - '!docs/**'
          - '!**/*.md'
```

Replace with:

```yaml
outputs:
  code: ${{ steps.code-filter.outputs.code }}
  docs: ${{ steps.docs-filter.outputs.docs }}
steps:
  - uses: actions/checkout@v4

  - uses: dorny/paths-filter@v3
    id: docs-filter
    with:
      predicate-quantifier: any
      filters: |
        docs:
          - 'docs-site/**'
          - 'pnpm-workspace.yaml'
          - 'pnpm-lock.yaml'
          - 'package.json'

  - uses: dorny/paths-filter@v3
    id: code-filter
    with:
      predicate-quantifier: every
      filters: |
        code:
          - '**'
          - '!.agents/**'
          - '!.claude/**'
          - '!docs/**'
          - '!docs-site/**'
          - '!**/*.md'
```

Find:

```yaml
# Fast, offline checks. Runs in parallel with `db-and-e2e`.
lint-and-unit:
```

Replace with:

```yaml
# Fast static build & type check for the Astro Starlight end-user docs site.
docs-build:
  needs: changes
  if: needs.changes.outputs.docs == 'true'
  runs-on: ubuntu-latest
  timeout-minutes: 10
  steps:
    - uses: actions/checkout@v4

    - uses: pnpm/action-setup@v4
      with:
        version: 10

    - uses: actions/setup-node@v4
      with:
        node-version: 24
        cache: pnpm

    - run: pnpm install --frozen-lockfile

    - name: Check and build user docs
      run: |
        pnpm --filter @dispatch-tracker/docs check
        pnpm docs:build

# Fast, offline checks. Runs in parallel with `db-and-e2e`.
lint-and-unit:
```

2. Edit `README.md`:

Find:

```markdown
| `pnpm test:all` | Lint, typecheck, unit, db, fn and e2e |
```

Replace with:

```markdown
| `pnpm test:all` | Lint, typecheck, unit, db, fn and e2e |
| `pnpm docs:dev` | Start the Astro Starlight end-user documentation site |
| `pnpm docs:build` | Build the Astro Starlight end-user documentation site |
| `pnpm docs:serve` | Preview the built Astro Starlight documentation site |
| `pnpm docs:screenshots` | Capture Starlight screenshots with Playwright |
```

3. Edit `AGENTS.md`:

Find:

```text
e2e/                           Playwright specs, global.setup.ts (one sign-in per role), constants.ts and the Frankfurter stub
```

Replace with:

```text
docs-site/                     Astro Starlight end-user documentation site (`pnpm docs:dev` / `pnpm docs:build`)
e2e/                           Playwright specs, global.setup.ts (one sign-in per role), constants.ts and the Frankfurter stub, plus `e2e/docs/` screenshot capture (`pnpm docs:screenshots`)
```

---

### Phase 5: Cloudflare Pages UAT & Prod deployment

#### Step 11. Create `deploy-docs-uat.yml` and `deploy-docs-prod.yml`

1. Create `.github/workflows/deploy-docs-uat.yml` in full:

```yaml
name: deploy-docs-uat

# Deploys the Astro Starlight user-guide site to the UAT Cloudflare Pages project
# whenever docs-site or workspace dependencies change on main, or when run manually.
on:
  push:
    branches: [main]
    paths:
      - 'docs-site/**'
      - 'pnpm-workspace.yaml'
      - 'pnpm-lock.yaml'
      - 'package.json'
  workflow_dispatch:

concurrency:
  group: deploy-docs-uat
  cancel-in-progress: false

permissions:
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    environment: uat
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4
        with:
          version: 10

      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm

      - run: pnpm install --frozen-lockfile

      - name: Check and build UAT docs
        env:
          DOCS_SITE_URL: ${{ vars.DOCS_SITE_URL }}
        run: |
          pnpm --filter @dispatch-tracker/docs check
          pnpm docs:build

      - name: Deploy to Cloudflare Pages (UAT)
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy docs-site/dist --project-name=${{ vars.CLOUDFLARE_DOCS_PAGES_PROJECT }} --branch=main --commit-dirty=true

      - name: Smoke check
        env:
          DOCS_SITE_URL: ${{ vars.DOCS_SITE_URL }}
          CLOUDFLARE_DOCS_PAGES_PROJECT: ${{ vars.CLOUDFLARE_DOCS_PAGES_PROJECT }}
        run: |
          target="${DOCS_SITE_URL:-https://${CLOUDFLARE_DOCS_PAGES_PROJECT}.pages.dev}"
          curl --fail --silent --show-error --retry 5 --retry-delay 5 "$target" > /dev/null
```

2. Create `.github/workflows/deploy-docs-prod.yml` in full:

```yaml
name: deploy-docs-prod

# Deploys the Astro Starlight user-guide site to the Prod Cloudflare Pages project
# when a release tag (v*) is pushed from main, or when run manually.
on:
  push:
    tags:
      - 'v*'
  workflow_dispatch:

concurrency:
  group: deploy-docs-prod
  cancel-in-progress: false

permissions:
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    environment: prod
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4
        with:
          version: 10

      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm

      - run: pnpm install --frozen-lockfile

      - name: Check and build Prod docs
        env:
          DOCS_SITE_URL: ${{ vars.DOCS_SITE_URL }}
        run: |
          pnpm --filter @dispatch-tracker/docs check
          pnpm docs:build

      - name: Deploy to Cloudflare Pages (Prod)
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy docs-site/dist --project-name=${{ vars.CLOUDFLARE_DOCS_PAGES_PROJECT }} --branch=main --commit-dirty=true

      - name: Smoke check
        env:
          DOCS_SITE_URL: ${{ vars.DOCS_SITE_URL }}
          CLOUDFLARE_DOCS_PAGES_PROJECT: ${{ vars.CLOUDFLARE_DOCS_PAGES_PROJECT }}
        run: |
          target="${DOCS_SITE_URL:-https://${CLOUDFLARE_DOCS_PAGES_PROJECT}.pages.dev}"
          curl --fail --silent --show-error --retry 5 --retry-delay 5 "$target" > /dev/null
```

#### Step 12. Document the UAT & Prod docs workflows in `docs/deployment.md`

Edit `docs/deployment.md`:

Find:

```markdown
| `deploy-uat` | `ci` succeeds on a push to `main`, or run by hand | Links the UAT project, prints pending migrations in the job summary, runs `db push`, deploys the edge function, builds with the UAT environment, deploys to Cloudflare Pages, checks the site answers. |
```

Replace with:

```markdown
| `deploy-uat` | `ci` succeeds on a push to `main`, or run by hand | Links the UAT project, prints pending migrations in the job summary, runs `db push`, deploys the edge function, builds with the UAT environment, deploys to Cloudflare Pages, checks the site answers. |
| `deploy-docs-uat` | push to `main` touching `docs-site/**`, or run by hand | Checks and builds `docs-site/` (`astro check` + `pnpm docs:build`) and deploys `docs-site/dist` to the UAT Cloudflare Pages docs project (`CLOUDFLARE_DOCS_PAGES_PROJECT`). |
| `deploy-docs-prod` | push of a `v*` tag, or run by hand | Checks and builds `docs-site/` and deploys `docs-site/dist` to the Prod Cloudflare Pages docs project (`CLOUDFLARE_DOCS_PAGES_PROJECT` in the `prod` environment). |
```

Find:

```markdown
| Variable | `CLOUDFLARE_PAGES_PROJECT` | the Pages project name (`dispatch-tracker-uat`) |
| Variable | `BACKUP_AGE_PUBLIC_KEY` | the **public** age key (see below) |
```

Replace with:

```markdown
| Variable | `CLOUDFLARE_PAGES_PROJECT` | the Pages project name (`dispatch-tracker-uat`) |
| Variable | `CLOUDFLARE_DOCS_PAGES_PROJECT` | the Pages project name for the user-guide docs (`dispatch-tracker-docs-uat` / `dispatch-tracker-docs`) |
| Variable | `DOCS_SITE_URL` | _(optional)_ full canonical URL of the docs site if using a custom domain |
| Variable | `BACKUP_AGE_PUBLIC_KEY` | the **public** age key (see below) |
```

**Gate:** `pnpm format -- .github/workflows/ci.yml .github/workflows/deploy-docs-uat.yml .github/workflows/deploy-docs-prod.yml docs/deployment.md && pnpm format:check`
**Expect:** All workflow YAML files and `docs/deployment.md` pass Prettier formatting with exit code `0`.

#### Step 13. Final verification across docs and app

```bash
pnpm --filter @dispatch-tracker/docs check
pnpm docs:build
pnpm format -- docs-site e2e/docs/screenshots.docs.ts playwright.docs.config.ts .github/workflows/ci.yml .github/workflows/deploy-docs-uat.yml .github/workflows/deploy-docs-prod.yml docs/deployment.md README.md AGENTS.md package.json pnpm-workspace.yaml eslint.config.js
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
```

**Gate:** Run all commands above.
**Expect:** `astro check` exits `0`; `pnpm docs:build` writes `docs-site/dist/` with Pagefind search and all 30 optimized screenshots; `format:check`, `lint`, `typecheck`, and `vitest` (`pnpm test`) all pass with exit code `0`.

---

## Rollback

- Remove `docs-site/`, `playwright.docs.config.ts`, `e2e/docs/`, `.github/workflows/deploy-docs-uat.yml`, and `.github/workflows/deploy-docs-prod.yml`; revert `pnpm-workspace.yaml` to `packages: []`; and revert `.gitignore`, `.prettierignore`, `eslint.config.js`, `package.json`, `.github/workflows/ci.yml`, `docs/deployment.md`, `README.md`, and `AGENTS.md` before running `pnpm install` to restore the original `pnpm-lock.yaml`.

## Conventional commits

- **Branch:** `feat/T3C-D125-Docs-Site`
- **PR title:** `feat(docs): add Astro Starlight end-user documentation site`
- **Commits (ordered):**
  1. `build(docs): scaffold Astro Starlight workspace and brand theme`
     - Stage: `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.gitignore`, `.prettierignore`, `eslint.config.js`, `package.json`, `docs-site/package.json`, `docs-site/tsconfig.json`, `docs-site/astro.config.mjs`, `docs-site/src/content.config.ts`, `docs-site/src/styles/custom.css`, `docs-site/public/`, `docs-site/src/assets/logo.svg`
     - Footer: `Refs: T3C-D125`
  2. `test(e2e): add Playwright docs screenshot generator`
     - Stage: `playwright.docs.config.ts`, `e2e/docs/screenshots.docs.ts`
     - Footer: `Refs: T3C-D125`
  3. `docs(user-guide): add end-user guides and captured screenshots`
     - Stage: `docs-site/src/content/docs/`, `docs-site/src/assets/screenshots/`
     - Footer: `Refs: T3C-D125`
  4. `ci(docs): add docs CI check, Cloudflare Pages UAT/Prod deploys, and repo docs`
     - Stage: `.github/workflows/ci.yml`, `.github/workflows/deploy-docs-uat.yml`, `.github/workflows/deploy-docs-prod.yml`, `docs/deployment.md`, `README.md`, `AGENTS.md`
     - Footer: `Refs: T3C-D125`
