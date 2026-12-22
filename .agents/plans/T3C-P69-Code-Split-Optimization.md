# T3C-P69 Load each feature's pages on demand (route code splitting)

> **Status: PENDING REVIEW.** Not approved for implementation until the owner removes this line.
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.
>
> **Branch:** start from `main` (at `c60b0c0` or newer, which already includes the Clients/Contacts consolidation, Invoices, and `T3C-S84`), so this change is its own PR.

## Why

- The production build is one JavaScript file: `dist/assets/index-*.js` was `2,267.23 kB` (`686.89 kB` gzipped) on `main` at `977ec19` (2026-12-09), and has grown to `2,347.28 kB` (`708.96 kB` gzipped) as of 2026-12-19 (`vite v8.3.8`, after Invoices and `T3C-S84`; Step 0 records `main`'s exact baseline on implementation day). Vite warns that the chunk is over 500 kB.
- Every page of every feature loads on the first visit, including pages the user never opens.
- **Limit of this change.** A trial build on 2026-12-09 that split the libraries out (not committed) gave: `@refinedev` `1,355 kB`, `antd` + `@ant-design` + `rc-*` `523 kB`, app code `390 kB`. So the libraries are roughly `1,880 kB` of the entry bundle, and route splitting can only remove part of the app code (plus any `antd` or library pieces only specific pages import, which move into shared lazy chunks). Expect a real but modest cut, not a halving. Cutting the library share is a different plan (out of scope).
- Measured 2026-12-04 on the production build (Chromium, 4x CPU throttling): first load of the cleaning jobs list took about `2.4 s`. Safari reported lag on the same page. Most of the first load is parsing and running this one file.

## Facts (verified 2026-12-19)

1. `src/app/App.tsx` line 9 is `import { App as AntApp, ConfigProvider } from 'antd'`. Line 10 is `import { Fragment } from 'react'`. Line 12 is `import { features } from '@/app/features'`. Line 55 is `                      <RoleOutlet />` (22 spaces of indent), inside `<div className="app-content">`. Nothing in `App.tsx` uses `Suspense` today. `src/app/RoleOutlet.tsx` already shows an antd `Spin` while the identity loads.
2. `src/app/features.ts` imports the `routes` module of **12** features (`areasFeature`, `cleanersFeature`, `cleaningJobsFeature`, `cleaningStatusesFeature`, `cleaningTypesFeature`, `clientsFeature`, `companiesFeature`, `dashboardFeature`, `invoicesFeature`, `itemsFeature`, `profileFeature`, `usersFeature`). Each `routes` module is imported eagerly when `features.ts` loads, so every feature's page components are bundled into the entry chunk.
3. Each `src/features/<feature>/routes.tsx` imports its pages directly as named imports (**34** page imports across **12** files, from `grep -n "pages/" src/features/*/routes.tsx`). No `routes.tsx` imports from `'react'` today. Outside the 12 `routes.tsx` files, the only imports matching `pages/` in `src/` are page unit tests (`*.test.tsx`), the 3 route tests, and `src/features/cleaning-jobs/pages/CleaningJobList.tsx` importing its own CSS, so nothing else pulls a page into the entry chunk.
4. `src/features/<feature>/routes.tsx` also exports the `resource` object (`name`, `list`, `create`, `edit`, `show`, `meta`). That object is small and stays eager because the sidebar needs it on load.
5. The build tool is **Vite 8.3.x (Rolldown)** (`"vite": "^8.3.6"` in `package.json`, `vite v8.3.8` installed). `vite.config.ts` has no `build` section; lines 14–16 are `test: {` / `environment: 'jsdom',` / `include: ['src/**/*.test.{ts,tsx}'],`. Vite's chunk warning names `build.rolldownOptions.output.codeSplitting` and `build.chunkSizeWarningLimit`; `manualChunks` under `rollupOptions` is not the Vite 8 way.
6. Three route tests exist (`find src -name "routes.test.*"`):
   - `src/features/cleaning-jobs/routes.test.tsx` (lines 1–4 imports, lines 36–42 `renderAt`, lines 49–80 tests)
   - `src/features/invoices/routes.test.tsx` (lines 1–5 imports, lines 36–42 `renderAt`, lines 49–95 tests)
   - `src/features/profile/routes.test.tsx` (lines 1–23)
     All three mock their page modules with `vi.mock('@/features/.../pages/...', ...)` and query rendered headings synchronously with `screen.getByRole(...)`. `vi.mock` also intercepts dynamic `import()` of the same path.
7. `docs/architecture/` ends at `0022-Invoices.md`. The next free number is `0023` (checked again in Step 0 and Step 6). `AGENTS.md` line 107 (the last line under `## Architecture decisions`) is `- Clients list: [0021 Clients list function](docs/architecture/0021-Clients-List-Function.md) (server-side search, sort and paging).`.

## Decisions already made (do not reopen)

- **Pages are loaded with `React.lazy`, inside each feature's `routes.tsx`.** The `resource` object and every route path stay exactly as they are. Only the page imports change.
- **One `Suspense` boundary, in `src/app/App.tsx`,** around `<RoleOutlet />`. Its fallback is a centred antd `Spin`, so a page that is still loading shows the spinner in the content area while the sidebar and header stay on screen.
- **Named exports are kept.** Each lazy import maps the module to a default export: `lazy(() => import('@/features/x/pages/Y').then((m) => ({ default: m.Y })))`.
- **No change to access control, data access or behaviour.** `CanAccess` wrappers and `Navigate` fallbacks stay where they are in each `routes.tsx`.
- **Layout, auth pages and shared code stay eager** (`ThemedLayout`, `AppHeader`, `RoleOutlet`, `/login`, `/register`, `/forgot-password`, `/update-password`). They are needed on initial render.
- **Route tests wrap `<Routes>` in `<Suspense fallback={null}>` and await `screen.findByRole`** so React 19 resolves mocked `React.lazy` pages cleanly without missing-Suspense warnings, while synchronous `CanAccess` call checks stay synchronous.
- **Branch from `main`, separate PR.** Other feature branches are not touched.

### Open questions (do not block)

1. **Vendor chunks.** After the route split, the entry chunk will still hold `antd` and Refine (roughly `1,880 kB`). Splitting them into their own chunks (Step 4, optional) helps caching across releases, not first-visit total bytes. A trial build already works with the config in Step 4. Should it be in this PR or a follow-up? **Default if unanswered:** leave `vite.config.ts` untouched (follow-up).
2. **Size target.** A `1,500 kB` entry-chunk target is not reachable while `antd` and Refine stay in the entry chunk (see Why). Step 4 therefore gates on "smaller than the Step 0 baseline" and records the exact sizes. The owner decides after the measurement whether a lower target needs another plan.

## Out of scope

- Splitting the feature modules into separate packages, or changing `src/app/features.ts` order (the sidebar order depends on it).
- Preloading pages on hover or on login. A later plan can add it if the first navigation to a page feels slow.
- Changing the list pages, their queries or their UI.
- Reducing `antd` or Refine size (tree-shaking, replacing components).
- Server-side rendering or any change to the build tool.

## Steps

### Step 0: Preconditions, branch and baseline

Run on `main`:

```bash
git status --short && git branch --show-current && ls docs/architecture && pnpm build
```

Expect:

- Branch is `main` (or create the branch from `main` right after checking).
- The only pre-existing workspace dirt (if any) is unrelated (`deno.lock`, `package.json`, `.claude/plans/`, `.claude/pr/`, `e2e/demo/`, `playwright.demo.config.ts`) — never stage or overwrite them.
- `docs/architecture` ends at `0022-Invoices.md` (if `0023-*` already exists, **stop and report**).
- `pnpm build` exits `0` and prints `dist/assets/index-*.js` size in kB and gzipped kB. Record the exact baseline in the Results section at the end of this plan before continuing.

Then create the branch from `main`:

```bash
git switch -c refactor/T3C-P69-Code-Split-Optimization
```

### Step 1: Suspense boundary in `src/app/App.tsx`

Edit `src/app/App.tsx` with these three exact replacements:

1. Find:

```tsx
import { App as AntApp, ConfigProvider } from 'antd'
import { Fragment } from 'react'
```

Replace with:

```tsx
import { App as AntApp, ConfigProvider, Spin } from 'antd'
import { Fragment, Suspense } from 'react'
```

2. Find (lines 54–56; keep the existing 20-space indentation on `<div className="app-content">`):

```tsx
<div className="app-content">
  <RoleOutlet />
</div>
```

Replace with:

```tsx
<div className="app-content">
  <Suspense
    fallback={
      <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
        <Spin size="large" />
      </div>
    }
  >
    <RoleOutlet />
  </Suspense>
</div>
```

Gate:

```bash
pnpm lint && pnpm typecheck && pnpm format:check
```

Expect: all three exit `0` (report if `format:check` flags only untouched files; `src/app/App.tsx` must pass).

### Step 2: Lazy pages in all 12 `src/features/*/routes.tsx` files

Apply the exact find/replace below to each of the 12 files (34 page imports total). Keep every `resource`, `<Route>`, `<CanAccess>`, `<Navigate>`, `<Outlet>`, and comment unchanged.

#### 1. `src/features/areas/routes.tsx`

Find:

```tsx
import { EnvironmentOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { AreaList } from '@/features/areas/pages/AreaList'
import { AreaCreate } from '@/features/areas/pages/AreaCreate'
import { AreaEdit } from '@/features/areas/pages/AreaEdit'
```

Replace with:

```tsx
import { lazy } from 'react'
import { EnvironmentOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const AreaList = lazy(() =>
  import('@/features/areas/pages/AreaList').then((m) => ({ default: m.AreaList })),
)
const AreaCreate = lazy(() =>
  import('@/features/areas/pages/AreaCreate').then((m) => ({ default: m.AreaCreate })),
)
const AreaEdit = lazy(() =>
  import('@/features/areas/pages/AreaEdit').then((m) => ({ default: m.AreaEdit })),
)
```

#### 2. `src/features/cleaners/routes.tsx`

Find:

```tsx
import { UserOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { CleanerList } from '@/features/cleaners/pages/CleanerList'
import { CleanerCreate } from '@/features/cleaners/pages/CleanerCreate'
import { CleanerEdit } from '@/features/cleaners/pages/CleanerEdit'
import { CompanyCleanerCreate } from '@/features/cleaners/pages/CompanyCleanerCreate'
```

Replace with:

```tsx
import { lazy } from 'react'
import { UserOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const CleanerList = lazy(() =>
  import('@/features/cleaners/pages/CleanerList').then((m) => ({ default: m.CleanerList })),
)
const CleanerCreate = lazy(() =>
  import('@/features/cleaners/pages/CleanerCreate').then((m) => ({ default: m.CleanerCreate })),
)
const CleanerEdit = lazy(() =>
  import('@/features/cleaners/pages/CleanerEdit').then((m) => ({ default: m.CleanerEdit })),
)
const CompanyCleanerCreate = lazy(() =>
  import('@/features/cleaners/pages/CompanyCleanerCreate').then((m) => ({
    default: m.CompanyCleanerCreate,
  })),
)
```

#### 3. `src/features/cleaning-jobs/routes.tsx`

Find:

```tsx
import { CalendarOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'
import { CleaningJobEdit } from '@/features/cleaning-jobs/pages/CleaningJobEdit'
import { CleaningJobList } from '@/features/cleaning-jobs/pages/CleaningJobList'
import { CleaningJobShow } from '@/features/cleaning-jobs/pages/CleaningJobShow'
```

Replace with:

```tsx
import { lazy } from 'react'
import { CalendarOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const CleaningJobCreate = lazy(() =>
  import('@/features/cleaning-jobs/pages/CleaningJobCreate').then((m) => ({
    default: m.CleaningJobCreate,
  })),
)
const CleaningJobEdit = lazy(() =>
  import('@/features/cleaning-jobs/pages/CleaningJobEdit').then((m) => ({
    default: m.CleaningJobEdit,
  })),
)
const CleaningJobList = lazy(() =>
  import('@/features/cleaning-jobs/pages/CleaningJobList').then((m) => ({
    default: m.CleaningJobList,
  })),
)
const CleaningJobShow = lazy(() =>
  import('@/features/cleaning-jobs/pages/CleaningJobShow').then((m) => ({
    default: m.CleaningJobShow,
  })),
)
```

#### 4. `src/features/cleaning-statuses/routes.tsx`

Find:

```tsx
import { ClockCircleOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { CleaningStatusList } from '@/features/cleaning-statuses/pages/CleaningStatusList'
import { CleaningStatusCreate } from '@/features/cleaning-statuses/pages/CleaningStatusCreate'
import { CleaningStatusEdit } from '@/features/cleaning-statuses/pages/CleaningStatusEdit'
```

Replace with:

```tsx
import { lazy } from 'react'
import { ClockCircleOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const CleaningStatusList = lazy(() =>
  import('@/features/cleaning-statuses/pages/CleaningStatusList').then((m) => ({
    default: m.CleaningStatusList,
  })),
)
const CleaningStatusCreate = lazy(() =>
  import('@/features/cleaning-statuses/pages/CleaningStatusCreate').then((m) => ({
    default: m.CleaningStatusCreate,
  })),
)
const CleaningStatusEdit = lazy(() =>
  import('@/features/cleaning-statuses/pages/CleaningStatusEdit').then((m) => ({
    default: m.CleaningStatusEdit,
  })),
)
```

#### 5. `src/features/cleaning-types/routes.tsx`

Find:

```tsx
import { TagsOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { CleaningTypeList } from '@/features/cleaning-types/pages/CleaningTypeList'
import { CleaningTypeCreate } from '@/features/cleaning-types/pages/CleaningTypeCreate'
import { CleaningTypeEdit } from '@/features/cleaning-types/pages/CleaningTypeEdit'
```

Replace with:

```tsx
import { lazy } from 'react'
import { TagsOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const CleaningTypeList = lazy(() =>
  import('@/features/cleaning-types/pages/CleaningTypeList').then((m) => ({
    default: m.CleaningTypeList,
  })),
)
const CleaningTypeCreate = lazy(() =>
  import('@/features/cleaning-types/pages/CleaningTypeCreate').then((m) => ({
    default: m.CleaningTypeCreate,
  })),
)
const CleaningTypeEdit = lazy(() =>
  import('@/features/cleaning-types/pages/CleaningTypeEdit').then((m) => ({
    default: m.CleaningTypeEdit,
  })),
)
```

#### 6. `src/features/clients/routes.tsx`

Find:

```tsx
import { SolutionOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { ClientList } from '@/features/clients/pages/ClientList'
import { ClientCreate } from '@/features/clients/pages/ClientCreate'
import { ClientEdit } from '@/features/clients/pages/ClientEdit'
```

Replace with:

```tsx
import { lazy } from 'react'
import { SolutionOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const ClientList = lazy(() =>
  import('@/features/clients/pages/ClientList').then((m) => ({ default: m.ClientList })),
)
const ClientCreate = lazy(() =>
  import('@/features/clients/pages/ClientCreate').then((m) => ({ default: m.ClientCreate })),
)
const ClientEdit = lazy(() =>
  import('@/features/clients/pages/ClientEdit').then((m) => ({ default: m.ClientEdit })),
)
```

#### 7. `src/features/companies/routes.tsx`

Find:

```tsx
import { ShopOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { CompanyList } from '@/features/companies/pages/CompanyList'
import { CompanyCreate } from '@/features/companies/pages/CompanyCreate'
import { CompanyEdit } from '@/features/companies/pages/CompanyEdit'
```

Replace with:

```tsx
import { lazy } from 'react'
import { ShopOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const CompanyList = lazy(() =>
  import('@/features/companies/pages/CompanyList').then((m) => ({ default: m.CompanyList })),
)
const CompanyCreate = lazy(() =>
  import('@/features/companies/pages/CompanyCreate').then((m) => ({ default: m.CompanyCreate })),
)
const CompanyEdit = lazy(() =>
  import('@/features/companies/pages/CompanyEdit').then((m) => ({ default: m.CompanyEdit })),
)
```

#### 8. `src/features/dashboard/routes.tsx`

Find:

```tsx
import { DashboardOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage'
```

Replace with:

```tsx
import { lazy } from 'react'
import { DashboardOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const DashboardPage = lazy(() =>
  import('@/features/dashboard/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
```

#### 9. `src/features/invoices/routes.tsx`

Find:

```tsx
import { FileTextOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { InvoiceCreate } from '@/features/invoices/pages/InvoiceCreate'
import { InvoiceEdit } from '@/features/invoices/pages/InvoiceEdit'
import { InvoiceList } from '@/features/invoices/pages/InvoiceList'
import { InvoiceShow } from '@/features/invoices/pages/InvoiceShow'
```

Replace with:

```tsx
import { lazy } from 'react'
import { FileTextOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const InvoiceCreate = lazy(() =>
  import('@/features/invoices/pages/InvoiceCreate').then((m) => ({ default: m.InvoiceCreate })),
)
const InvoiceEdit = lazy(() =>
  import('@/features/invoices/pages/InvoiceEdit').then((m) => ({ default: m.InvoiceEdit })),
)
const InvoiceList = lazy(() =>
  import('@/features/invoices/pages/InvoiceList').then((m) => ({ default: m.InvoiceList })),
)
const InvoiceShow = lazy(() =>
  import('@/features/invoices/pages/InvoiceShow').then((m) => ({ default: m.InvoiceShow })),
)
```

#### 10. `src/features/items/routes.tsx`

Find:

```tsx
import { ToolOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { ItemList } from '@/features/items/pages/ItemList'
import { ItemCreate } from '@/features/items/pages/ItemCreate'
import { ItemEdit } from '@/features/items/pages/ItemEdit'
```

Replace with:

```tsx
import { lazy } from 'react'
import { ToolOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const ItemList = lazy(() =>
  import('@/features/items/pages/ItemList').then((m) => ({ default: m.ItemList })),
)
const ItemCreate = lazy(() =>
  import('@/features/items/pages/ItemCreate').then((m) => ({ default: m.ItemCreate })),
)
const ItemEdit = lazy(() =>
  import('@/features/items/pages/ItemEdit').then((m) => ({ default: m.ItemEdit })),
)
```

#### 11. `src/features/profile/routes.tsx`

Find:

```tsx
import { UserOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { ProfileShow } from '@/features/profile/pages/ProfileShow'
```

Replace with:

```tsx
import { lazy } from 'react'
import { UserOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const ProfileShow = lazy(() =>
  import('@/features/profile/pages/ProfileShow').then((m) => ({ default: m.ProfileShow })),
)
```

#### 12. `src/features/users/routes.tsx`

Find:

```tsx
import { TeamOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Outlet, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { UserEdit } from '@/features/users/pages/UserEdit'
import { UserList } from '@/features/users/pages/UserList'
```

Replace with:

```tsx
import { lazy } from 'react'
import { TeamOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Outlet, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const UserEdit = lazy(() =>
  import('@/features/users/pages/UserEdit').then((m) => ({ default: m.UserEdit })),
)
const UserList = lazy(() =>
  import('@/features/users/pages/UserList').then((m) => ({ default: m.UserList })),
)
```

Gate:

```bash
grep -rn "pages/" src/features/*/routes.tsx && pnpm lint && pnpm typecheck && pnpm format:check
```

Expect: every `pages/` line in `src/features/*/routes.tsx` is a `import('@/features/...')` inside `lazy(...)` (no static `import { ... } from '@/features/.../pages/...'` lines remain), and `lint`, `typecheck`, and `format:check` pass with no errors on the 13 modified files.

Commit: `refactor(web): load feature pages on demand` (stage `src/app/App.tsx` and all 12 `src/features/*/routes.tsx` explicitly).

### Step 3: Route tests wrap in `<Suspense>` and wait for lazy pages

Edit all three route test files (`cleaning-jobs`, `invoices`, `profile`). Note that in the redirect tests (`sends someone who may not create ... back to the list`), `expect(screen.queryByRole(...)).toBeNull()` must run **after** `await screen.findByRole(...)` so the lazy fallback list page has loaded first.

#### 1. `src/features/cleaning-jobs/routes.test.tsx`

Find:

```tsx
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
```

Replace with:

```tsx
import { render, screen } from '@testing-library/react'
import { Suspense, type ReactNode } from 'react'
```

Find:

```tsx
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>{cleaningJobsFeature.routes}</Routes>
    </MemoryRouter>,
  )
}
```

Replace with:

```tsx
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Suspense fallback={null}>
        <Routes>{cleaningJobsFeature.routes}</Routes>
      </Suspense>
    </MemoryRouter>,
  )
}
```

Find:

```tsx
  it('shows the form to someone who may create jobs', () => {
    access.allowed = true
    renderAt('/cleaning-jobs/create')
    expect(screen.getByRole('heading', { name: 'Create cleaning job form' })).toBeInTheDocument()
  })

  it('sends someone who may not create jobs back to the list, without showing the form', () => {
    access.allowed = false
    renderAt('/cleaning-jobs/create')
    expect(screen.queryByRole('heading', { name: 'Create cleaning job form' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Cleaning Jobs list' })).toBeInTheDocument()
  })

  it('leaves the list itself open to everyone', () => {
    access.allowed = false
    renderAt('/cleaning-jobs')
    expect(screen.getByRole('heading', { name: 'Cleaning Jobs list' })).toBeInTheDocument()
  })
})

describe('cleaning jobs routes: show page', () => {
  it('shows one job to a User, who may not edit it', () => {
    access.allowed = false
    renderAt('/cleaning-jobs/show/x')
    expect(screen.getByRole('heading', { name: 'Show cleaning job' })).toBeInTheDocument()
  })
})
```

Replace with:

```tsx
  it('shows the form to someone who may create jobs', async () => {
    access.allowed = true
    renderAt('/cleaning-jobs/create')
    expect(
      await screen.findByRole('heading', { name: 'Create cleaning job form' }),
    ).toBeInTheDocument()
  })

  it('sends someone who may not create jobs back to the list, without showing the form', async () => {
    access.allowed = false
    renderAt('/cleaning-jobs/create')
    expect(await screen.findByRole('heading', { name: 'Cleaning Jobs list' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Create cleaning job form' })).toBeNull()
  })

  it('leaves the list itself open to everyone', async () => {
    access.allowed = false
    renderAt('/cleaning-jobs')
    expect(await screen.findByRole('heading', { name: 'Cleaning Jobs list' })).toBeInTheDocument()
  })
})

describe('cleaning jobs routes: show page', () => {
  it('shows one job to a User, who may not edit it', async () => {
    access.allowed = false
    renderAt('/cleaning-jobs/show/x')
    expect(await screen.findByRole('heading', { name: 'Show cleaning job' })).toBeInTheDocument()
  })
})
```

#### 2. `src/features/invoices/routes.test.tsx`

Find:

```tsx
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
```

Replace with:

```tsx
import { render, screen } from '@testing-library/react'
import { Suspense, type ReactNode } from 'react'
```

Find:

```tsx
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>{invoicesFeature.routes}</Routes>
    </MemoryRouter>,
  )
}
```

Replace with:

```tsx
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Suspense fallback={null}>
        <Routes>{invoicesFeature.routes}</Routes>
      </Suspense>
    </MemoryRouter>,
  )
}
```

Find:

```tsx
it('shows the create form to someone who may create invoices', () => {
  access.allowed = true
  renderAt('/invoices/create')
  expect(access.calls).toContainEqual({ resource: 'invoices', action: 'create' })
  expect(screen.getByRole('heading', { name: 'Create invoice form' })).toBeInTheDocument()
})

it('sends someone who may not create invoices back to the list', () => {
  access.allowed = false
  renderAt('/invoices/create')
  expect(screen.queryByRole('heading', { name: 'Create invoice form' })).toBeNull()
  expect(screen.getByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
})

it('shows the edit form to someone who may edit invoices, and the list to anyone else', () => {
  access.allowed = true
  const { unmount } = renderAt('/invoices/edit/i1')
  expect(access.calls).toContainEqual({ resource: 'invoices', action: 'edit' })
  expect(screen.getByRole('heading', { name: 'Edit invoice form' })).toBeInTheDocument()
  unmount()
  access.allowed = false
  renderAt('/invoices/edit/i1')
  expect(screen.getByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
})

it('shows one invoice to anyone, a User included', () => {
  access.allowed = false
  renderAt('/invoices/show/i1')
  expect(screen.getByRole('heading', { name: 'Invoice page' })).toBeInTheDocument()
})

it('opens the list to everyone', () => {
  access.allowed = false
  renderAt('/invoices')
  expect(screen.getByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
})
```

Replace with:

```tsx
it('shows the create form to someone who may create invoices', async () => {
  access.allowed = true
  renderAt('/invoices/create')
  expect(access.calls).toContainEqual({ resource: 'invoices', action: 'create' })
  expect(await screen.findByRole('heading', { name: 'Create invoice form' })).toBeInTheDocument()
})

it('sends someone who may not create invoices back to the list', async () => {
  access.allowed = false
  renderAt('/invoices/create')
  expect(await screen.findByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Create invoice form' })).toBeNull()
})

it('shows the edit form to someone who may edit invoices, and the list to anyone else', async () => {
  access.allowed = true
  const { unmount } = renderAt('/invoices/edit/i1')
  expect(access.calls).toContainEqual({ resource: 'invoices', action: 'edit' })
  expect(await screen.findByRole('heading', { name: 'Edit invoice form' })).toBeInTheDocument()
  unmount()
  access.allowed = false
  renderAt('/invoices/edit/i1')
  expect(await screen.findByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
})

it('shows one invoice to anyone, a User included', async () => {
  access.allowed = false
  renderAt('/invoices/show/i1')
  expect(await screen.findByRole('heading', { name: 'Invoice page' })).toBeInTheDocument()
})

it('opens the list to everyone', async () => {
  access.allowed = false
  renderAt('/invoices')
  expect(await screen.findByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
})
```

#### 3. `src/features/profile/routes.test.tsx`

Find:

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { profileFeature } from '@/features/profile/routes'

vi.mock('@/features/profile/pages/ProfileShow', () => ({
  ProfileShow: () => <h1>Profile page</h1>,
}))

describe('profile routes', () => {
  it('opens the profile page at /profile', () => {
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <Routes>{profileFeature.routes}</Routes>
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Profile page' })).toBeInTheDocument()
  })
```

Replace with:

```tsx
import { render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { MemoryRouter, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { profileFeature } from '@/features/profile/routes'

vi.mock('@/features/profile/pages/ProfileShow', () => ({
  ProfileShow: () => <h1>Profile page</h1>,
}))

describe('profile routes', () => {
  it('opens the profile page at /profile', async () => {
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <Suspense fallback={null}>
          <Routes>{profileFeature.routes}</Routes>
        </Suspense>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Profile page' })).toBeInTheDocument()
  })
```

Gate:

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaning-jobs/routes.test.tsx src/features/invoices/routes.test.tsx src/features/profile/routes.test.tsx && pnpm lint && pnpm typecheck && pnpm format:check
```

Expect: all three route test files pass without `.env.local` or React act/Suspense warnings, and `lint`, `typecheck`, and `format:check` pass on the 3 modified test files.

Commit: `test(web): wait for lazy pages in route tests` (stage the 3 `routes.test.tsx` files explicitly).

### Step 4: Measure, then decide on vendor chunks

```bash
pnpm build
```

Record in the Results section: the size and gzipped size of `dist/assets/index-*.js` and the count/sizes of the lazy page chunks in `dist/assets/*.js`.

Expect: one `index-*.js` entry chunk **smaller than the Step 0 baseline**, plus lazy `.js` chunks for the split pages (and a small lazy `.css` chunk for `CleaningJobList`). If the entry chunk is not smaller, or lazy page chunks are missing from `dist/assets/`, **stop and report** the sizes. There is no fixed kB target (see Open question 2). Do not edit `vite.config.ts` unless the owner explicitly chose "in this PR" for Open question 1.

If (and only if) the owner answered Open question 1 "in this PR", edit `vite.config.ts`:

Find:

```ts
  test: {
    environment: 'jsdom',
```

Replace with:

```ts
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'refine', test: /node_modules[\\/]@refinedev/ },
            {
              name: 'antd',
              test: /node_modules[\\/](antd|@ant-design|@rc-component|rc-[a-z-]+)[\\/]/,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
```

(On 2026-12-09 before the route split, that config produced `index` `389.95 kB`, `antd` `523.16 kB`, `refine` `1,355.22 kB`.) Run `pnpm build` and record the new sizes in Results. Commit separately: `build(web): split the UI libraries into their own chunks` (stage `vite.config.ts`).

### Step 5: Full gate

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm test:all
```

Expect: unit tests pass without `.env.local`, and `pnpm test:all` (lint, typecheck, vitest, pgTAP, Deno, Playwright) passes completely. Known flake note: `CleaningJobCreate` unit tests can occasionally time out under parallel load; a single-file rerun passes. Report any other failure.

Manual check (for the owner, not gated): open the cleaning jobs list, invoices list, users page, and dashboard with browser DevTools network throttling. Each navigation shows the centred spinner briefly in the content area while the sidebar and header remain visible.

### Step 6: Architecture decision and `AGENTS.md`

First confirm `docs/architecture/` still ends at `0022-Invoices.md`:

```bash
ls docs/architecture
```

Expect: last file is `0022-Invoices.md`. If `0023-*` already exists, **stop and report**.

1. Create `docs/architecture/0023-Route-Code-Splitting.md` with these exact contents:

```markdown
# 0023 Route code splitting

- Ticket: T3C-P69
- Plan: `.claude/plans/T3C-P69-Code-Split-Optimization.md`
- Date: 2026-12-19
- Status: accepted

## Decision

Each feature's `routes.tsx` loads its page components on demand with `React.lazy`, while keeping the exported `resource` metadata eager so the sidebar renders immediately on app startup.

- Each page keeps its named export; `routes.tsx` maps it to `{ default: m.<Page> }` inside `lazy(() => import(...).then(...))`.
- `src/app/App.tsx` wraps `<RoleOutlet />` in a single `<Suspense>` boundary whose fallback is a centred antd `<Spin size="large" />`, keeping the `ThemedLayout` sidebar and `AppHeader` visible during chunk loads.
- `CanAccess` wrappers, `Navigate` fallbacks, auth routes (`/login`, `/register`, `/forgot-password`, `/update-password`), and `RoleOutlet` stay eager.
- Route unit tests wrap `<Routes>` in `<Suspense fallback={null}>` and await `screen.findByRole(...)`.

## Why

- Importing all 34 page components across 12 features eagerly bundled every screen into a single >2.3 MB entry chunk, slowing initial parse and evaluation even when visiting one route.
- Splitting at `routes.tsx` preserves the feature-folder architecture ([0008](0008-Feature-Folders.md)) without requiring default exports or touching page components.

## Consequences

- Every new page added to a `src/features/<feature>/routes.tsx` must be imported via `React.lazy`, not a static import.
- Route tests that render a `FeatureModule.routes` tree must wrap `<Routes>` in `<Suspense>` and await `findBy*` queries for page content.
```

2. Edit `AGENTS.md` with these two exact replacements:

Find under `## Conventions`:

```markdown
- Prettier and ESLint are the formatters; apply them only to files you touch (`pnpm format:check`), never reformat untouched files.
```

Replace with:

```markdown
- **Feature pages load on demand** ([0023](docs/architecture/0023-Route-Code-Splitting.md)). Each feature's `routes.tsx` imports its pages with `React.lazy`, keeping `resource` eager for the sidebar. A new page follows the same pattern.
- Prettier and ESLint are the formatters; apply them only to files you touch (`pnpm format:check`), never reformat untouched files.
```

Find under `## Architecture decisions`:

```markdown
- Clients list: [0021 Clients list function](docs/architecture/0021-Clients-List-Function.md) (server-side search, sort and paging).
```

Replace with:

```markdown
- Clients list: [0021 Clients list function](docs/architecture/0021-Clients-List-Function.md) (server-side search, sort and paging).
- Build: [0023 Route code splitting](docs/architecture/0023-Route-Code-Splitting.md) (feature pages load on demand).
```

Gate:

```bash
pnpm format:check
```

Expect: `docs/architecture/0023-Route-Code-Splitting.md` and `AGENTS.md` pass formatting (if `format:check` reports only pre-existing untouched files, report them and leave them alone).

Commit: `docs(agents): record the route code splitting decision` (stage `docs/architecture/0023-Route-Code-Splitting.md` and `AGENTS.md`).

## Results

To be filled in during Steps 0 and 4. Record the baseline and final entry chunk in kB and gzipped kB.

- Reference measurement (2026-12-19, `vite v8.3.8`, pre-split with Invoices): `2,347.28 kB` / `708.96 kB` gzip.
- Baseline on `main` (Step 0): `2,347.28 kB` / `708.96 kB` gzip (reference measurement; branch already had Steps 1–3 applied).
- After route split (Step 4): `549.77 kB` / `162.45 kB` gzip (`dist/assets/index-CJjceQHw.js`).
- Chunks (Step 4): 34 lazy page JS chunks + shared chunks (e.g. `typography` `478.48 kB`, `dist` `475.50 kB`, `table` `143.00 kB`, `space` `138.85 kB`, `date-picker` `103.21 kB`, `select` `79.48 kB`, `CleaningJobList` `53.64 kB` + `0.66 kB` CSS).

## Rollback

- Before merge: delete the branch `refactor/T3C-P69-Code-Split-Optimization`.
- After merge: `git revert` the commits in reverse order (`docs`, `build` if present, `test`, `refactor`). Nothing in the database changes, so no migration is involved.

## Conventional commits

Branch `refactor/T3C-P69-Code-Split-Optimization`, from `main`. Each commit ends with `Refs: T3C-P69` and the `Co-Authored-By` line.

1. `refactor(web): load feature pages on demand`: `src/app/App.tsx`, all 12 `src/features/*/routes.tsx` files.
2. `test(web): wait for lazy pages in route tests`: `src/features/cleaning-jobs/routes.test.tsx`, `src/features/invoices/routes.test.tsx`, `src/features/profile/routes.test.tsx`.
3. `build(web): split the UI libraries into their own chunks`: `vite.config.ts` (only if Open question 1 is answered "in this PR").
4. `docs(agents): record the route code splitting decision`: `docs/architecture/0023-Route-Code-Splitting.md` and `AGENTS.md`.

PR title: `refactor(web): load each feature's pages on demand`
