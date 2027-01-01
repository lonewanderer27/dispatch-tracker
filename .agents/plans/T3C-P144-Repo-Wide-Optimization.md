# T3C-P144 Repo-wide performance and infrastructure optimization

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

As features accumulated (Dashboard charts, invoice billing/payments/Qty-Hours, recurring jobs, hour extensions, subcontractor companies, and profile preferences), several cross-cutting performance bottlenecks emerged:

1. **Oversized JS bundles without vendor chunking.** `vite build` produces `DashboardPage` (`1,504.73 kB` / `438.05 kB` gzip), `index` (`1,019.46 kB` / `303.75 kB` gzip), and `tslib.es6` (`610.93 kB` / `197.03 kB` gzip). Every deploy invalidates a 1 MB+ entry chunk containing Refine, Ant Design, Supabase, and dayjs, and `DashboardPage` eagerly imports collapsed breakdown charts (`DashboardBreakdownCharts`).
2. **Startup auth/profile serial waterfall and unused Realtime subscriptions.** `App.tsx` sets `liveMode: 'auto'` on `<Refine>` even though no table is in the `supabase_realtime` publication (ADR `0009`), opening WebSocket `postgres_changes` subscriptions and forcing `liveMode: 'off'` workarounds across hooks. Furthermore, `usePreferredTheme`, `usePreferredTimeZone`, and `useUserCompany` each issue an extra `useOne('profiles')` (`select *`) after `authProvider.getIdentity()` resolves, delaying `CleaningJobList` and `DashboardPage` data fetches.
3. **Redundant RPCs, unpaginated full-table dropdown queries, and render allocations.** `CleaningJobList` calls `fetchInvoicesForCleaningJobs()` (`get_invoices_for_cleaning_jobs`) on every page load for Done jobs even though `get_cleaning_jobs` already returns `payment_status`, `payment_invoice_id`, and `payment_invoice_number`; `CleaningJobFilterBar`, `CleaningJobList`, `InvoiceList`, `ClientList`, and `CleanerList` run unpaginated `select *` `useList` queries; `CleaningJobFilterBar.toOptions` does $O(n^2)$ `.find()` inside `.sort()` without `useMemo`; `dashboardFormat.ts` allocates `new Intl.DateTimeFormat(...)` per chart datum; and `CleaningJobList` / `CleaningJobShow` duplicate `CAD` formatters instead of using `formatCad`.
4. **Sequential awaits in `render-invoice` and missing DB indexes / unbounded history scans.** `render-invoice` awaits independent Supabase queries sequentially on every live preview keystroke; `get_dashboard_days_to_pay_and_invoice` scans full `invoices_updates` and `cleaning_job_updates` history; `get_clients` invokes `contact_search(c)` (`string_agg` per client row) during search; and text-search columns lack `pg_trgm` GIN indexes.

### Impact on existing infrastructure

- **Build & CDN / browser caching (`vite.config.ts`, `DashboardPage.tsx`):** Adding Rolldown `output.codeSplitting.groups` splits `react`, `antd`, `refine`, `supabase`, and `charts` into separate hashed assets. Total first-visit bytes stay similar (plus ~1-2 KB chunk manifest overhead), while repeat visits and feature deploys stop re-downloading ~1.6 MB of unchanged vendor code. Lazy-loading `DashboardBreakdownCharts` defers evaluating 6 chart components and their hooks until the user expands "Business breakdowns & trends".
- **Supabase Realtime & Refine `liveProvider` (`src/app/App.tsx`):** Switching `<Refine options={{ liveMode: 'off' }}>` stops opening unused `postgres_changes` channels on `cleaners`, `companies`, `clients`, `cleaning_types`, `cleaning_statuses`, and `recurring_types`. Per ADR `0009`, `supabase_realtime` currently publishes zero tables, so UI behavior is unchanged and duplicate-channel runtime crashes (`cannot add postgres_changes callbacks after subscribe()`) are prevented by default. `liveProvider={refineLiveProvider}` stays wired so any future table added to `supabase_realtime` can opt in per hook (`liveMode: 'auto'`).
- **Auth identity & profile store (`authProvider.ts`, `identityCache.ts`, `usePreferredTimeZone.ts`, `usePreferredTheme.ts`, `useUserCompany.ts`):** `loadIdentity()` continues to validate the session via `supabase.auth.getUser()` (no security relaxation) and adds `preferred_time_zone` and `preferred_theme` to its existing `profiles` select. The three shared hooks read from `useGetIdentity()` instead of firing a second `useOne('profiles')` query. `ProfileShow` / `useOwnProfile` still fetches `useOne('profiles')` with `roles(name), companies(name, color_motif)` when visiting `/profile`. Saving theme/time zone still writes to `profiles` via `useUpdate`, then clears `identityCache` and invalidates Refine's auth store (`useInvalidateAuthStore()`). Note: `usePreferredTheme` still syncs into `themeStore` (`setThemePreference`), and `IDENTITY_TTL_MS` remains `30_000` ms.
- **Client filter dropdowns (`useClientFilterSelect`, `CleaningJobFilterBar`, `InvoiceList`, `CleaningJobList`):** Replaces eager full-table `clients` (`pagination: { mode: 'off' }`) fetches with paginated server-side `useInfiniteList` (`pageSize: 25`, debounced `contains` search on `name`) plus an `in.(...)` lookup for URL-selected client IDs. Prevents silent truncation at PostgREST's 1,000-row `max_rows` limit as first-time clients grow, and avoids loading all clients when the Cleaning Jobs filter panel is closed. `CleaningJobList` also scopes `preferred_cleaners` to the `client_id`s on the current page.
- **PostgreSQL & PostgREST (`supabase/migrations/0112_*`):**
  - Enabling `pg_trgm` in `extensions` and adding GIN trigram indexes + a standalone `cleaners_hours(effective_period)` GiST index + partial Done-status index speeds up read queries while adding minimal write overhead (dispatch tracker has low write volume and ~thousands of rows). Index creation runs inside migration `0112` (brief `SHARE` lock during `supabase db reset` / deploy).
  - Scoping `first_sent` and `done_per_job` in `get_dashboard_days_to_pay_and_invoice` and replacing `contact_search(c)` in `get_clients` with an `EXISTS` subquery preserves exact return types, RLS (`security invoker`), and `contact_search(clients)` API compatibility (no `src/types/database.types.ts` signature changes).
- **Edge Functions (`supabase/functions/render-invoice/index.ts`):** Batching independent PostgREST/Storage queries with `Promise.all` increases peak concurrent connections per preview request from 1 to up to 5 brief queries within the same Deno isolate, cutting round-trip latency without changing HTTP contracts, JWT/RLS behavior, or `view.ts` rendering.
- **CI / Tests (`ci.yml`, Vitest, pgTAP, Playwright):** No changes to CI workflows, env vars, or seeded credentials. Unit tests mocking `@refinedev/core` / `fetchInvoicesForCleaningJobs` are updated in sync with the hook/component optimizations.

## Facts (verified 2027-01-01)

1. `vite.config.ts` lines 1-14 define `plugins: [react()]` and `resolve.alias` with no `build` section; Vite v8.3.8 (Rolldown) uses `build.rolldownOptions.output.codeSplitting`.
2. `vite build` currently emits `dist/assets/DashboardPage-*.js` (`1,504.73 kB`), `dist/assets/index-*.js` (`1,019.46 kB`), and `dist/assets/tslib.es6-*.js` (`610.93 kB`).
3. `src/features/dashboard/pages/DashboardPage.tsx` line 2 statically imports `DashboardBreakdownCharts`. `src/features/dashboard/pages/DashboardPage.test.tsx` renders `<DashboardPage />` without `Suspense` and asserts `screen.getByTestId('breakdown-charts')` synchronously.
4. `src/app/App.tsx` lines 34-44 set `liveProvider={refineLiveProvider}` and `options={{ liveMode: 'auto', syncWithLocation: true, disableTelemetry: true, projectId: 'dispatch-tracker' }}`. Per `docs/architecture/0009-Remove-Todos.md` line 27, no table is in `supabase_realtime`.
5. `src/shared/auth/identityCache.ts` lines 9-16 define `IdentityInfo` (`id`, `email`, `name`, `role`, `roleId`, `companyId`). `src/app/providers/authProvider.ts` lines 13-33 define `loadIdentity()`, selecting `'display_name, role_id, company_id, roles(name)'` from `profiles`.
6. `src/shared/time-zone/usePreferredTimeZone.ts`, `src/shared/theme/usePreferredTheme.ts`, and `src/shared/auth/useUserCompany.ts` each call `useOne<Profile>({ resource: 'profiles', id: userId, liveMode: 'off', ... })`.
7. `src/features/cleaning-jobs/pages/CleaningJobList.tsx` lines 97, 156-214, 286-319, 344-348, 434-448, 778, 796-798 duplicate `CAD`, fetch 6 unpaginated `useList` tables (including `company_cleaners` and `preferred_cleaners` unconditionally), run `fetchInvoicesForCleaningJobs` in `useEffect` for `Done` rows, and filter/sort `cleanerChoices` inside `columns` `render`.
8. `supabase/migrations/0111_cleaning_jobs_total_rate.sql` lines 1068-1142 (`get_cleaning_jobs`) already compute `payment_status` (`'no_invoice' | 'draft' | 'awaiting_payment' | 'partial' | 'paid'`), `payment_invoice_id`, and `payment_invoice_number` by ranking non-void invoices `Paid (1) > Partially Paid (2) > Sent (3) > Draft (4)`.
9. `src/features/cleaning-jobs/pages/CleaningJobShow.tsx` line 45 defines `const CAD = new Intl.NumberFormat(...)` and line 324 uses `CAD.format(job.total_rate)` despite importing `formatCad` on line 33.
10. `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx` lines 87-100 (`toOptions`) call `rows.find(...)` inside `.sort(...)`; lines 125-156 run 6 unpaginated `useList` calls with default `liveMode` and `select *` and compute `toOptions`/`toLookup`/`buildFilterChips` without `useMemo`.
11. `src/features/invoices/pages/InvoiceList.tsx` lines 58-65, `src/features/clients/pages/ClientList.tsx` lines 67-70, and `src/features/cleaners/pages/CleanerList.tsx` lines 56-60 run unpaginated `useList` calls for `companies` / `clients` without `meta: { select: ... }` or `liveMode: 'off'`.
12. `src/features/dashboard/utils/dashboardFormat.ts` lines 59-88 instantiate `new Intl.DateTimeFormat(...)` inside `formatMonthLabel`, `formatShortDayLabel`, and `formatMonthDayLabel` on every call.
13. `supabase/functions/render-invoice/index.ts` lines 124-146 (`loadBillTo`), 168-174 (`loadSaved`), and 308-323 (`loadDraft`) await independent queries sequentially.
14. Latest migration is `supabase/migrations/0111_cleaning_jobs_total_rate.sql`; next free number is `0112`.
15. `supabase/migrations/0104_dashboard_rpcs.sql` lines 928-1025 (`get_dashboard_days_to_pay_and_invoice`) scan all historical `invoices_updates` (`new_status_id = v_sent_id`) and `cleaning_job_updates` (`new_status_id = v_done_id`) rows without scoping to relevant IDs. `supabase/migrations/0103_clients_and_company_cleaners_created_at.sql` lines 80-86 (`get_clients`) call `public.contact_search(c)` per client row. `pg_trgm` is not yet enabled in any migration.

## Decisions already made (do not reopen)

- **Rolldown vendor chunking (`vite.config.ts`)**: Split `react`, `antd`, `refine`, `supabase`, and `charts` into named groups via `build.rolldownOptions.output.codeSplitting.groups`, and set `build.chunkSizeWarningLimit: 800` only if `charts` (AntV/G2) legitimately exceeds 500 kB on its own async chunk (keep warning active for entry chunks).
- **Keep `liveProvider` wired, default `liveMode: 'off'`**: Set `liveMode: 'off'` in `src/app/App.tsx` and update `docs/architecture/0009-Remove-Todos.md` rather than ripping out `refineLiveProvider`.
- **Keep `supabase.auth.getUser()` inside `loadIdentity()`**: Do not replace `getUser()` with `getSession()` so revoked-user checks remain server-verified.
- **Derive `lockedInvoice` from `get_cleaning_jobs` columns on `CleaningJobList`**: Do not remove `fetchInvoicesForCleaningJobs` from click-time `useInvoiceCreationCheck` (click-time check still prevents stale-list races and lists Draft invoices for replacement). Remove only the redundant mount-time `useEffect` in `CleaningJobList.tsx`.
- **Keep `contact_search(clients)` intact**: Leave `public.contact_search(public.clients)` unchanged for PostgREST / `contact_search.test.sql` compatibility; optimize `get_clients` internally using `EXISTS` on `public.contacts`.
- **No consolidation of the 14 Dashboard RPCs in this plan**: Keep the 14 RPC signatures intact so existing dashboard hooks, tests, and `dashboard_rpcs.test.sql` stay stable; optimize the slowest SQL bottleneck (`get_dashboard_days_to_pay_and_invoice` + indexes).
- **Paginated server-side search for Client filter dropdowns (`useClientFilterSelect`)**: Because most clients are first-time clients and `clients` will exceed PostgREST's default 1,000-row cap, replace `useList<Client>({ pagination: { mode: 'off' } })` in `CleaningJobFilterBar` and `InvoiceList` with a shared `useClientFilterSelect` hook (`useInfiniteList` with `pageSize: 25`, 300 ms debounced `name` `contains` filter, scroll-to-load-more, and a `useList` `in` query to resolve URL-selected IDs). Scope `preferred_cleaners` in `CleaningJobList` to the current page's `client_id`s for the same reason.

### Open questions (does not block)

1. **Merging Dashboard RPCs into 1-2 composite RPCs**: Left for a dedicated Dashboard v2 ticket if initial dashboard latency remains noticeable over WAN.

## Out of scope

- Removing or replacing `@ant-design/charts`, `antd`, or `@refinedev/*`.
- Combining the 14 Dashboard RPCs into fewer HTTP calls.
- Updating `docs-site/` end-user documentation (no user-facing behavior changes).

## Steps

### Step 0: Preconditions, branch, backup, and baseline

Run on `main`:

```bash
git status --short && git branch --show-current && ls supabase/migrations | tail -n 5 && pnpm build
```

Expect:

- Branch is `main` and working tree is clean (ignoring untracked local artifacts if any).
- Latest migration is `0111_cleaning_jobs_total_rate.sql`.
- `pnpm build` exits `0`; record the baseline chunk sizes printed for `DashboardPage-*.js`, `index-*.js`, and `tslib.es6-*.js`.

Create the feature branch and take a local DB safety backup before starting:

```bash
git switch -c perf/T3C-P144-repo-wide-optimization && supabase db dump --local -f /tmp/dispatch_tracker_pre_opt.sql
```

Expect:

- Switched to `perf/T3C-P144-repo-wide-optimization`.
- `/tmp/dispatch_tracker_pre_opt.sql` created cleanly (or if local stack is stopped, start it with `pnpm db:start` first).

---

### Phase 1 — Bundle Splitting & Lazy Breakdown Charts

#### Step 1: Configure Rolldown vendor chunk splitting in `vite.config.ts`

Edit `vite.config.ts`:

Find (lines 7-13):
```ts
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
```

Replace with:
```ts
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-charts',
              test: /node_modules[\\/](@ant-design[\\/]charts|@antv)[\\/]/,
              priority: 40,
            },
            {
              name: 'vendor-supabase',
              test: /node_modules[\\/]@supabase[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-refine',
              test: /node_modules[\\/](@refinedev|@tanstack)[\\/]/,
              priority: 25,
            },
            {
              name: 'vendor-antd',
              test: /node_modules[\\/](antd|@ant-design[\\/]icons|@ant-design[\\/]pro-|rc-)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|react-router)[\\/]/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
  test: {
```

#### Step 2: Lazy-load `DashboardBreakdownCharts` in `DashboardPage.tsx` and update `DashboardPage.test.tsx`

Edit `src/features/dashboard/pages/DashboardPage.tsx`:

Find (lines 1-8):
```tsx
import { Typography } from 'antd'
import { DashboardBreakdownCharts } from '@/features/dashboard/components/DashboardBreakdownCharts'
import { DashboardFilterBar } from '@/features/dashboard/components/DashboardFilterBar'
import { DashboardKpiRow } from '@/features/dashboard/components/DashboardKpiRow'
import { DashboardPulseCharts } from '@/features/dashboard/components/DashboardPulseCharts'
import { DashboardWorklists } from '@/features/dashboard/components/DashboardWorklists'
import { useDashboardUrlQuery } from '@/features/dashboard/hooks/useDashboardUrlQuery'
```

Replace with:
```tsx
import { Typography } from 'antd'
import { lazy, Suspense } from 'react'
import { DashboardFilterBar } from '@/features/dashboard/components/DashboardFilterBar'
import { DashboardKpiRow } from '@/features/dashboard/components/DashboardKpiRow'
import { DashboardPulseCharts } from '@/features/dashboard/components/DashboardPulseCharts'
import { DashboardWorklists } from '@/features/dashboard/components/DashboardWorklists'
import { useDashboardUrlQuery } from '@/features/dashboard/hooks/useDashboardUrlQuery'

const DashboardBreakdownCharts = lazy(() =>
  import('@/features/dashboard/components/DashboardBreakdownCharts').then((m) => ({
    default: m.DashboardBreakdownCharts,
  })),
)
```

Find (lines 29-35):
```tsx
      <DashboardPulseCharts window={window} timeZone={timeZone} />
      <DashboardBreakdownCharts window={window} timeZone={timeZone} />
    </div>
  )
}
```

Replace with:
```tsx
      <DashboardPulseCharts window={window} timeZone={timeZone} />
      <Suspense fallback={null}>
        <DashboardBreakdownCharts window={window} timeZone={timeZone} />
      </Suspense>
    </div>
  )
}
```

Edit `src/features/dashboard/pages/DashboardPage.test.tsx`:

Find (lines 33-48):
```tsx
describe('DashboardPage', () => {
  it('renders one unified dashboard with period filter, KPIs, worklists and charts', () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )

    expect(screen.getByText(/Comparing Dec 1, 2026/)).toBeInTheDocument()
    expect(screen.getByTestId('kpi-row')).toBeInTheDocument()
    expect(screen.getByText('Action queue')).toBeInTheDocument()
    expect(screen.getByTestId('worklists')).toBeInTheDocument()
    expect(screen.getByText(/Operations & cash flow/)).toBeInTheDocument()
    expect(screen.getByTestId('pulse-charts')).toBeInTheDocument()
    expect(screen.getByTestId('breakdown-charts')).toBeInTheDocument()
  })
})
```

Replace with:
```tsx
describe('DashboardPage', () => {
  it('renders one unified dashboard with period filter, KPIs, worklists and charts', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )

    expect(screen.getByText(/Comparing Dec 1, 2026/)).toBeInTheDocument()
    expect(screen.getByTestId('kpi-row')).toBeInTheDocument()
    expect(screen.getByText('Action queue')).toBeInTheDocument()
    expect(screen.getByTestId('worklists')).toBeInTheDocument()
    expect(screen.getByText(/Operations & cash flow/)).toBeInTheDocument()
    expect(screen.getByTestId('pulse-charts')).toBeInTheDocument()
    expect(await screen.findByTestId('breakdown-charts')).toBeInTheDocument()
  })
})
```

**Gate (Phase 1):**

```bash
pnpm build && pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/dashboard/pages/DashboardPage.test.tsx
```

**Expect:**

- `vite build` succeeds and emits separate `vendor-charts-*.js`, `vendor-antd-*.js`, `vendor-refine-*.js`, `vendor-supabase-*.js`, and `vendor-react-*.js` chunks; `index-*.js` and `DashboardPage-*.js` app chunks are dramatically smaller than Step 0 baseline.
- `pnpm lint`, `pnpm typecheck`, and `DashboardPage.test.tsx` pass with 0 errors.

---

### Phase 2 — Startup Auth/Profile Consolidation & Realtime Cleanup

#### Step 3: Default `liveMode: 'off'` in `src/app/App.tsx`

Edit `src/app/App.tsx`:

Find (lines 40-44):
```tsx
          options={{
            liveMode: 'auto',
            syncWithLocation: true,
            disableTelemetry: true,
            projectId: 'dispatch-tracker',
          }}
```

Replace with:
```tsx
          options={{
            liveMode: 'off',
            syncWithLocation: true,
            disableTelemetry: true,
            projectId: 'dispatch-tracker',
          }}
```

#### Step 4: Fold `preferred_time_zone` and `preferred_theme` into `IdentityInfo` and `loadIdentity()`

Edit `src/shared/auth/identityCache.ts`:

Find (lines 9-16):
```ts
export interface IdentityInfo {
  id: string
  email: string | undefined
  name: string | undefined
  role: string | null
  roleId: string | null
  companyId: string | null
}
```

Replace with:
```ts
export interface IdentityInfo {
  id: string
  email: string | undefined
  name: string | undefined
  role: string | null
  roleId: string | null
  companyId: string | null
  preferredTimeZone: string | null
  preferredTheme: string | null
}
```

Edit `src/app/providers/authProvider.ts`:

Find (lines 18-33):
```ts
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, role_id, company_id, roles(name)')
    .eq('id', user.id)
    .maybeSingle()

  const displayName = profile?.display_name.trim() ?? ''
  return {
    id: user.id,
    email: user.email,
    name: displayName === '' ? user.email : displayName,
    // No role (a new sign-up, or a profile that did not load) stays "no role": it never falls back to User.
    role: profile?.roles?.name ?? null,
    roleId: profile?.role_id ?? null,
    companyId: profile?.company_id ?? null,
  }
```

Replace with:
```ts
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, role_id, company_id, preferred_time_zone, preferred_theme, roles(name)')
    .eq('id', user.id)
    .maybeSingle()

  const displayName = profile?.display_name.trim() ?? ''
  return {
    id: user.id,
    email: user.email,
    name: displayName === '' ? user.email : displayName,
    // No role (a new sign-up, or a profile that did not load) stays "no role": it never falls back to User.
    role: profile?.roles?.name ?? null,
    roleId: profile?.role_id ?? null,
    companyId: profile?.company_id ?? null,
    preferredTimeZone: profile?.preferred_time_zone ?? null,
    preferredTheme: profile?.preferred_theme ?? null,
  }
```

Replace `src/shared/auth/useUserCompany.ts` in full:

```ts
import { useGetIdentity } from '@refinedev/core'
import type { IdentityInfo } from '@/shared/auth/identityCache'

/**
 * Reads profiles.company_id for the signed-in user from the cached auth identity so every page
 * avoids an extra `profiles` query.
 */
export function useUserCompany() {
  const { data: identity } = useGetIdentity<IdentityInfo | null>()

  return {
    isLoaded: identity !== undefined,
    companyId: identity?.companyId ?? null,
  }
}
```

Replace `src/shared/time-zone/usePreferredTimeZone.ts` in full:

```ts
import { useGetIdentity, useInvalidateAuthStore, useUpdate } from '@refinedev/core'
import { clearIdentityCache, type IdentityInfo } from '@/shared/auth/identityCache'
import { DEFAULT_TIME_ZONE } from '@/shared/time-zone/timeZone'
import type { Profile } from '@/types/db'

/** Reads and saves profiles.preferred_time_zone for the signed-in user. */
export function usePreferredTimeZone() {
  const { data: identity } = useGetIdentity<IdentityInfo | null>()
  const userId = identity?.id
  const invalidateAuthStore = useInvalidateAuthStore()
  const { mutate, mutation } = useUpdate<Profile>()

  return {
    /** False until the identity (with saved zone) has loaded, so lists do not fetch twice. */
    isLoaded: identity !== undefined,
    timeZone: identity?.preferredTimeZone ?? DEFAULT_TIME_ZONE,
    isSaving: mutation.isPending,
    save: (timeZone: string) => {
      if (userId === undefined) return
      mutate(
        {
          resource: 'profiles',
          id: userId,
          values: { preferred_time_zone: timeZone },
          successNotification: { type: 'success', message: `Time zone set to ${timeZone}` },
        },
        {
          onSuccess: () => {
            clearIdentityCache()
            void invalidateAuthStore()
          },
        },
      )
    },
  }
}
```

Replace `src/shared/theme/usePreferredTheme.ts` in full:

```ts
import { useEffect } from 'react'
import { useGetIdentity, useInvalidateAuthStore, useUpdate } from '@refinedev/core'
import { clearIdentityCache, type IdentityInfo } from '@/shared/auth/identityCache'
import {
  DEFAULT_THEME_PREFERENCE,
  THEME_LABELS,
  toThemePreference,
  type ThemePreference,
} from '@/shared/theme/themeMode'
import { getThemePreference, setThemePreference } from '@/shared/theme/themeStore'
import type { Profile } from '@/types/db'

/**
 * Reads and saves profiles.preferred_theme for the signed-in user. Whenever the saved value is
 * known it is copied into the theme store, which is what actually changes the colours.
 */
export function usePreferredTheme() {
  const { data: identity } = useGetIdentity<IdentityInfo | null>()
  const userId = identity?.id
  const invalidateAuthStore = useInvalidateAuthStore()
  const { mutate, mutation } = useUpdate<Profile>()

  const saved: ThemePreference | undefined =
    identity === undefined ? undefined : toThemePreference(identity?.preferredTheme)

  useEffect(() => {
    if (saved !== undefined) setThemePreference(saved)
  }, [saved])

  return {
    /** False until the identity (with saved preference) has loaded. */
    isLoaded: identity !== undefined,
    preference: saved ?? DEFAULT_THEME_PREFERENCE,
    isSaving: mutation.isPending,
    save: (preference: ThemePreference) => {
      if (userId === undefined) return
      const previous = getThemePreference()
      setThemePreference(preference)
      mutate(
        {
          resource: 'profiles',
          id: userId,
          values: { preferred_theme: preference },
          mutationMode: 'optimistic',
          successNotification: {
            type: 'success',
            message: `Theme set to ${THEME_LABELS[preference]}`,
          },
        },
        {
          onSuccess: () => {
            clearIdentityCache()
            void invalidateAuthStore()
          },
          onError: () => {
            setThemePreference(previous)
          },
        },
      )
    },
  }
}
```

#### Step 5: Update tests for `identityCache`, `permissionsCache`, `authProvider`, `useUserCompany`, `usePreferredTimeZone`, and `usePreferredTheme`

Edit `src/shared/auth/permissionsCache.test.ts`:

Find (lines 17-24):
```ts
const sampleIdentity: IdentityInfo = {
  id: 'u1',
  email: 'a@b.co',
  name: 'Ada',
  role: 'User',
  roleId: '30000000-0000-0000-0000-000000000002',
  companyId: null,
}
```

Replace with:
```ts
const sampleIdentity: IdentityInfo = {
  id: 'u1',
  email: 'a@b.co',
  name: 'Ada',
  role: 'User',
  roleId: '30000000-0000-0000-0000-000000000002',
  companyId: null,
  preferredTimeZone: 'America/Edmonton',
  preferredTheme: 'auto',
}
```

Edit `src/shared/auth/identityCache.test.ts`:

Find (lines 8-16):
```ts
const sampleIdentity: IdentityInfo = {
  id: 'u1',
  email: 'a@b.co',
  name: 'Ada',
  role: 'Admin',
  roleId: '30000000-0000-0000-0000-000000000001',
  companyId: null,
}
```

Replace with:
```ts
const sampleIdentity: IdentityInfo = {
  id: 'u1',
  email: 'a@b.co',
  name: 'Ada',
  role: 'Admin',
  roleId: '30000000-0000-0000-0000-000000000001',
  companyId: null,
  preferredTimeZone: 'America/Edmonton',
  preferredTheme: 'auto',
}
```

Edit `src/app/providers/authProvider.test.ts`:

Find (lines 80-120):
```ts
  it('getIdentity merges the auth user with the profile row', async () => {
    auth.getUser.mockResolvedValue({
      data: { user: { id: 'u1', email: 'u@b.co' } },
    })
    maybeSingle.mockResolvedValue({
      data: {
        display_name: 'Ada',
        role_id: '30000000-0000-0000-0000-000000000001',
        company_id: 'b0000000-0000-0000-0000-000000000001',
        roles: { name: 'Admin' },
      },
      error: null,
    })
    const id = await authProvider.getIdentity()
    expect(id).toEqual({
      id: 'u1',
      email: 'u@b.co',
      name: 'Ada',
      role: 'Admin',
      roleId: '30000000-0000-0000-0000-000000000001',
      companyId: 'b0000000-0000-0000-0000-000000000001',
    })
  })

  it('getIdentity reports no role for a profile without one', async () => {
    auth.getUser.mockResolvedValue({
      data: { user: { id: 'u2', email: 'n@b.co' } },
    })
    maybeSingle.mockResolvedValue({
      data: { display_name: '', role_id: null, company_id: null, roles: null },
      error: null,
    })
    expect(await authProvider.getIdentity()).toEqual({
      id: 'u2',
      email: 'n@b.co',
      name: 'n@b.co',
      role: null,
      roleId: null,
      companyId: null,
    })
  })
```

Replace with:
```ts
  it('getIdentity merges the auth user with the profile row', async () => {
    auth.getUser.mockResolvedValue({
      data: { user: { id: 'u1', email: 'u@b.co' } },
    })
    maybeSingle.mockResolvedValue({
      data: {
        display_name: 'Ada',
        role_id: '30000000-0000-0000-0000-000000000001',
        company_id: 'b0000000-0000-0000-0000-000000000001',
        preferred_time_zone: 'America/Edmonton',
        preferred_theme: 'dark',
        roles: { name: 'Admin' },
      },
      error: null,
    })
    const id = await authProvider.getIdentity()
    expect(id).toEqual({
      id: 'u1',
      email: 'u@b.co',
      name: 'Ada',
      role: 'Admin',
      roleId: '30000000-0000-0000-0000-000000000001',
      companyId: 'b0000000-0000-0000-0000-000000000001',
      preferredTimeZone: 'America/Edmonton',
      preferredTheme: 'dark',
    })
  })

  it('getIdentity reports no role for a profile without one', async () => {
    auth.getUser.mockResolvedValue({
      data: { user: { id: 'u2', email: 'n@b.co' } },
    })
    maybeSingle.mockResolvedValue({
      data: {
        display_name: '',
        role_id: null,
        company_id: null,
        preferred_time_zone: null,
        preferred_theme: null,
        roles: null,
      },
      error: null,
    })
    expect(await authProvider.getIdentity()).toEqual({
      id: 'u2',
      email: 'n@b.co',
      name: 'n@b.co',
      role: null,
      roleId: null,
      companyId: null,
      preferredTimeZone: null,
      preferredTheme: null,
    })
  })
```

Replace `src/shared/auth/useUserCompany.test.tsx` in full:

```tsx
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useUserCompany } from '@/shared/auth/useUserCompany'

const useGetIdentity = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
}))

describe('useUserCompany', () => {
  it('returns isLoaded false until the identity loads', () => {
    useGetIdentity.mockReturnValue({ data: undefined })

    const { result } = renderHook(() => useUserCompany())
    expect(result.current).toEqual({ isLoaded: false, companyId: null })
  })

  it('returns the saved company_id once loaded', () => {
    useGetIdentity.mockReturnValue({
      data: { id: 'u1', companyId: 'b0000000-0000-0000-0000-000000000001' },
    })

    const { result } = renderHook(() => useUserCompany())
    expect(result.current).toEqual({
      isLoaded: true,
      companyId: 'b0000000-0000-0000-0000-000000000001',
    })
  })
})
```

Replace `src/shared/time-zone/usePreferredTimeZone.test.tsx` in full:

```tsx
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

const useGetIdentity = vi.fn()
const invalidateAuthStore = vi.fn()
const useUpdate = vi.fn()
const mutate = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
  useInvalidateAuthStore: () => invalidateAuthStore,
  useUpdate: () => useUpdate() as unknown,
}))

beforeEach(() => {
  vi.clearAllMocks()
  useGetIdentity.mockReturnValue({
    data: { id: 'u1', preferredTimeZone: 'Australia/Sydney' },
  })
  useUpdate.mockReturnValue({ mutate, mutation: { isPending: false } })
})

describe('usePreferredTimeZone', () => {
  it('returns the saved zone once the identity has loaded', () => {
    const { result } = renderHook(() => usePreferredTimeZone())
    expect(result.current.timeZone).toBe('Australia/Sydney')
    expect(result.current.isLoaded).toBe(true)
  })

  it('falls back to Edmonton and reports not loaded before the identity arrives', () => {
    useGetIdentity.mockReturnValue({ data: undefined })
    const { result } = renderHook(() => usePreferredTimeZone())
    expect(result.current.timeZone).toBe('America/Edmonton')
    expect(result.current.isLoaded).toBe(false)
  })

  it('saves the new zone on the signed-in user profile and refreshes auth identity', () => {
    const { result } = renderHook(() => usePreferredTimeZone())
    result.current.save('UTC')
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'profiles',
        id: 'u1',
        values: { preferred_time_zone: 'UTC' },
      }),
      expect.objectContaining({ onSuccess: expect.any(Function) as unknown }),
    )
    const callbacks = mutate.mock.calls[0]?.[1] as { onSuccess?: () => void }
    callbacks.onSuccess?.()
    expect(invalidateAuthStore).toHaveBeenCalledTimes(1)
  })

  it('does not save before the user is known', () => {
    useGetIdentity.mockReturnValue({ data: undefined })
    const { result } = renderHook(() => usePreferredTimeZone())
    result.current.save('UTC')
    expect(mutate).not.toHaveBeenCalled()
  })

  it('reports saving while the update is running', () => {
    useUpdate.mockReturnValue({ mutate, mutation: { isPending: true } })
    const { result } = renderHook(() => usePreferredTimeZone())
    expect(result.current.isSaving).toBe(true)
  })
})
```

Replace `src/shared/theme/usePreferredTheme.test.tsx` in full:

```tsx
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getThemePreference, setThemePreference } from '@/shared/theme/themeStore'
import { usePreferredTheme } from '@/shared/theme/usePreferredTheme'

const useGetIdentity = vi.fn()
const invalidateAuthStore = vi.fn()
const useUpdate = vi.fn()
const mutate = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
  useInvalidateAuthStore: () => invalidateAuthStore,
  useUpdate: () => useUpdate() as unknown,
}))

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  setThemePreference('auto')
  useGetIdentity.mockReturnValue({ data: { id: 'u1', preferredTheme: 'dark' } })
  useUpdate.mockReturnValue({ mutate, mutation: { isPending: false } })
})

describe('usePreferredTheme', () => {
  it('returns the saved preference once the identity has loaded', () => {
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('dark')
    expect(result.current.isLoaded).toBe(true)
  })

  it('copies the saved preference into the theme store', () => {
    renderHook(() => usePreferredTheme())
    expect(getThemePreference()).toBe('dark')
  })

  it('is auto, not loaded, and leaves the store alone before the identity arrives', () => {
    setThemePreference('light')
    useGetIdentity.mockReturnValue({ data: undefined })
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('auto')
    expect(result.current.isLoaded).toBe(false)
    expect(getThemePreference()).toBe('light')
  })

  it('treats an unknown saved value as auto', () => {
    useGetIdentity.mockReturnValue({ data: { id: 'u1', preferredTheme: 'sepia' } })
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('auto')
  })

  it('saves the new preference optimistically and refreshes auth identity on success', () => {
    const { result } = renderHook(() => usePreferredTheme())
    result.current.save('light')
    expect(getThemePreference()).toBe('light')
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'profiles',
        id: 'u1',
        values: { preferred_theme: 'light' },
        mutationMode: 'optimistic',
      }),
      expect.objectContaining({
        onSuccess: expect.any(Function) as unknown,
        onError: expect.any(Function) as unknown,
      }),
    )
    const callbacks = mutate.mock.calls[0]?.[1] as {
      onSuccess?: () => void
      onError?: () => void
    }
    callbacks.onSuccess?.()
    expect(invalidateAuthStore).toHaveBeenCalledTimes(1)
    callbacks.onError?.()
    expect(getThemePreference()).toBe('dark')
  })

  it('does not save before the user is known', () => {
    useGetIdentity.mockReturnValue({ data: undefined })
    const { result } = renderHook(() => usePreferredTheme())
    result.current.save('light')
    expect(mutate).not.toHaveBeenCalled()
  })

  it('reports saving while the update is running', () => {
    useUpdate.mockReturnValue({ mutate, mutation: { isPending: true } })
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.isSaving).toBe(true)
  })
})
```

**Gate (Phase 2):**

```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/shared/auth/ src/shared/time-zone/ src/shared/theme/ src/app/
```

**Expect:**

- 0 lint errors, 0 typecheck errors, all tests in `src/shared/auth/`, `src/shared/time-zone/`, `src/shared/theme/`, and `src/app/` pass without `.env.local`.

---

### Phase 3 — List Pages, Dropdown Queries & Rendering Optimizations

#### Step 6: Optimize `CleaningJobList.tsx` and `CleaningJobShow.tsx`

Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`:

1. Remove unused `useEffect`, `fetchInvoicesForCleaningJobs`, `supabase`, and duplicate `CAD`; import status constants from `invoiceStatus.ts`:

Find (lines 1-9):
```tsx
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactElement,
} from 'react'
```

Replace with:
```tsx
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactElement,
} from 'react'
```

Find (lines 78-98):
```tsx
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import {
  fetchInvoicesForCleaningJobs,
  type ExistingJobInvoice,
} from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import { DRAFT_STATUS_ID, invoiceStatus } from '@/shared/invoice-check/invoiceStatus'
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import { PostDoneChecksModal } from '@/shared/post-done-checks/PostDoneChecksModal'
import { usePostDoneChecks } from '@/shared/post-done-checks/usePostDoneChecks'
import { buildInvoiceJobLabels } from '@/shared/invoice-prefill/invoicePrefill'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
import { supabase } from '@/shared/supabase'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { toColorMotif } from '@/shared/color-motif/colorMotif'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { AddressLink } from '@/shared/maps/AddressLink'
import { FitTags } from '@/shared/ui/FitTags'

const CAD = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })
```

Replace with:
```tsx
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import {
  invoiceStatus,
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import { PostDoneChecksModal } from '@/shared/post-done-checks/PostDoneChecksModal'
import { usePostDoneChecks } from '@/shared/post-done-checks/usePostDoneChecks'
import { buildInvoiceJobLabels } from '@/shared/invoice-prefill/invoicePrefill'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { toColorMotif } from '@/shared/color-motif/colorMotif'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { AddressLink } from '@/shared/maps/AddressLink'
import { FitTags } from '@/shared/ui/FitTags'

interface LockedJobInvoice {
  id: string
  invoice_number: string
  status_id: string
  status_name: string
}

function lockedInvoiceFromJob(record: CleaningJobListRow): LockedJobInvoice | null {
  if (!record.payment_invoice_id || !record.payment_invoice_number) return null
  if (record.payment_status === 'paid') {
    return {
      id: record.payment_invoice_id,
      invoice_number: record.payment_invoice_number,
      status_id: PAID_STATUS_ID,
      status_name: 'Paid',
    }
  }
  if (record.payment_status === 'partial') {
    return {
      id: record.payment_invoice_id,
      invoice_number: record.payment_invoice_number,
      status_id: PARTIALLY_PAID_STATUS_ID,
      status_name: 'Partially Paid',
    }
  }
  if (record.payment_status === 'awaiting_payment') {
    return {
      id: record.payment_invoice_id,
      invoice_number: record.payment_invoice_number,
      status_id: SENT_STATUS_ID,
      status_name: 'Sent',
    }
  }
  return null
}
```

2. Remove `invoicesState` and gate/narrow `useList` queries + pre-index cleaners by company:

Find (lines 139-221):
```tsx
  const [selectedJobsMap, setSelectedJobsMap] = useState<Record<string, CleaningJobListRow>>({})
  const [invoicesState, setInvoicesState] = useState<{
    key: string
    map: Record<string, ExistingJobInvoice[]>
  }>({ key: '', map: {} })
  const { data, isFetching, error } = useCleaningJobs(query, timeZone, isLoaded)
  // Only a user who may edit jobs gets the status dropdown; everyone else sees the colour tag.
  const { data: canEdit } = useCan({ resource: 'cleaning_jobs', action: 'edit' })
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
  const { data: canCreateFeedback } = useCan({ resource: 'cleaning_feedbacks', action: 'create' })
  // Only a user who may create invoices gets the Invoice action on a Done job.
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  // Only a user who may create hour extensions can click In Progress hours to extend.
  const { data: canExtendHours } = useCan({
    resource: 'cleaning_jobs_hour_durations',
    action: 'create',
  })
  const { result: cleanerRows } = useList<Cleaner>({
    resource: 'cleaners',
    pagination: { mode: 'off' },
    // The filter bar already watches this resource live; a second live subscription to it throws.
    liveMode: 'off',
  })
  const { result: companyCleanerRows } = useList<CompanyCleaner>({
    resource: 'company_cleaners',
    pagination: { mode: 'off' },
    liveMode: 'off',
  })
  const worksForCompany = useMemo(
    () => new Set(companyCleanerRows.data.map((link) => `${link.company_id}:${link.cleaner_id}`)),
    [companyCleanerRows.data],
  )
  // Each client's preferred cleaners (the same rows the create and edit pickers read).
  const { result: preferredRows } = useList<PreferredCleaner>({
    resource: 'preferred_cleaners',
    pagination: { mode: 'off' },
    meta: { select: 'client_id, cleaner_id' },
    liveMode: 'off',
  })
  const preferredPairs = useMemo(
    () => new Set(preferredRows.data.map((link) => `${link.client_id}:${link.cleaner_id}`)),
    [preferredRows.data],
  )
  const cleanerChoices = useMemo(
    () =>
      cleanerRows.data
        .map((cleaner) => ({
          id: cleaner.id,
          name: [cleaner.first_name, cleaner.middle_name, cleaner.last_name]
            .filter(Boolean)
            .join(' '),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [cleanerRows.data],
  )
  const { result: statusRows } = useList<CleaningStatus>({
    resource: 'cleaning_statuses',
    pagination: { mode: 'off' },
    // The filter bar already watches this resource live; a second live subscription to it throws.
    liveMode: 'off',
  })
  const statuses = useMemo(
    () => [...statusRows.data].sort((a, b) => a.sort_order - b.sort_order),
    [statusRows.data],
  )
  const { result: typeRows } = useList<CleaningType>({
    resource: 'cleaning_types',
    pagination: { mode: 'off' },
    // The filter bar already watches this resource live; a second live subscription to it throws.
    liveMode: 'off',
  })
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    liveMode: 'off',
  })
```

Replace with:
```tsx
  const [selectedJobsMap, setSelectedJobsMap] = useState<Record<string, CleaningJobListRow>>({})
  const { data, isFetching, error } = useCleaningJobs(query, timeZone, isLoaded)
  // Only a user who may edit jobs gets the status dropdown; everyone else sees the colour tag.
  const { data: canEdit } = useCan({ resource: 'cleaning_jobs', action: 'edit' })
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
  const { data: canCreateFeedback } = useCan({ resource: 'cleaning_feedbacks', action: 'create' })
  // Only a user who may create invoices gets the Invoice action on a Done job.
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  // Only a user who may create hour extensions can click In Progress hours to extend.
  const { data: canExtendHours } = useCan({
    resource: 'cleaning_jobs_hour_durations',
    action: 'create',
  })
  const canEditJobs = canEdit?.can === true
  const { result: cleanerRows } = useList<Cleaner>({
    resource: 'cleaners',
    pagination: { mode: 'off' },
    meta: { select: 'id, first_name, middle_name, last_name' },
    liveMode: 'off',
    queryOptions: { enabled: canEditJobs },
  })
  const { result: companyCleanerRows } = useList<CompanyCleaner>({
    resource: 'company_cleaners',
    pagination: { mode: 'off' },
    meta: { select: 'company_id, cleaner_id' },
    liveMode: 'off',
    queryOptions: { enabled: canEditJobs },
  })
  // Each client's preferred cleaners for the current page only (avoids loading all rows past max_rows).
  const pageClientIds = useMemo(
    () => Array.from(new Set((data?.rows ?? []).map((row) => row.client_id))),
    [data?.rows],
  )
  const { result: preferredRows } = useList<PreferredCleaner>({
    resource: 'preferred_cleaners',
    pagination: { mode: 'off' },
    filters:
      pageClientIds.length > 0
        ? [{ field: 'client_id', operator: 'in', value: pageClientIds }]
        : [],
    meta: { select: 'client_id, cleaner_id' },
    liveMode: 'off',
    queryOptions: { enabled: canEditJobs && pageClientIds.length > 0 },
  })
  const preferredPairs = useMemo(
    () => new Set(preferredRows.data.map((link) => `${link.client_id}:${link.cleaner_id}`)),
    [preferredRows.data],
  )
  const cleanersByCompany = useMemo(() => {
    const byId = new Map(
      cleanerRows.data.map((cleaner) => [
        cleaner.id,
        {
          id: cleaner.id,
          name: [cleaner.first_name, cleaner.middle_name, cleaner.last_name]
            .filter(Boolean)
            .join(' '),
        },
      ]),
    )
    const grouped = new Map<string, { id: string; name: string }[]>()
    for (const link of companyCleanerRows.data) {
      const cleaner = byId.get(link.cleaner_id)
      if (!cleaner) continue
      const list = grouped.get(link.company_id) ?? []
      list.push(cleaner)
      grouped.set(link.company_id, list)
    }
    for (const list of grouped.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name))
    }
    return grouped
  }, [cleanerRows.data, companyCleanerRows.data])
  const { result: statusRows } = useList<CleaningStatus>({
    resource: 'cleaning_statuses',
    pagination: { mode: 'off' },
    meta: { select: 'id, name, color_motif, sort_order' },
    liveMode: 'off',
    queryOptions: { enabled: canEditJobs },
  })
  const statuses = useMemo(
    () => [...statusRows.data].sort((a, b) => a.sort_order - b.sort_order),
    [statusRows.data],
  )
  const { result: typeRows } = useList<CleaningType>({
    resource: 'cleaning_types',
    pagination: { mode: 'off' },
    meta: { select: 'id, name, color_motif' },
    liveMode: 'off',
    queryOptions: { enabled: canEditJobs },
  })
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    liveMode: 'off',
  })
```

3. Remove the `useEffect` invoice-fetch block and use `lockedInvoiceFromJob`:

Find (lines 285-356):
```tsx
  const doneRowIdsKey = (data?.rows ?? [])
    .filter((row) => row.status_name === DONE_STATUS_NAME)
    .map((row) => row.id)
    .join(',')

  useEffect(() => {
    if (canCreateInvoice?.can !== true || doneRowIdsKey === '') return
    let cancelled = false
    void fetchInvoicesForCleaningJobs(supabase, doneRowIdsKey.split(','))
      .then((invoices) => {
        if (cancelled) return
        const map: Record<string, ExistingJobInvoice[]> = {}
        for (const inv of invoices) {
          for (const jobId of inv.cleaning_job_ids) {
            const list = map[jobId] ?? []
            list.push(inv)
            map[jobId] = list
          }
        }
        setInvoicesState({ key: doneRowIdsKey, map })
      })
      .catch(() => {
        if (!cancelled) setInvoicesState({ key: doneRowIdsKey, map: {} })
      })
    return () => {
      cancelled = true
    }
  }, [canCreateInvoice?.can, doneRowIdsKey])

  const invoicesByJobId = useMemo(
    () =>
      canCreateInvoice?.can === true && invoicesState.key === doneRowIdsKey
        ? invoicesState.map
        : {},
    [canCreateInvoice?.can, doneRowIdsKey, invoicesState],
  )

  const selectedJobIds = Object.keys(selectedJobsMap)
  const selectedJobs = Object.values(selectedJobsMap)
  const firstSelected = selectedJobs[0]
  const selectedCompanyId = firstSelected?.company_id
  const sameCompany =
    selectedCompanyId !== undefined &&
    selectedJobs.every((item) => item.company_id === selectedCompanyId)
  const selectedCompany =
    selectedCompanyId !== undefined
      ? companyRows.data.find((company) => company.id === selectedCompanyId)
      : undefined
  const selectedTotal = selectedJobs.reduce((sum, item) => sum + item.total_rate, 0)
  const uniqueSelectedClients = new Set(selectedJobs.map((item) => item.client_id)).size
  const isParentCompanyOfUser =
    selectedCompanyId !== undefined &&
    jobPrefillOptions.worksForCompanyIds.includes(selectedCompanyId)
  const needsClientWarning = sameCompany && uniqueSelectedClients > 1 && !isParentCompanyOfUser
  const visibleDoneCompanies = new Set(
    (data?.rows ?? [])
      .filter((row) => row.status_name === DONE_STATUS_NAME)
      .map((row) => row.company_id),
  )

  const disabledReason = (record: CleaningJobListRow): string | null => {
    if (record.status_name !== DONE_STATUS_NAME) return 'Only Done jobs can be invoiced'
    const locked = (invoicesByJobId[record.id] ?? []).find(
      (inv) => inv.status_id !== DRAFT_STATUS_ID,
    )
    if (locked)
      return `Already on ${locked.status_name.toLowerCase()} invoice ${locked.invoice_number}`
    if (selectedCompanyId !== undefined && record.company_id !== selectedCompanyId) {
      return `Already selecting jobs for ${selectedCompany?.name ?? 'another company'}`
    }
    return null
  }
```

Replace with:
```tsx
  const selectedJobIds = Object.keys(selectedJobsMap)
  const selectedJobs = Object.values(selectedJobsMap)
  const firstSelected = selectedJobs[0]
  const selectedCompanyId = firstSelected?.company_id
  const sameCompany =
    selectedCompanyId !== undefined &&
    selectedJobs.every((item) => item.company_id === selectedCompanyId)
  const selectedCompany =
    selectedCompanyId !== undefined
      ? companyRows.data.find((company) => company.id === selectedCompanyId)
      : undefined
  const selectedTotal = selectedJobs.reduce((sum, item) => sum + item.total_rate, 0)
  const uniqueSelectedClients = new Set(selectedJobs.map((item) => item.client_id)).size
  const isParentCompanyOfUser =
    selectedCompanyId !== undefined &&
    jobPrefillOptions.worksForCompanyIds.includes(selectedCompanyId)
  const needsClientWarning = sameCompany && uniqueSelectedClients > 1 && !isParentCompanyOfUser
  const visibleDoneCompanies = new Set(
    (data?.rows ?? [])
      .filter((row) => row.status_name === DONE_STATUS_NAME)
      .map((row) => row.company_id),
  )

  const disabledReason = (record: CleaningJobListRow): string | null => {
    if (record.status_name !== DONE_STATUS_NAME) return 'Only Done jobs can be invoiced'
    const locked = lockedInvoiceFromJob(record)
    if (locked)
      return `Already on ${locked.status_name.toLowerCase()} invoice ${locked.invoice_number}`
    if (selectedCompanyId !== undefined && record.company_id !== selectedCompanyId) {
      return `Already selecting jobs for ${selectedCompany?.name ?? 'another company'}`
    }
    return null
  }
```

4. Update `assignee` column to use `cleanersByCompany`, `total_rate` to use `formatCad`, `actions` to use `lockedInvoiceFromJob`, and `columns` dependencies:

Find (lines 433-453):
```tsx
            return canEdit?.can === true && !isJobCancelled(record) ? (
              <CleaningJobAssigneesSelect
                jobId={record.id}
                clientId={record.client_id}
                clientName={record.client_name}
                assigned={record.cleaners.map((cleaner) => ({
                  id: cleaner.cleaner_id,
                  name: cleaner.full_name,
                }))}
                cleaners={cleanerChoices
                  .filter(
                    (cleaner) =>
                      worksForCompany.has(`${record.company_id}:${cleaner.id}`) ||
                      record.cleaners.some((assigned) => assigned.cleaner_id === cleaner.id),
                  )
                  .map((cleaner) => ({
                    ...cleaner,
                    preferred: preferredPairs.has(`${record.client_id}:${cleaner.id}`),
                  }))
                  // The client's preferred cleaners come first; each group keeps the name order.
                  .sort((a, b) => (b.preferred ? 1 : 0) - (a.preferred ? 1 : 0))}
              >
                {content}
              </CleaningJobAssigneesSelect>
```

Replace with:
```tsx
            const companyCleaners = cleanersByCompany.get(record.company_id) ?? []
            const companyCleanerIds = new Set(companyCleaners.map((cleaner) => cleaner.id))
            const keptOutsideCompany = record.cleaners
              .filter((assigned) => !companyCleanerIds.has(assigned.cleaner_id))
              .map((assigned) => ({ id: assigned.cleaner_id, name: assigned.full_name }))
            const combined =
              keptOutsideCompany.length === 0
                ? companyCleaners
                : [...companyCleaners, ...keptOutsideCompany].sort((a, b) =>
                    a.name.localeCompare(b.name),
                  )
            return canEdit?.can === true && !isJobCancelled(record) ? (
              <CleaningJobAssigneesSelect
                jobId={record.id}
                clientId={record.client_id}
                clientName={record.client_name}
                assigned={record.cleaners.map((cleaner) => ({
                  id: cleaner.cleaner_id,
                  name: cleaner.full_name,
                }))}
                cleaners={combined
                  .map((cleaner) => ({
                    ...cleaner,
                    preferred: preferredPairs.has(`${record.client_id}:${cleaner.id}`),
                  }))
                  // The client's preferred cleaners come first; each group keeps the name order.
                  .sort((a, b) => (b.preferred ? 1 : 0) - (a.preferred ? 1 : 0))}
              >
                {content}
              </CleaningJobAssigneesSelect>
```

Find (lines 771-809):
```tsx
      total_rate: (
        <Table.Column<CleaningJobListRow>
          key="total_rate"
          title="Total Rate (CAD)"
          dataIndex="total_rate"
          sorter
          sortOrder={sortOrderFor('total_rate')}
          {...headerCell('total_rate')}
          render={(value: number) => CAD.format(value)}
        />
      ),
      payment_status: (
        <Table.Column<CleaningJobListRow>
          key="payment_status"
          title="Payment Status"
          sorter
          sortOrder={sortOrderFor('payment_status')}
          {...headerCell('payment_status')}
          render={(_, record) => {
            const { label, motif, tooltip } = formatJobPaymentStatus(record)
            const tag = <ColorMotifTag motif={motif}>{label}</ColorMotifTag>
            const linked = record.payment_invoice_id ? (
              <Link to={`/invoices/show/${record.payment_invoice_id}`}>{tag}</Link>
            ) : (
              tag
            )
            return tooltip ? <Tooltip title={tooltip}>{linked}</Tooltip> : linked
          }}
        />
      ),
      actions: (
        <Table.Column<CleaningJobListRow>
          key="actions"
          title="Actions"
          fixed="right"
          render={(_, record) => {
            const lockedInvoice = (invoicesByJobId[record.id] ?? []).find(
              (inv) => inv.status_id !== DRAFT_STATUS_ID,
            )
            return (
```

Replace with:
```tsx
      total_rate: (
        <Table.Column<CleaningJobListRow>
          key="total_rate"
          title="Total Rate (CAD)"
          dataIndex="total_rate"
          sorter
          sortOrder={sortOrderFor('total_rate')}
          {...headerCell('total_rate')}
          render={(value: number) => formatCad(value)}
        />
      ),
      payment_status: (
        <Table.Column<CleaningJobListRow>
          key="payment_status"
          title="Payment Status"
          sorter
          sortOrder={sortOrderFor('payment_status')}
          {...headerCell('payment_status')}
          render={(_, record) => {
            const { label, motif, tooltip } = formatJobPaymentStatus(record)
            const tag = <ColorMotifTag motif={motif}>{label}</ColorMotifTag>
            const linked = record.payment_invoice_id ? (
              <Link to={`/invoices/show/${record.payment_invoice_id}`}>{tag}</Link>
            ) : (
              tag
            )
            return tooltip ? <Tooltip title={tooltip}>{linked}</Tooltip> : linked
          }}
        />
      ),
      actions: (
        <Table.Column<CleaningJobListRow>
          key="actions"
          title="Actions"
          fixed="right"
          render={(_, record) => {
            const lockedInvoice = lockedInvoiceFromJob(record)
            return (
```

Find (lines 881-902):
```tsx
  }, [
    canCreateFeedback?.can,
    canCreateInvoice?.can,
    canCreateJob?.can,
    canEdit?.can,
    canExtendHours?.can,
    cleanerChoices,
    cleaningTypes,
    invoiceCheck.checkAndProceed,
    invoiceCheck.checkingJobIds,
    invoiceCheck.isChecking,
    invoicesByJobId,
    jobPrefillOptions,
    preferredPairs,
    query.sortBy,
    query.sortDir,
    runPostDoneChecks,
    statuses,
    timeZone,
    worksForCompany,
  ])
```

Replace with:
```tsx
  }, [
    canCreateFeedback?.can,
    canCreateInvoice?.can,
    canCreateJob?.can,
    canEdit?.can,
    canExtendHours?.can,
    cleanersByCompany,
    cleaningTypes,
    invoiceCheck.checkAndProceed,
    invoiceCheck.checkingJobIds,
    invoiceCheck.isChecking,
    jobPrefillOptions,
    preferredPairs,
    query.sortBy,
    query.sortDir,
    runPostDoneChecks,
    statuses,
    timeZone,
  ])
```

Edit `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`:

Find (lines 43-47):
```tsx
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

const CAD = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })
const CARD_BODY_STYLE = { body: { padding: '14px 18px' } } as const
```

Replace with:
```tsx
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

const CARD_BODY_STYLE = { body: { padding: '14px 18px' } } as const
```

Find (line 324):
```tsx
                    <Metric label="Total rate" value={job ? CAD.format(job.total_rate) : '-'} />
```

Replace with:
```tsx
                    <Metric label="Total rate" value={job ? formatCad(job.total_rate) : '-'} />
```

#### Step 7: Create `useClientFilterSelect` and update `CleaningJobFilterBar.tsx`

Create `src/shared/client-select/useClientFilterSelect.ts` in full:

```ts
import { useInfiniteList, useList } from '@refinedev/core'
import type { SelectProps } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import type { Client } from '@/types/db'

type ClientOptionRow = Pick<Client, 'id' | 'name'>

const PAGE_SIZE = 25
const SEARCH_DEBOUNCE_MS = 300
const SCROLL_THRESHOLD_PX = 16

/**
 * Paginated server-side client picker for multi-select filter bars (`CleaningJobFilterBar`,
 * `InvoiceList`). Loads 25 clients per page (`id, name` only) with debounced `name` search and
 * infinite scroll, while resolving any URL-selected IDs via an `in` query so tags and filter chips
 * never render raw UUIDs or "Unknown" even when total clients exceed PostgREST's 1,000-row limit.
 */
export function useClientFilterSelect(selectedIds: readonly string[], enabled: boolean) {
  const [searchText, setSearchText] = useState('')
  const [debouncedText, setDebouncedText] = useState('')
  const [chosenLabels, setChosenLabels] = useState<Record<string, string>>({})

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedText(searchText.trim())
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [searchText])

  const { query } = useInfiniteList<ClientOptionRow>({
    resource: 'clients',
    filters: debouncedText ? [{ field: 'name', operator: 'contains', value: debouncedText }] : [],
    sorters: [{ field: 'name', order: 'asc' }],
    pagination: { pageSize: PAGE_SIZE },
    meta: { select: 'id, name' },
    liveMode: 'off',
    queryOptions: { enabled },
  })

  const loadedItems = useMemo(
    () => query.data?.pages.flatMap((page) => page.data) ?? [],
    [query.data],
  )

  const loadedLabelMap = useMemo(() => {
    const map = new Map<string, string>(Object.entries(chosenLabels))
    for (const item of loadedItems) {
      map.set(item.id, item.name)
    }
    return map
  }, [chosenLabels, loadedItems])

  const missingSelectedIds = useMemo(
    () => selectedIds.filter((id) => !loadedLabelMap.has(id)),
    [selectedIds, loadedLabelMap],
  )

  const { result: selectedResult } = useList<ClientOptionRow>({
    resource: 'clients',
    filters:
      missingSelectedIds.length > 0
        ? [{ field: 'id', operator: 'in', value: missingSelectedIds }]
        : [],
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    liveMode: 'off',
    queryOptions: { enabled: missingSelectedIds.length > 0 },
  })

  const labelMap = useMemo(() => {
    const map = new Map<string, string>(loadedLabelMap)
    for (const item of selectedResult.data) {
      map.set(item.id, item.name)
    }
    return map
  }, [loadedLabelMap, selectedResult.data])

  const options = useMemo(() => {
    const list = loadedItems.map((item) => ({ value: item.id, label: item.name }))
    const seen = new Set(list.map((option) => option.value))
    for (const id of selectedIds) {
      if (seen.has(id)) continue
      const label = labelMap.get(id)
      if (label !== undefined) {
        list.unshift({ value: id, label })
        seen.add(id)
      }
    }
    return list
  }, [loadedItems, selectedIds, labelMap])

  const rememberSelected = (nextIds: string[]) => {
    setChosenLabels((prev) => {
      let changed = false
      const next = { ...prev }
      for (const id of nextIds) {
        if (next[id] !== undefined) continue
        const label = labelMap.get(id)
        if (label !== undefined) {
          next[id] = label
          changed = true
        }
      }
      return changed ? next : prev
    })
  }

  const onPopupScroll: SelectProps['onPopupScroll'] = (event) => {
    const list = event.currentTarget
    const nearEnd = list.scrollTop + list.clientHeight >= list.scrollHeight - SCROLL_THRESHOLD_PX
    if (nearEnd && query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage()
    }
  }

  const onOpenChange = (open: boolean) => {
    if (!open) setSearchText('')
  }

  return {
    options,
    labelMap,
    searchValue: searchText,
    rememberSelected,
    selectProps: {
      options,
      loading: query.isFetching,
      showSearch: true,
      filterOption: false,
      searchValue: searchText,
      onSearch: setSearchText,
      onPopupScroll,
      onOpenChange,
    } satisfies SelectProps,
  }
}
```

Create `src/shared/client-select/useClientFilterSelect.test.tsx` in full:

```tsx
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useClientFilterSelect } from '@/shared/client-select/useClientFilterSelect'

const useInfiniteList = vi.fn()
const useList = vi.fn()
const fetchNextPage = vi.fn()

vi.mock('@refinedev/core', () => ({
  useInfiniteList: (opts: unknown) => useInfiniteList(opts) as unknown,
  useList: (opts: unknown) => useList(opts) as unknown,
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  useInfiniteList.mockReturnValue({
    query: {
      data: { pages: [{ data: [{ id: 'c1', name: 'Alice' }] }] },
      isFetching: false,
      hasNextPage: true,
      isFetchingNextPage: false,
      fetchNextPage,
    },
  })
  useList.mockReturnValue({ result: { data: [] } })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useClientFilterSelect', () => {
  it('loads paginated clients with id, name select and liveMode off', () => {
    const { result } = renderHook(() => useClientFilterSelect([], true))
    expect(result.current.options).toEqual([{ value: 'c1', label: 'Alice' }])
    expect(useInfiniteList).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'clients',
        pagination: { pageSize: 25 },
        meta: { select: 'id, name' },
        liveMode: 'off',
        queryOptions: { enabled: true },
      }),
    )
  })

  it('resolves URL-selected IDs missing from loaded pages via an in query', () => {
    useList.mockReturnValue({ result: { data: [{ id: 'c99', name: 'Zara' }] } })
    const { result } = renderHook(() => useClientFilterSelect(['c99'], false))

    expect(useList).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'clients',
        filters: [{ field: 'id', operator: 'in', value: ['c99'] }],
        meta: { select: 'id, name' },
        liveMode: 'off',
        queryOptions: { enabled: true },
      }),
    )
    expect(result.current.labelMap.get('c99')).toBe('Zara')
    expect(result.current.options).toEqual([
      { value: 'c99', label: 'Zara' },
      { value: 'c1', label: 'Alice' },
    ])
  })

  it('debounces search text before passing contains filter to useInfiniteList', () => {
    const { result } = renderHook(() => useClientFilterSelect([], true))
    act(() => {
      result.current.selectProps.onSearch('  bob ')
    })
    expect(useInfiniteList).toHaveBeenLastCalledWith(expect.objectContaining({ filters: [] }))
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(useInfiniteList).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filters: [{ field: 'name', operator: 'contains', value: 'bob' }],
      }),
    )
  })
})
```

Now edit `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx`:

1. Import `useMemo` and `useClientFilterSelect`, and remove `Client` from `@/types/db`:

Find (lines 1-42):
```tsx
import { useEffect, useId, useRef, useState } from 'react'
import { useList } from '@refinedev/core'
import dayjs from 'dayjs'
import type { GetRef } from 'antd'
import '@/features/cleaning-jobs/components/CleaningJobFilterBar.css'
import { CloseOutlined, FilterOutlined } from '@ant-design/icons'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DatePicker,
  Flex,
  Input,
  Rate,
  Segmented,
  Select,
  Space,
  Tag,
  Typography,
  Tooltip,
} from 'antd'
import {
  DATE_RANGE_LABELS,
  EMPTY_FILTERS,
  PAYMENT_STATUS_FILTER_OPTIONS,
  type CleaningJobFilters,
  type DateRangeKey,
  type PaymentStatusFilter,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import {
  buildFilterChips,
  countPanelFilters,
  ratingLabel,
} from '@/features/cleaning-jobs/utils/filterChips'
import type {
  Cleaner,
  CleaningStatus,
  CleaningType,
  Client,
  Company,
  RecurringType,
} from '@/types/db'
```

Replace with:
```tsx
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useList } from '@refinedev/core'
import dayjs from 'dayjs'
import type { GetRef } from 'antd'
import '@/features/cleaning-jobs/components/CleaningJobFilterBar.css'
import { CloseOutlined, FilterOutlined } from '@ant-design/icons'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DatePicker,
  Flex,
  Input,
  Rate,
  Segmented,
  Select,
  Space,
  Tag,
  Typography,
  Tooltip,
} from 'antd'
import {
  DATE_RANGE_LABELS,
  EMPTY_FILTERS,
  PAYMENT_STATUS_FILTER_OPTIONS,
  type CleaningJobFilters,
  type DateRangeKey,
  type PaymentStatusFilter,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import {
  buildFilterChips,
  countPanelFilters,
  ratingLabel,
} from '@/features/cleaning-jobs/utils/filterChips'
import { useClientFilterSelect } from '@/shared/client-select/useClientFilterSelect'
import type {
  Cleaner,
  CleaningStatus,
  CleaningType,
  Company,
  RecurringType,
} from '@/types/db'
```

2. Fix `toOptions` $O(n^2)$ lookup, use `useClientFilterSelect`, and memoize options/chips:

Find (lines 87-105):
```tsx
/** Select options sorted by sort_order (for statuses) or label (others). */
function toOptions<T extends { id: string; sort_order?: number }>(
  rows: T[],
  label: (row: T) => string,
  sortByOrder?: boolean,
): Option[] {
  return rows
    .map((row) => ({ value: row.id, label: label(row) }))
    .sort((a, b) => {
      const ra = rows.find((r) => r.id === a.value)
      const rb = rows.find((r) => r.id === b.value)
      if (sortByOrder && ra?.sort_order != null && rb?.sort_order != null) {
        return ra.sort_order - rb.sort_order
      }
      return a.label.localeCompare(b.label)
    })
}

function toLookup(options: Option[]): Map<string, string> {
  return new Map(options.map((option) => [option.value, option.label]))
}
```

Replace with:
```tsx
/** Select options sorted by sort_order (for statuses) or label (others). */
function toOptions<T extends { id: string; sort_order?: number }>(
  rows: T[],
  label: (row: T) => string,
  sortByOrder?: boolean,
): Option[] {
  return rows
    .map((row) => ({ value: row.id, label: label(row), order: row.sort_order }))
    .sort((a, b) => {
      if (sortByOrder && a.order != null && b.order != null) {
        return a.order - b.order
      }
      return a.label.localeCompare(b.label)
    })
    .map(({ value, label: optionLabel }) => ({ value, label: optionLabel }))
}

function toLookup(options: Option[]): Map<string, string> {
  return new Map(options.map((option) => [option.value, option.label]))
}
```

Find (lines 124-164):
```tsx
  // One option list per filter, loaded once (no paging) and searched in the browser.
  const { result: cleanerRows } = useList<Cleaner>({
    resource: 'cleaners',
    pagination: { mode: 'off' },
  })
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
  })
  const { result: clientRows } = useList<Client>({
    resource: 'clients',
    pagination: { mode: 'off' },
  })
  const { result: typeRows } = useList<CleaningType>({
    resource: 'cleaning_types',
    pagination: { mode: 'off' },
  })
  const { result: statusRows } = useList<CleaningStatus>({
    resource: 'cleaning_statuses',
    pagination: { mode: 'off' },
  })
  const { result: recurringRows } = useList<RecurringType>({
    resource: 'recurring_types',
    pagination: { mode: 'off' },
  })
  const cleaners = toOptions(cleanerRows.data, (c) =>
    [c.first_name, c.middle_name, c.last_name].filter(Boolean).join(' '),
  )
  const companies = toOptions(companyRows.data, (c) => c.name)
  const cleaningStatuses = toOptions(statusRows.data, (s) => s.name, true)
  const clients = toOptions(clientRows.data, (c) => c.name)
  const cleaningTypes = toOptions(typeRows.data, (c) => c.name)
  const recurringTypes = toOptions(recurringRows.data, (r) => r.name, true)

  const chips = buildFilterChips(value, {
    cleaners: toLookup(cleaners),
    companies: toLookup(companies),
    cleaningStatuses: toLookup(cleaningStatuses),
    clients: toLookup(clients),
    cleaningTypes: toLookup(cleaningTypes),
    recurringTypes: toLookup(recurringTypes),
  })
```

Replace with:
```tsx
  // Reference option lists with narrow columns; clients use paginated server-side search.
  const { result: cleanerRows } = useList<Cleaner>({
    resource: 'cleaners',
    pagination: { mode: 'off' },
    meta: { select: 'id, first_name, middle_name, last_name' },
    liveMode: 'off',
  })
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    liveMode: 'off',
  })
  const clientSelect = useClientFilterSelect(value.clientIds, panelOpen)
  const { result: typeRows } = useList<CleaningType>({
    resource: 'cleaning_types',
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    liveMode: 'off',
  })
  const { result: statusRows } = useList<CleaningStatus>({
    resource: 'cleaning_statuses',
    pagination: { mode: 'off' },
    meta: { select: 'id, name, sort_order' },
    liveMode: 'off',
  })
  const { result: recurringRows } = useList<RecurringType>({
    resource: 'recurring_types',
    pagination: { mode: 'off' },
    meta: { select: 'id, name, sort_order' },
    liveMode: 'off',
  })
  const cleaners = useMemo(
    () =>
      toOptions(cleanerRows.data, (c) =>
        [c.first_name, c.middle_name, c.last_name].filter(Boolean).join(' '),
      ),
    [cleanerRows.data],
  )
  const companies = useMemo(() => toOptions(companyRows.data, (c) => c.name), [companyRows.data])
  const cleaningStatuses = useMemo(
    () => toOptions(statusRows.data, (s) => s.name, true),
    [statusRows.data],
  )
  const cleaningTypes = useMemo(() => toOptions(typeRows.data, (c) => c.name), [typeRows.data])
  const recurringTypes = useMemo(
    () => toOptions(recurringRows.data, (r) => r.name, true),
    [recurringRows.data],
  )

  const chips = useMemo(
    () =>
      buildFilterChips(value, {
        cleaners: toLookup(cleaners),
        companies: toLookup(companies),
        cleaningStatuses: toLookup(cleaningStatuses),
        clients: clientSelect.labelMap,
        cleaningTypes: toLookup(cleaningTypes),
        recurringTypes: toLookup(recurringTypes),
      }),
    [value, cleaners, companies, cleaningStatuses, clientSelect.labelMap, cleaningTypes, recurringTypes],
  )
```

3. Remove `client` from `idFilters` and wire `clientSelect` into its `<Select>`:

Find (lines 184-228):
```tsx
  const idFilters: IdFilter[] = [
    {
      key: 'cleaner',
      field: 'cleanerIds',
      label: 'Cleaner',
      placeholder: 'Any cleaner',
      options: cleaners,
    },
    {
      key: 'company',
      field: 'companyIds',
      label: 'Company',
      placeholder: 'Any company',
      options: companies,
    },
    {
      key: 'status',
      field: 'cleaningStatusIds',
      label: 'Status',
      placeholder: 'Any status',
      options: cleaningStatuses,
    },
    {
      key: 'client',
      field: 'clientIds',
      label: 'Client',
      placeholder: 'Any client',
      options: clients,
    },
    {
      key: 'cleaning-type',
      field: 'cleaningTypeIds',
      label: 'Cleaning type',
      placeholder: 'Any cleaning type',
      options: cleaningTypes,
    },
    {
      key: 'recurring-type',
      field: 'recurringTypeIds',
      label: 'Recurring',
      placeholder: 'Any recurring type',
      options: recurringTypes,
    },
  ]
```

Replace with:
```tsx
  const idFilters: IdFilter[] = [
    {
      key: 'cleaner',
      field: 'cleanerIds',
      label: 'Cleaner',
      placeholder: 'Any cleaner',
      options: cleaners,
    },
    {
      key: 'company',
      field: 'companyIds',
      label: 'Company',
      placeholder: 'Any company',
      options: companies,
    },
    {
      key: 'status',
      field: 'cleaningStatusIds',
      label: 'Status',
      placeholder: 'Any status',
      options: cleaningStatuses,
    },
    {
      key: 'cleaning-type',
      field: 'cleaningTypeIds',
      label: 'Cleaning type',
      placeholder: 'Any cleaning type',
      options: cleaningTypes,
    },
    {
      key: 'recurring-type',
      field: 'recurringTypeIds',
      label: 'Recurring',
      placeholder: 'Any recurring type',
      options: recurringTypes,
    },
  ]
```

Find (lines 306-325):
```tsx
            {idFilters.map(({ key, field, label, placeholder, options }) => (
              <Select
                key={key}
                id={`${ids}-${key}`}
                aria-label={label}
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                maxTagCount="responsive"
                placeholder={placeholder}
                style={PANEL_SELECT_STYLE}
                options={options}
                value={value[field]}
                onChange={(selectedIds: string[]) => {
                  onChange({ ...value, [field]: selectedIds })
                }}
              />
            ))}
```

Replace with:
```tsx
            {idFilters.map(({ key, field, label, placeholder, options }) => (
              <Select
                key={key}
                id={`${ids}-${key}`}
                aria-label={label}
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                maxTagCount="responsive"
                placeholder={placeholder}
                style={PANEL_SELECT_STYLE}
                options={options}
                value={value[field]}
                onChange={(selectedIds: string[]) => {
                  onChange({ ...value, [field]: selectedIds })
                }}
              />
            ))}
            <Select
              id={`${ids}-client`}
              aria-label="Client"
              mode="multiple"
              allowClear
              maxTagCount="responsive"
              placeholder="Any client"
              style={PANEL_SELECT_STYLE}
              {...clientSelect.selectProps}
              value={value.clientIds}
              onChange={(selectedIds: string[]) => {
                clientSelect.rememberSelected(selectedIds)
                onChange({ ...value, clientIds: selectedIds })
              }}
            />
```

#### Step 8: Use `useClientFilterSelect` in `InvoiceList`, narrow `ClientList`/`CleanerList` selects, and hoist formatters in `dashboardFormat.ts`

Edit `src/features/invoices/pages/InvoiceList.tsx`:

1. Import `useClientFilterSelect` and remove `Client` from `@/types/db`:

Find (lines 37-40):
```tsx
import { CompanyTag } from '@/shared/company/CompanyTag'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Client, Company } from '@/types/db'
```

Replace with:
```tsx
import { useClientFilterSelect } from '@/shared/client-select/useClientFilterSelect'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { Company } from '@/types/db'
```

2. Replace unpaginated `clients` `useList` with `useClientFilterSelect`:

Find (lines 57-83):
```tsx
  // The companies and clients the Bill From and Billed To filters offer. Loaded once (no paging).
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
  })
  const { result: clientRows } = useList<Client>({
    resource: 'clients',
    pagination: { mode: 'off' },
  })
  const issuerOptions = useMemo(
    () =>
      // The list is empty until the companies have loaded.
      ((companyRows.data as Company[] | undefined) ?? [])
        .map((company) => ({ value: company.id, label: company.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [companyRows.data],
  )
  const billToOptions = useMemo(() => {
    const clients = ((clientRows.data as Client[] | undefined) ?? [])
      .map((client) => ({ value: client.id, label: client.name }))
      .sort((a, b) => a.label.localeCompare(b.label))
    return [
      ...(issuerOptions.length > 0 ? [{ label: 'Companies', options: issuerOptions }] : []),
      ...(clients.length > 0 ? [{ label: 'Clients', options: clients }] : []),
    ]
  }, [clientRows.data, issuerOptions])
```

Replace with:
```tsx
  // Companies stay small and are loaded once; clients use paginated server-side search.
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    liveMode: 'off',
  })
  const issuerOptions = useMemo(
    () =>
      ((companyRows.data as Company[] | undefined) ?? [])
        .map((company) => ({ value: company.id, label: company.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [companyRows.data],
  )
  const selectedClientIds = useMemo(() => {
    const companyIds = new Set(issuerOptions.map((option) => option.value))
    return query.billToIds.filter((id) => !companyIds.has(id))
  }, [issuerOptions, query.billToIds])
  const clientSelect = useClientFilterSelect(selectedClientIds, true)
  const billToOptions = useMemo(() => {
    const term = clientSelect.searchValue.trim().toLowerCase()
    const matchingCompanies =
      term === ''
        ? issuerOptions
        : issuerOptions.filter((company) => company.label.toLowerCase().includes(term))
    const selectedExtraCompanies = issuerOptions.filter(
      (company) =>
        query.billToIds.includes(company.value) &&
        !matchingCompanies.some((match) => match.value === company.value),
    )
    const companyGroup = [...matchingCompanies, ...selectedExtraCompanies]
    return [
      ...(companyGroup.length > 0 ? [{ label: 'Companies', options: companyGroup }] : []),
      ...(clientSelect.options.length > 0
        ? [{ label: 'Clients', options: clientSelect.options }]
        : []),
    ]
  }, [clientSelect.options, clientSelect.searchValue, issuerOptions, query.billToIds])
```

3. Wire `clientSelect` search/scroll/loading props onto the `Billed To` `<Select>`:

Find (lines 202-215):
```tsx
        <Select
          aria-label="Billed To"
          mode="multiple"
          allowClear
          showSearch
          optionFilterProp="label"
          maxTagCount="responsive"
          placeholder="Any recipient"
          style={{ minWidth: 200 }}
          options={billToOptions}
          value={query.billToIds}
          onChange={(billToIds: string[]) => {
            setQuery({ ...query, billToIds, page: 1 })
          }}
        />
```

Replace with:
```tsx
        <Select
          aria-label="Billed To"
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          placeholder="Any recipient"
          style={{ minWidth: 200 }}
          {...clientSelect.selectProps}
          options={billToOptions}
          value={query.billToIds}
          onChange={(billToIds: string[]) => {
            clientSelect.rememberSelected(billToIds)
            setQuery({ ...query, billToIds, page: 1 })
          }}
        />
```

Edit `src/features/clients/pages/ClientList.tsx`:

Find (lines 66-70):
```tsx
  // The companies the list can be limited to. Loaded once (no paging), sorted by name.
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
  })
```

Replace with:
```tsx
  // The companies the list can be limited to. Loaded once (no paging), sorted by name.
  const { result: companyRows } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    liveMode: 'off',
  })
```

Edit `src/features/cleaners/pages/CleanerList.tsx`:

Find (lines 56-60):
```tsx
  const { result: companies } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
  })
```

Replace with:
```tsx
  const { result: companies } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    meta: { select: 'id, name' },
    sorters: [{ field: 'name', order: 'asc' }],
    liveMode: 'off',
  })
```

Edit `src/features/dashboard/utils/dashboardFormat.ts`:

Find (lines 58-89):
```ts
/** Formats "YYYY-MM-DD" as "Dec 2026" in UTC so calendar months never shift across time zones. */
export function formatMonthLabel(monthStartIso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${monthStartIso}T00:00:00Z`))
}

/** Formats "YYYY-MM-DD" as "Mon 28" in UTC. */
export function formatShortDayLabel(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(date)
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    day: 'numeric',
  }).format(date)
  return `${weekday} ${day}`
}

/** Formats "YYYY-MM-DD" as "Dec 28" in UTC. */
export function formatMonthDayLabel(isoDate: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}
```

Replace with:
```ts
const MONTH_YEAR_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  year: 'numeric',
})
const WEEKDAY_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' })
const DAY_NUM_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', day: 'numeric' })
const MONTH_DAY_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
})

/** Formats "YYYY-MM-DD" as "Dec 2026" in UTC so calendar months never shift across time zones. */
export function formatMonthLabel(monthStartIso: string): string {
  return MONTH_YEAR_FMT.format(new Date(`${monthStartIso}T00:00:00Z`))
}

/** Formats "YYYY-MM-DD" as "Mon 28" in UTC. */
export function formatShortDayLabel(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  return `${WEEKDAY_FMT.format(date)} ${DAY_NUM_FMT.format(date)}`
}

/** Formats "YYYY-MM-DD" as "Dec 28" in UTC. */
export function formatMonthDayLabel(isoDate: string): string {
  return MONTH_DAY_FMT.format(new Date(`${isoDate}T00:00:00Z`))
}
```

#### Step 9: Update `CleaningJobList.test.tsx`, `CleaningJobFilterBar.test.tsx`, and `InvoiceList.test.tsx`

Edit `src/features/cleaning-jobs/components/CleaningJobFilterBar.test.tsx`:

Find (lines 32-36):
```tsx
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: { data: rowsByResource[resource] ?? [] },
  }),
}))
```

Replace with:
```tsx
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: { data: rowsByResource[resource] ?? [] },
  }),
  useInfiniteList: ({ resource }: { resource: string }) => ({
    query: {
      data: { pages: [{ data: rowsByResource[resource] ?? [] }] },
      isFetching: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    },
  }),
}))
```

Edit `src/features/invoices/pages/InvoiceList.test.tsx`:

Find (lines 28-32):
```tsx
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: { data: resource === 'clients' ? clients : companies },
  }),
}))
```

Replace with:
```tsx
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: { data: resource === 'clients' ? clients : companies },
  }),
  useInfiniteList: () => ({
    query: {
      data: { pages: [{ data: clients }] },
      isFetching: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    },
  }),
}))
```

Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`:

Find (lines 119-138):
```tsx
  useCan: () => ({ data: { can: statusMock.canEdit } }),
}))
```

Replace with:
```tsx
  useInfiniteList: () => ({
    query: {
      data: { pages: [{ data: [] }] },
      isFetching: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    },
  }),
  useCan: () => ({ data: { can: statusMock.canEdit } }),
}))
```

Find (lines 860-930):
```tsx
  it('shows colored invoice icon buttons instead of status tags for Sent and Paid invoices and disables their checkboxes', async () => {
    const SENT_ID = 'f1000000-0000-0000-0000-000000000002'
    const PAID_ID = 'f1000000-0000-0000-0000-000000000003'
    statusMock.canEdit = true
    fetchInvoicesForCleaningJobs.mockResolvedValue([
      {
        id: SENT_ID,
        invoice_number: 'TT-20261201-02',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Xavier Ashby',
        bill_to_kind: 'client' as const,
        issued_by_name: 'The Tidy Team',
        total: 150,
        status_id: SENT_STATUS_ID,
        status_name: 'Sent',
        cleaning_job_ids: [JOB_1],
        total_job_count: 1,
      },
      {
        id: PAID_ID,
        invoice_number: 'TT-20261201-03',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Yara Bexley',
        bill_to_kind: 'client' as const,
        issued_by_name: 'The Tidy Team',
        total: 180,
        status_id: PAID_STATUS_ID,
        status_name: 'Paid',
        cleaning_job_ids: [JOB_2],
        total_job_count: 1,
      },
    ])
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: JOB_1,
            status_name: 'Done',
            company_id: COMPANY,
            client_id: CLIENT,
            client_name: 'Xavier Ashby',
          }),
          job({
            id: JOB_2,
            status_name: 'Done',
            company_id: COMPANY,
            client_id: 'e1000000-0000-0000-0000-000000000005',
            client_name: 'Yara Bexley',
          }),
        ],
        total: 2,
      },
      isFetching: false,
      error: null,
    })
    renderList()

    const sentButton = await screen.findByRole('button', {
      name: 'View sent invoice TT-20261201-02 for Xavier Ashby',
    })
    expect(sentButton).toHaveClass('ant-btn-color-blue', 'ant-btn-variant-filled')
    expect(sentButton.closest('a')).toHaveAttribute('href', `/invoices/show/${SENT_ID}`)
    expect(sentButton.closest('a')).toHaveAttribute('title', 'View TT-20261201-02 (Sent)')

    const paidButton = screen.getByRole('button', {
      name: 'View paid invoice TT-20261201-03 for Yara Bexley',
    })
    expect(paidButton).toHaveClass('ant-btn-color-green', 'ant-btn-variant-filled')
    expect(paidButton.closest('a')).toHaveAttribute('href', `/invoices/show/${PAID_ID}`)
    expect(paidButton.closest('a')).toHaveAttribute('title', 'View TT-20261201-03 (Paid)')

    expect(screen.queryByText('Sent')).toBeNull()
    expect(screen.queryByText('Paid')).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'Select Xavier Ashby job' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Select Yara Bexley job' })).toBeDisabled()
  })
```

Replace with:
```tsx
  it('shows colored invoice icon buttons instead of status tags for Sent and Paid invoices and disables their checkboxes', async () => {
    const SENT_ID = 'f1000000-0000-0000-0000-000000000002'
    const PAID_ID = 'f1000000-0000-0000-0000-000000000003'
    statusMock.canEdit = true
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({
            id: JOB_1,
            status_name: 'Done',
            company_id: COMPANY,
            client_id: CLIENT,
            client_name: 'Xavier Ashby',
            payment_status: 'awaiting_payment',
            payment_invoice_id: SENT_ID,
            payment_invoice_number: 'TT-20261201-02',
          }),
          job({
            id: JOB_2,
            status_name: 'Done',
            company_id: COMPANY,
            client_id: 'e1000000-0000-0000-0000-000000000005',
            client_name: 'Yara Bexley',
            payment_status: 'paid',
            payment_invoice_id: PAID_ID,
            payment_invoice_number: 'TT-20261201-03',
          }),
        ],
        total: 2,
      },
      isFetching: false,
      error: null,
    })
    renderList()

    const sentButton = await screen.findByRole('button', {
      name: 'View sent invoice TT-20261201-02 for Xavier Ashby',
    })
    expect(sentButton).toHaveClass('ant-btn-color-blue', 'ant-btn-variant-filled')
    expect(sentButton.closest('a')).toHaveAttribute('href', `/invoices/show/${SENT_ID}`)
    expect(sentButton.closest('a')).toHaveAttribute('title', 'View TT-20261201-02 (Sent)')

    const paidButton = screen.getByRole('button', {
      name: 'View paid invoice TT-20261201-03 for Yara Bexley',
    })
    expect(paidButton).toHaveClass('ant-btn-color-green', 'ant-btn-variant-filled')
    expect(paidButton.closest('a')).toHaveAttribute('href', `/invoices/show/${PAID_ID}`)
    expect(paidButton.closest('a')).toHaveAttribute('title', 'View TT-20261201-03 (Paid)')

    expect(screen.queryByText('Sent')).toBeNull()
    expect(screen.queryByText('Paid')).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'Select Xavier Ashby job' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Select Yara Bexley job' })).toBeDisabled()
    expect(fetchInvoicesForCleaningJobs).not.toHaveBeenCalled()
  })
```

Find (line 937, inside `blocks creation if Sent on click`):
```tsx
    fetchInvoicesForCleaningJobs.mockResolvedValueOnce([]).mockResolvedValueOnce([sentMatch])
```

Replace with:
```tsx
    fetchInvoicesForCleaningJobs.mockResolvedValueOnce([sentMatch])
```

Also clean up unused `SENT_STATUS_ID`, `PAID_STATUS_ID`, `DRAFT_STATUS_ID` imports in `CleaningJobList.test.tsx` only if unused (keep `DRAFT_STATUS_ID` and `SENT_STATUS_ID` — both are still used on lines 830 and 952; remove `PAID_STATUS_ID` if lint flags it). Check lines 13-17 of `CleaningJobList.test.tsx`:

Find (lines 13-17):
```tsx
import {
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  SENT_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'
```

Replace with:
```tsx
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
```

**Gate (Phase 3):**

```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
```

**Expect:**

- 0 lint errors, 0 typecheck errors, all Vitest suites pass without `.env.local`.

---

### Phase 4 — Edge Function Query Parallelization

#### Step 10: Batch independent queries with `Promise.all` in `supabase/functions/render-invoice/index.ts`

Edit `supabase/functions/render-invoice/index.ts`:

1. Parallelize `loadBillTo`:

Find (lines 125-147):
```ts
async function loadBillTo(
  db: Db,
  clientId: string | null,
  companyId: string | null,
  jobId: string | null = null,
) {
  if (clientId) {
    const job = await clientJobContact(db, clientId, jobId)
    return {
      name: await clientName(db, clientId),
      address: job.address,
      email: null,
      contactNo: job.contactNo,
    }
  }
  const company = await companyContact(db, companyId as string)
  const billing = await billingDetails(db, companyId as string)
  return {
    name: company.name,
    address: billing.address,
    email: billing.invoiceEmail,
    contactNo: company.contactNo,
  }
}
```

Replace with:
```ts
async function loadBillTo(
  db: Db,
  clientId: string | null,
  companyId: string | null,
  jobId: string | null = null,
) {
  if (clientId) {
    const [job, name] = await Promise.all([
      clientJobContact(db, clientId, jobId),
      clientName(db, clientId),
    ])
    return {
      name,
      address: job.address,
      email: null,
      contactNo: job.contactNo,
    }
  }
  const [company, billing] = await Promise.all([
    companyContact(db, companyId as string),
    billingDetails(db, companyId as string),
  ])
  return {
    name: company.name,
    address: billing.address,
    email: billing.invoiceEmail,
    contactNo: company.contactNo,
  }
}
```

2. Parallelize `loadSaved`:

Find (lines 169-175):
```ts
  const issuerId = inv.issued_by_company_id as string
  const issuerBilling = await billingDetails(db, issuerId)
  const linkedJobs = inv.invoice_cleaning_jobs as Array<{ cleaning_job_id?: string }> | undefined
  const firstJobId = Array.isArray(linkedJobs) ? (linkedJobs[0]?.cleaning_job_id ?? null) : null
  const billTo = await loadBillTo(db, inv.client_id, inv.bill_to_company_id, firstJobId)
  const issuer = await companyContact(db, issuerId)
  const hasLogo = await hasCompanyLogo(db, issuerId)
```

Replace with:
```ts
  const issuerId = inv.issued_by_company_id as string
  const linkedJobs = inv.invoice_cleaning_jobs as Array<{ cleaning_job_id?: string }> | undefined
  const firstJobId = Array.isArray(linkedJobs) ? (linkedJobs[0]?.cleaning_job_id ?? null) : null
  const [issuerBilling, billTo, issuer, hasLogo] = await Promise.all([
    billingDetails(db, issuerId),
    loadBillTo(db, inv.client_id, inv.bill_to_company_id, firstJobId),
    companyContact(db, issuerId),
    hasCompanyLogo(db, issuerId),
  ])
```

3. Parallelize `loadDraft`:

Find (lines 308-323):
```ts
  const { data: priced, error: priceError } = await db.rpc('price_invoice_lines', {
    p_lines: draft.lines,
    p_company_id: issuerId,
    p_tip: rawTip,
    p_show_qty: showQty,
    p_show_hours: showHours,
  })
  if (priceError) throw new HttpError(priceError.code === '22023' ? 422 : 500, priceError.message)

  const issuerBilling = await billingDetails(db, issuerId)
  const billTo = await loadBillTo(db, clientId, billToCompanyId)
  const issuer = await companyContact(db, issuerId)
  const hasLogo = await hasCompanyLogo(db, issuerId)
```

Replace with:
```ts
  const [{ data: priced, error: priceError }, issuerBilling, billTo, issuer, hasLogo] =
    await Promise.all([
      db.rpc('price_invoice_lines', {
        p_lines: draft.lines,
        p_company_id: issuerId,
        p_tip: rawTip,
        p_show_qty: showQty,
        p_show_hours: showHours,
      }),
      billingDetails(db, issuerId),
      loadBillTo(db, clientId, billToCompanyId),
      companyContact(db, issuerId),
      hasCompanyLogo(db, issuerId),
    ])
  if (priceError) throw new HttpError(priceError.code === '22023' ? 422 : 500, priceError.message)
```

**Gate (Phase 4):**

```bash
pnpm test:fn
```

**Expect:**

- All Deno tests in `supabase/functions/render-invoice/` and `supabase/functions/exchange-rate/` pass (0 failed).

---

### Phase 5 — Database Indexes, RPC Optimization & Docs

#### Step 11: Add migration `supabase/migrations/0112_performance_indexes_and_rpc_optimizations.sql`

Create `supabase/migrations/0112_performance_indexes_and_rpc_optimizations.sql` in full:

```sql
-- 0112_performance_indexes_and_rpc_optimizations:
-- 1) Enable pg_trgm in extensions schema and add GIN trigram indexes for search-heavy columns,
--    plus a standalone GiST index on cleaners_hours(effective_period) and a partial Done index.
-- 2) Scope get_dashboard_days_to_pay_and_invoice CTEs to relevant invoice/job IDs instead of
--    scanning full update history.
-- 3) Replace per-row public.contact_search(c) invocation in get_clients with a short-circuiting
--    EXISTS subquery over public.contacts.

-- ============================================================================
-- 1. Extensions & Indexes
-- ============================================================================

create extension if not exists pg_trgm with schema extensions;

create index clients_name_trgm_idx
  on public.clients using gin (lower(name) extensions.gin_trgm_ops);

create index companies_name_trgm_idx
  on public.companies using gin (lower(name) extensions.gin_trgm_ops);

create index contacts_first_name_trgm_idx
  on public.contacts using gin (lower(first_name) extensions.gin_trgm_ops);

create index contacts_last_name_trgm_idx
  on public.contacts using gin (lower(last_name) extensions.gin_trgm_ops);

create index contacts_contact_no_trgm_idx
  on public.contacts using gin (lower(coalesce(contact_no, '')) extensions.gin_trgm_ops);

create index properties_address_trgm_idx
  on public.properties using gin (
    lower(address_line_1 || ' ' || coalesce(address_line_2, '') || ' ' || city || ' ' || province_state || ' ' || postal_code)
    extensions.gin_trgm_ops
  );

create index cleaning_feedbacks_feedback_trgm_idx
  on public.cleaning_feedbacks using gin (lower(coalesce(feedback, '')) extensions.gin_trgm_ops);

create index invoices_number_trgm_idx
  on public.invoices using gin (lower(invoice_number) extensions.gin_trgm_ops);

create index cleaners_hours_effective_period_idx
  on public.cleaners_hours using gist (effective_period);

create index cleaning_jobs_done_schedule_idx
  on public.cleaning_jobs (schedule desc, id asc)
  include (client_id, total_rate)
  where cleaning_status_id = '10000000-0000-0000-0000-000000000004';

-- ============================================================================
-- 2. Scope get_dashboard_days_to_pay_and_invoice history scans
-- ============================================================================

create or replace function public.get_dashboard_days_to_pay_and_invoice(
  p_date_from date,
  p_date_to   date,
  p_time_zone text default 'America/Edmonton'
)
returns table (
  month_start         date,
  avg_days_to_pay     numeric,
  avg_days_to_invoice numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_tz      text        := public.dashboard_validate_range(p_date_from, p_date_to, p_time_zone);
  v_sent_id constant uuid := '20000000-0000-0000-0000-000000000002';
  v_paid_id constant uuid := '20000000-0000-0000-0000-000000000003';
  v_done_id constant uuid := '10000000-0000-0000-0000-000000000004';
  v_from    timestamptz := p_date_from::timestamp at time zone v_tz;
  v_to      timestamptz := (p_date_to + 1)::timestamp at time zone v_tz;
  v_m_start date        := date_trunc('month', p_date_from)::date;
  v_m_end   date        := date_trunc('month', p_date_to)::date;
begin
  return query
  with months as (
    select g.m::date as m_start
    from generate_series(v_m_start, v_m_end, interval '1 month') as g(m)
  ),
  paid_events as (
    select
      iu.invoice_id,
      max(iu.created_at) as paid_at
    from public.invoices_updates iu
    where iu.new_status_id = v_paid_id
      and iu.created_at >= v_from
      and iu.created_at < v_to
    group by iu.invoice_id
  ),
  sent_candidates as (
    select distinct iu.invoice_id
    from public.invoices_updates iu
    where iu.new_status_id = v_sent_id
      and iu.created_at >= v_from
      and iu.created_at < v_to
    union
    select pe.invoice_id from paid_events pe
  ),
  first_sent as (
    select
      iu.invoice_id,
      min(iu.created_at) as sent_at
    from public.invoices_updates iu
    where iu.new_status_id = v_sent_id
      and iu.invoice_id in (select sc.invoice_id from sent_candidates sc)
    group by iu.invoice_id
  ),
  pay_lag as (
    select
      date_trunc('month', pe.paid_at at time zone v_tz)::date as m_start,
      round(avg(extract(epoch from (pe.paid_at - fs.sent_at)) / 86400.0)::numeric, 1) as avg_days
    from paid_events pe
    join first_sent fs on fs.invoice_id = pe.invoice_id
    where pe.paid_at >= fs.sent_at
    group by 1
  ),
  sent_in_window as (
    select
      fs.invoice_id,
      fs.sent_at
    from first_sent fs
    where fs.sent_at >= v_from
      and fs.sent_at < v_to
  ),
  done_per_job as (
    select
      cju.cleaning_job_id,
      min(cju.created_at) as done_at
    from public.cleaning_job_updates cju
    where cju.new_status_id = v_done_id
      and cju.cleaning_job_id in (
        select icj.cleaning_job_id
        from public.invoice_cleaning_jobs icj
        where icj.invoice_id in (select siw.invoice_id from sent_in_window siw)
      )
    group by cju.cleaning_job_id
  ),
  invoice_done as (
    select
      icj.invoice_id,
      max(dj.done_at) as done_at
    from public.invoice_cleaning_jobs icj
    join done_per_job dj on dj.cleaning_job_id = icj.cleaning_job_id
    where icj.invoice_id in (select siw.invoice_id from sent_in_window siw)
    group by icj.invoice_id
  ),
  invoice_lag as (
    select
      date_trunc('month', siw.sent_at at time zone v_tz)::date as m_start,
      round(avg(extract(epoch from (siw.sent_at - idn.done_at)) / 86400.0)::numeric, 1) as avg_days
    from sent_in_window siw
    join invoice_done idn on idn.invoice_id = siw.invoice_id
    where siw.sent_at >= idn.done_at
    group by 1
  )
  select
    m.m_start,
    pl.avg_days,
    il.avg_days
  from months m
  left join pay_lag pl on pl.m_start = m.m_start
  left join invoice_lag il on il.m_start = m.m_start
  order by m.m_start asc;
end;
$$;

-- ============================================================================
-- 3. Avoid per-row string_agg in get_clients search
-- ============================================================================

create or replace function public.get_clients(
  p_search      text    default null,
  p_sort_by     text    default 'name',
  p_sort_dir    text    default 'asc',
  p_page        integer default 1,
  p_page_size   integer default 10,
  p_company_ids uuid[]  default null
)
returns table (
  id                 uuid,
  name               text,
  company_id         uuid,
  company_name       text,
  company_color      text,
  preferred_cleaners jsonb,
  contacts           jsonb,
  created_at         timestamptz,
  total_count        bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  v_size   integer := least(greatest(coalesce(p_page_size, 10), 1), 100);
  v_offset integer := (greatest(coalesce(p_page, 1), 1) - 1) * v_size;
  v_words  text[] := array(
    select lower(w) from regexp_split_to_table(trim(coalesce(p_search, '')), '\s+') as w where w <> ''
  );
begin
  if p_sort_by is null or p_sort_by not in ('name', 'company', 'created_at') then
    raise exception 'invalid sort column: %', p_sort_by using errcode = '22023';
  end if;
  if p_sort_dir is null or p_sort_dir not in ('asc', 'desc') then
    raise exception 'invalid sort direction: %', p_sort_dir using errcode = '22023';
  end if;

  return query
  with filtered as (
    select c.id, c.name, c.company_id, c.created_at, co.name as company_name, co.color_motif as company_color
    from public.clients c
    join public.companies co on co.id = c.company_id
    where (p_company_ids is null or c.company_id = any(p_company_ids))
    and not exists (
      select 1
      from unnest(v_words) as w
      where strpos(lower(c.name), w) = 0
        and not exists (
          select 1
          from public.contacts ct
          where ct.client_id = c.id
            and strpos(lower(concat_ws(' ', ct.first_name, ct.last_name, ct.contact_no)), w) > 0
        )
    )
  ),
  ranked as (
    select
      f.id,
      count(*) over () as total_count,
      row_number() over (
        order by
          case when p_sort_by = 'name'       and p_sort_dir = 'asc'  then lower(f.name) end asc  nulls last,
          case when p_sort_by = 'name'       and p_sort_dir = 'desc' then lower(f.name) end desc nulls last,
          case when p_sort_by = 'company'    and p_sort_dir = 'asc'  then lower(f.company_name) end asc  nulls last,
          case when p_sort_by = 'company'    and p_sort_dir = 'desc' then lower(f.company_name) end desc nulls last,
          case when p_sort_by = 'created_at' and p_sort_dir = 'asc'  then f.created_at end asc  nulls last,
          case when p_sort_by = 'created_at' and p_sort_dir = 'desc' then f.created_at end desc nulls last,
          f.id
      ) as pos
    from filtered f
  )
  select
    f.id,
    f.name,
    f.company_id,
    f.company_name,
    f.company_color,
    (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'cleaner_id', pc.cleaner_id,
          'cleaners', jsonb_build_object(
            'id', cl.id,
            'first_name', cl.first_name,
            'middle_name', cl.middle_name,
            'last_name', cl.last_name
          )
        )
        order by cl.first_name, cl.last_name, cl.id
      ), '[]'::jsonb)
      from public.preferred_cleaners pc
      join public.cleaners cl on cl.id = pc.cleaner_id
      where pc.client_id = f.id
    ),
    (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', k.id,
          'first_name', k.first_name,
          'last_name', k.last_name,
          'contact_no', k.contact_no,
          'messenger_link', k.messenger_link,
          'whatsapp', k.whatsapp
        )
        order by k.last_name, k.first_name, k.id
      ), '[]'::jsonb)
      from public.contacts k
      where k.client_id = f.id
    ),
    f.created_at,
    r.total_count
  from ranked r
  join filtered f on f.id = r.id
  where r.pos > v_offset and r.pos <= v_offset + v_size
  order by r.pos;
end;
$$;
```

#### Step 12: Reset DB, verify types & pgTAP tests

**Gate (Step 12):**

```bash
pnpm db:reset && git diff --exit-code -- src/types/database.types.ts && pnpm test:db
```

**Expect:**

- `pnpm db:reset` completes cleanly with migration `0112` applied.
- `git diff --exit-code -- src/types/database.types.ts` prints nothing (exit `0`, no drift).
- `pnpm test:db` passes all pgTAP test files (`dashboard_rpcs.test.sql`, `get_clients.test.sql`, `rbac.test.sql`, etc.).

#### Step 13: Update ADR `0009` note and run full verification gate

Edit `docs/architecture/0009-Remove-Todos.md`:

Find (lines 27-28):
```markdown
- No table is in the `supabase_realtime` publication now. The live provider and `liveMode: 'auto'`
  stay in the app and are unused until a table is added to the publication.
```

Replace with:
```markdown
- No table is in the `supabase_realtime` publication now. `liveProvider` stays wired in the app,
  and `<Refine>` defaults to `liveMode: 'off'` (`T3C-P144`) until a table is added to the
  publication and opts in per hook.
```

**Gate (Final):**

```bash
pnpm format:check && pnpm test:all
```

(If Prettier flags any touched file, run `pnpm exec prettier --write` only on files touched by this plan, never untouched files.)

**Expect:**

- `pnpm format:check` exits `0`.
- `pnpm test:all` (lint, typecheck, vitest, pgTAP, Deno fn tests, Playwright e2e) passes completely.

## Rollback

- Drop `supabase/migrations/0112_performance_indexes_and_rpc_optimizations.sql` locally and run `pnpm db:reset` (or restore `/tmp/dispatch_tracker_pre_opt.sql`; on a hosted DB, write a forward migration dropping the added indexes and restoring the `0104` / `0103` function definitions).
- Revert the commits on `perf/T3C-P144-repo-wide-optimization`.

## Conventional commits

Branch: `perf/T3C-P144-repo-wide-optimization`
PR title: `perf(web,db,functions): optimize bundles, queries, and indexes`

1. `perf(web): split vendor chunks and lazy-load breakdown charts`
   - `vite.config.ts`
   - `src/features/dashboard/pages/DashboardPage.tsx`
   - `src/features/dashboard/pages/DashboardPage.test.tsx`
   - Footer: `Refs: T3C-P144` / `Co-Authored-By: <model name> <vendor noreply address>`
2. `perf(web): fold preferences into identity and disable unused liveMode`
   - `src/app/App.tsx`
   - `src/app/providers/authProvider.ts`
   - `src/shared/auth/identityCache.ts`
   - `src/shared/auth/useUserCompany.ts`
   - `src/shared/time-zone/usePreferredTimeZone.ts`
   - `src/shared/theme/usePreferredTheme.ts`
   - `src/app/providers/authProvider.test.ts`
   - `src/shared/auth/identityCache.test.ts`
   - `src/shared/auth/permissionsCache.test.ts`
   - `src/shared/auth/useUserCompany.test.tsx`
   - `src/shared/time-zone/usePreferredTimeZone.test.tsx`
   - `src/shared/theme/usePreferredTheme.test.tsx`
   - Footer: `Refs: T3C-P144` / `Co-Authored-By: <model name> <vendor noreply address>`
3. `perf(web): paginate client filters and remove redundant list queries`
   - `src/shared/client-select/useClientFilterSelect.ts`
   - `src/shared/client-select/useClientFilterSelect.test.tsx`
   - `src/features/cleaning-jobs/pages/CleaningJobList.tsx`
   - `src/features/cleaning-jobs/pages/CleaningJobShow.tsx`
   - `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx`
   - `src/features/cleaning-jobs/components/CleaningJobFilterBar.test.tsx`
   - `src/features/invoices/pages/InvoiceList.tsx`
   - `src/features/invoices/pages/InvoiceList.test.tsx`
   - `src/features/clients/pages/ClientList.tsx`
   - `src/features/cleaners/pages/CleanerList.tsx`
   - `src/features/dashboard/utils/dashboardFormat.ts`
   - `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`
   - Footer: `Refs: T3C-P144` / `Co-Authored-By: <model name> <vendor noreply address>`
4. `perf(functions): parallelize independent reads in render-invoice`
   - `supabase/functions/render-invoice/index.ts`
   - Footer: `Refs: T3C-P144` / `Co-Authored-By: <model name> <vendor noreply address>`
5. `perf(db): add trigram/range indexes and optimize dashboard/client RPCs`
   - `supabase/migrations/0112_performance_indexes_and_rpc_optimizations.sql`
   - `docs/architecture/0009-Remove-Todos.md`
   - Footer: `Refs: T3C-P144` / `Co-Authored-By: <model name> <vendor noreply address>`
