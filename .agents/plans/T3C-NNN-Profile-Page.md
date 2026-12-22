# T3C-NNN Profile page (time zone display preference moves here)

> **Implementer**: Follow the steps in order. Run every gate and compare with "Expect". Stop and report on any mismatch with the Facts or a gate's Expect; do not fix it yourself. Do not `git add -A`, commit or push unless asked.

## Why

This is a **move**, not a copy: the picker is removed from the Cleaning Jobs list in the same commit that adds the Profile page, so the setting lives in one place.

The signed-in user's name at the top right of the layout is plain text. Clicking it should open a **Profile** page. Today the only setting on that page is the time zone dates are shown in (`profiles.preferred_time_zone`, see [0005](../../docs/architecture/0005-Preferred-Time-Zone.md)). That setting is currently reachable only from the Cleaning Jobs list, and moves to the Profile page. More settings will come later, so the page is a small feature of its own.

No database change: the column, its check constraint and the `profiles_update_own` policy already exist (`supabase/migrations/0027_profiles_preferred_time_zone.sql`).

## Facts (verified 2026-12-01)

1. `src/app/App.tsx` renders `<ThemedLayout Title={BrandTitle}>` with no `Header` prop, so Refine's default `ThemedHeader` shows the user's name as plain `Typography.Text` (no link). `ThemedLayout` accepts `Header?: React.FC<RefineThemedLayoutHeaderProps>`; it renders `<HeaderToRender />` with no props. The default header is 64px high, `colorBgElevated`, content right-aligned, and renders nothing when the identity has no `name`.
2. `authProvider.getIdentity` (`src/app/providers/authProvider.ts`) returns `{ id, email, name, role, roleId }`; `name` is the display name, or the email when the display name is blank.
3. `src/features/cleaning-jobs/usePreferredTimeZone.ts` exports `usePreferredTimeZone()` returning `{ isLoaded, timeZone, isSaving, save }`. Line 2: `import { DEFAULT_TIME_ZONE } from '@/features/cleaning-jobs/timeZone'`.
4. `src/features/cleaning-jobs/timeZone.ts` exports `DEFAULT_TIME_ZONE`, `deviceTimeZone`, `listTimeZones`, `formatSchedule`. Its test is `timeZone.test.ts` (imports from `'@/features/cleaning-jobs/timeZone'`).
5. `src/features/cleaning-jobs/components/TimeZonePicker.tsx` exports `TimeZonePicker({ value, saving, onChange })`: a "Show times in" label, a searchable `Select` (`data-testid="time-zone-select"`) and a "Use my device time zone (...)" button. Line 3: `import { deviceTimeZone, listTimeZones } from '@/features/cleaning-jobs/timeZone'`. Its test is `TimeZonePicker.test.tsx` (lines 4 and 5 import from `@/features/cleaning-jobs/components/TimeZonePicker` and `@/features/cleaning-jobs/timeZone`).
5a. `src/features/cleaning-jobs/pages/CleaningJobList.tsx`: line 49 `const { timeZone, isLoaded, save, isSaving } = usePreferredTimeZone()`; line 113 `<TimeZonePicker value={timeZone} saving={isSaving} onChange={save} />` (first child of `<List>`); `TimeZonePicker` is imported at line 30. `save` and `isSaving` are used nowhere else in the file.
5b. `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`: line 10 `const save = vi.fn()`; lines 27-31 a `vi.mock` of the time zone module that only pins `deviceTimeZone` for the picker button; line 33 mocks `usePreferredTimeZone` returning `{ timeZone: 'UTC', isLoaded: true, save, isSaving: false }`; lines 316-321 the test `saves a new time zone from the picker`. No e2e spec or other file uses `time-zone-select` or the picker.
6. These files import the three modules above through the `@/features/cleaning-jobs/...` paths:
   - `src/features/cleaning-jobs/components/FeedbackModal.tsx:3` (`timeZone`)
   - `src/features/cleaning-jobs/pages/CleaningJobList.tsx:25` (`timeZone`), `:26` (`usePreferredTimeZone`), `:30` (`TimeZonePicker`)
   - `src/features/cleaning-jobs/pages/CleaningJobCreate.tsx:27` (`usePreferredTimeZone`)
   - `vi.mock` paths in `CleaningJobCreate.cleaners.test.tsx:45`, `CleaningJobCreate.test.tsx:28`, `CleaningJobCreate.newClient.test.tsx:27`, `CleaningJobCreate.save.test.tsx:108` (all `usePreferredTimeZone`), and `CleaningJobList.test.tsx:28-29` (`timeZone`, the second one inside `importOriginal<typeof import(...)>`) and `:32` (`usePreferredTimeZone`).
7. ESLint forbids a feature importing another feature, and `src/shared/` importing a feature (`eslint.config.js`). A new `profile` feature and `cleaning-jobs` both need the time zone code, so it must move to `src/shared/` (AGENTS.md, "when two features need the same code, move it to `src/shared/`").
8. `src/app/providers/accessControlProvider.ts`: a resource name in neither `SUPER_ADMIN_ONLY` nor `ADMIN_WRITE_ONLY` returns `{ can: true }`. A resource named `profile` therefore needs no change there (note `profiles`, plural, is Super Admin only and is the Users feature; do not reuse it).
9. `src/features/users/routes.tsx` and `src/features/dashboard/routes.tsx` show the `FeatureModule` shape: `{ resource: { name, list, meta: { label, icon } }, routes: <Route ... /> }`. Refine hides a resource from the sidebar with `meta: { hide: true }`.
10. `src/shared/ui/Card.tsx` exports an antd `Card` re-typed as `FC<CardProps>` (needed for the React 19 JSX typing). Use it instead of antd's `Card`.
11. `src/app/features.ts` lists the features; its order is the sidebar order. `README.md` "Layout" section lists the feature folders (the line starting `items, users. Never imports another feature.`) and the `src/shared/` folders (the `search/` line is the last one).
12. Branch is `main`. Create the branch in step 0.

## Decisions already made (do not reopen)

- New feature folder `src/features/profile/`. Route `/profile`. Resource name `profile` (singular), `meta: { hide: true, label: 'Profile' }`, so it is not in the sidebar.
- Every signed-in user may open it (no `CanAccess`). It edits only the caller's own row; the database already enforces that.
- The header link is a custom `Header` for `ThemedLayout`, written once in `src/shared/ui/AppHeader.tsx` (generic layout chrome, no feature import) and passed from `src/app/App.tsx`. It looks like the default header; the only change is that the name is a `Link` to `/profile`.
- The time zone code moves to `src/shared/time-zone/` with `git mv` (history kept): `timeZone.ts`, `timeZone.test.ts`, `usePreferredTimeZone.ts`, `usePreferredTimeZone.test.tsx`, `TimeZonePicker.tsx`, `TimeZonePicker.test.tsx`. File contents do not change except import paths.
- The Profile page reuses `TimeZonePicker` and `usePreferredTimeZone` as they are. The picker is **removed** from the Cleaning Jobs list (step 11b). The list keeps calling `usePreferredTimeZone()` to read the zone it formats dates in; only the picker and its `save` / `isSaving` use go.
- Page layout: `Typography.Title` "Profile", then one `Card` titled "Display preferences" holding the picker. A short loading state until `isLoaded`.
- Tests are vitest only. No new e2e test (the lean suite stays small, AGENTS.md).
- Commits: two, in this order: refactor (move files), feat (page, header, picker removed from the list). Tests go in the commit of the code they test (small pairs).

- Once the picker is gone, the list shows a caption `Times in <zone>` (for example `Times in Australia/Sydney`) at the bottom left of the table, on the same row as the pagination. It uses antd's `pagination.showTotal`, which renders as `li.ant-pagination-total-text`, plus a small CSS rule (`margin-right: auto`) that pushes it to the far left of the right-aligned pagination row. It replaces the (currently unused) total count text.

## Out of scope

- Any other profile setting (display name, password, avatar, role).
- Making the caption a link to `/profile`.
- Database, RLS or `app_permissions` changes.
- A new e2e test.
- Changing how dates are formatted.

## Steps

### 0. Branch

```bash
git checkout -b feat/T3C-NNN-Profile-Page
```

**Gate**: `git branch --show-current`
**Expect**: `feat/T3C-NNN-Profile-Page`

(Replace `NNN` with the ticket number when one exists.)

### Phase 1: move the time zone code to `src/shared/time-zone/`

### 1. Move the files

```bash
mkdir -p src/shared/time-zone
git mv src/features/cleaning-jobs/timeZone.ts src/shared/time-zone/timeZone.ts
git mv src/features/cleaning-jobs/timeZone.test.ts src/shared/time-zone/timeZone.test.ts
git mv src/features/cleaning-jobs/usePreferredTimeZone.ts src/shared/time-zone/usePreferredTimeZone.ts
git mv src/features/cleaning-jobs/usePreferredTimeZone.test.tsx src/shared/time-zone/usePreferredTimeZone.test.tsx
git mv src/features/cleaning-jobs/components/TimeZonePicker.tsx src/shared/time-zone/TimeZonePicker.tsx
git mv src/features/cleaning-jobs/components/TimeZonePicker.test.tsx src/shared/time-zone/TimeZonePicker.test.tsx
```

**Gate**: `git status --short | grep -c '^R'`
**Expect**: `6`

### 2. Rewrite the import paths

The old paths are exact strings, so a literal replace is safe. Run all of these from the repo root (macOS `sed -i ''`):

```bash
grep -rlE "@/features/cleaning-jobs/(timeZone|usePreferredTimeZone|components/TimeZonePicker)'" src \
  | xargs sed -i '' \
      -e "s#@/features/cleaning-jobs/timeZone'#@/shared/time-zone/timeZone'#g" \
      -e "s#@/features/cleaning-jobs/usePreferredTimeZone'#@/shared/time-zone/usePreferredTimeZone'#g" \
      -e "s#@/features/cleaning-jobs/components/TimeZonePicker'#@/shared/time-zone/TimeZonePicker'#g"
```

This touches exactly the 14 files in Fact 3 to 6 (the 6 moved files that import them, `FeedbackModal.tsx`, `CleaningJobList.tsx`, `CleaningJobCreate.tsx`, the four `CleaningJobCreate*.test.tsx` files and `CleaningJobList.test.tsx`; fewer if a moved file imports none).

**Gate**: `grep -rnE "cleaning-jobs/(timeZone|usePreferredTimeZone|components/TimeZonePicker)" src; echo "exit=$?"`
**Expect**: no matches, then `exit=1`

### 3. Check Phase 1 is green

**Gate**: `pnpm lint && pnpm typecheck && pnpm test`
**Expect**: all pass, same test count as before the move.

**Gate**: `pnpm format:check`
**Expect**: pass. If it names a file you touched, run `pnpm exec prettier --write <that file>` and re-run. Do not format untouched files.

**Commit 1** (stage explicit paths):

```bash
git add src/shared/time-zone src/features/cleaning-jobs
git commit -m "refactor(web): move time zone code to shared" -m "The profile page needs it too, and a feature may not import another feature." -m "Refs: T3C-NNN" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

### Phase 2: the header link and the Profile page

### 4. Create `src/shared/ui/AppHeader.tsx` (new file, in full)

```tsx
import { useGetIdentity } from '@refinedev/core'
import { Layout, Typography, theme } from 'antd'
import { Link } from 'react-router'

interface Identity {
  name?: string
}

// The top bar of the signed-in layout. Same look as Refine's default header, but the user's name
// links to their profile page.
export function AppHeader() {
  const { token } = theme.useToken()
  const { data: identity } = useGetIdentity<Identity>()

  if (!identity?.name) return null

  return (
    <Layout.Header
      style={{
        backgroundColor: token.colorBgElevated,
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        padding: '0 24px',
        height: 64,
      }}
    >
      <Link to="/profile">
        <Typography.Text strong>{identity.name}</Typography.Text>
      </Link>
    </Layout.Header>
  )
}
```

### 5. Create `src/shared/ui/AppHeader.test.tsx` (new file, in full)

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppHeader } from '@/shared/ui/AppHeader'

const useGetIdentity = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
}))

function renderHeader() {
  return render(
    <MemoryRouter>
      <AppHeader />
    </MemoryRouter>,
  )
}

describe('AppHeader', () => {
  beforeEach(() => {
    useGetIdentity.mockReset()
  })

  it('shows the user name as a link to the profile page', () => {
    useGetIdentity.mockReturnValue({ data: { name: 'Jane Cleaner' } })
    renderHeader()
    expect(screen.getByRole('link', { name: 'Jane Cleaner' })).toHaveAttribute('href', '/profile')
  })

  it('renders nothing until the identity has a name', () => {
    useGetIdentity.mockReturnValue({ data: undefined })
    const { container } = renderHeader()
    expect(container).toBeEmptyDOMElement()
  })
})
```

### 6. Create `src/features/profile/pages/ProfileShow.tsx` (new file, in full)

```tsx
import { Skeleton, Typography } from 'antd'
import { Card } from '@/shared/ui/Card'
import { TimeZonePicker } from '@/shared/time-zone/TimeZonePicker'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

export function ProfileShow() {
  const { timeZone, isLoaded, save, isSaving } = usePreferredTimeZone()

  return (
    <>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Profile
      </Typography.Title>
      <Card title="Display preferences">
        {isLoaded ? (
          <TimeZonePicker value={timeZone} saving={isSaving} onChange={save} />
        ) : (
          <Skeleton.Input active style={{ width: 280 }} data-testid="profile-loading" />
        )}
      </Card>
    </>
  )
}
```

### 7. Create `src/features/profile/pages/ProfileShow.test.tsx` (new file, in full)

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProfileShow } from '@/features/profile/pages/ProfileShow'

const save = vi.fn()
const state = vi.hoisted(() => ({ isLoaded: true, timeZone: 'UTC', isSaving: false }))

vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ ...state, save }),
}))
// CI runs in UTC; pin the device zone so the "use my device time zone" button is enabled there too.
vi.mock('@/shared/time-zone/timeZone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/time-zone/timeZone')>()),
  deviceTimeZone: () => 'Australia/Sydney',
}))

describe('ProfileShow', () => {
  beforeEach(() => {
    save.mockReset()
    state.isLoaded = true
    state.timeZone = 'UTC'
    state.isSaving = false
  })

  it('shows the heading and the saved time zone', () => {
    render(<ProfileShow />)
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByText('Display preferences')).toBeInTheDocument()
    expect(screen.getByText('UTC')).toBeInTheDocument()
  })

  it('saves the device time zone when the button is pressed', async () => {
    render(<ProfileShow />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Use my device time zone (Australia/Sydney)' }),
    )
    expect(save).toHaveBeenCalledWith('Australia/Sydney')
  })

  it('shows a loading placeholder instead of the picker until the zone has loaded', () => {
    state.isLoaded = false
    render(<ProfileShow />)
    expect(screen.getByTestId('profile-loading')).toBeInTheDocument()
    expect(screen.queryByTestId('time-zone-select')).not.toBeInTheDocument()
  })
})
```

### 8. Create `src/features/profile/routes.tsx` (new file, in full)

```tsx
import { UserOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { ProfileShow } from '@/features/profile/pages/ProfileShow'

// The signed-in user's own settings. Opened from the name in the top bar, so it is hidden from the sidebar.
export const profileFeature: FeatureModule = {
  resource: {
    name: 'profile',
    list: '/profile',
    meta: { label: 'Profile', icon: <UserOutlined />, hide: true },
  },
  routes: <Route path="/profile" element={<ProfileShow />} />,
}
```

### 9. Create `src/features/profile/routes.test.tsx` (new file, in full)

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

  it('is hidden from the sidebar', () => {
    expect(profileFeature.resource.meta?.hide).toBe(true)
  })
})
```

### 10. Edit `src/app/features.ts`

Find (import block, keep alphabetical, after `itemsFeature`):

```ts
import { itemsFeature } from '@/features/items/routes'
```

Replace with:

```ts
import { itemsFeature } from '@/features/items/routes'
import { profileFeature } from '@/features/profile/routes'
```

Find:

```ts
  cleaningJobsFeature,
]
```

Replace with:

```ts
  cleaningJobsFeature,
  profileFeature,
]
```

### 11. Edit `src/app/App.tsx`

Find:

```tsx
import { BrandTitle } from '@/shared/brand/BrandTitle'
import { brandTheme } from '@/shared/brand/theme'
```

Replace with:

```tsx
import { BrandTitle } from '@/shared/brand/BrandTitle'
import { brandTheme } from '@/shared/brand/theme'
import { AppHeader } from '@/shared/ui/AppHeader'
```

Find:

```tsx
                  <ThemedLayout Title={BrandTitle}>
```

Replace with:

```tsx
                  <ThemedLayout Title={BrandTitle} Header={AppHeader}>
```

### 11b. Remove the picker from the Cleaning Jobs list and add the zone caption

Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx` (paths are the new ones after step 2):

Find and delete the whole line:

```tsx
import { TimeZonePicker } from '@/shared/time-zone/TimeZonePicker'
```

Find:

```tsx
  const { timeZone, isLoaded, save, isSaving } = usePreferredTimeZone()
```

Replace with:

```tsx
  const { timeZone, isLoaded } = usePreferredTimeZone()
```

Find and delete the whole line:

```tsx
      <TimeZonePicker value={timeZone} saving={isSaving} onChange={save} />
```

Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`:

- Delete the line `const save = vi.fn()`.
- Delete the comment line starting `// CI runs in UTC; pin the device zone` and the `vi.mock('@/shared/time-zone/timeZone', ...)` block under it (5 lines in all, up to and including its closing `}))`).
- Find `usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true, save, isSaving: false }),` and replace with `usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),`.
- Delete the whole test `it('saves a new time zone from the picker', ...)` (the `it(` block, 5 lines). Add in its place:

```tsx
  it('has no time zone picker (it lives on the profile page)', () => {
    render(<CleaningJobList />)
    expect(screen.queryByTestId('time-zone-select')).not.toBeInTheDocument()
  })
```

Add the caption. Create `src/features/cleaning-jobs/pages/CleaningJobList.css` (new file, in full):

```css
/* Puts the "Times in <zone>" caption at the left end of the pagination row, which antd right-aligns. */
.cleaning-jobs-pagination .ant-pagination-total-text {
  margin-right: auto;
}
```

In `CleaningJobList.tsx`, find (the other imports stay):

```tsx
import { formatSchedule } from '@/shared/time-zone/timeZone'
```

Replace with:

```tsx
import { formatSchedule } from '@/shared/time-zone/timeZone'
import '@/features/cleaning-jobs/pages/CleaningJobList.css'
```

Find:

```tsx
          showSizeChanger: true,
          pageSizeOptions: [10, 25, 50],
        }}
```

Replace with:

```tsx
          showSizeChanger: true,
          pageSizeOptions: [10, 25, 50],
          className: 'cleaning-jobs-pagination',
          showTotal: () => `Times in ${timeZone}`,
        }}
```

In `CleaningJobList.test.tsx`, replace the `has no time zone picker` test added above with:

```tsx
  it('has no time zone picker, only a caption naming the zone', () => {
    render(<CleaningJobList />)
    expect(screen.queryByTestId('time-zone-select')).not.toBeInTheDocument()
    expect(screen.getByText('Times in UTC')).toBeInTheDocument()
  })
```

**Gate**: `grep -n "TimeZonePicker\|isSaving\|save" src/features/cleaning-jobs/pages/CleaningJobList.tsx; echo "exit=$?"`
**Expect**: no matches, then `exit=1`

### 12. Edit `README.md` "Layout"

Find:

```
                               items, users. Never imports another feature.
```

Replace with:

```
                               items, profile, users. Never imports another feature.
```

Find:

```
    search/                    the list search box and filter helper (SearchBar, searchFilters)
```

Replace with:

```
    search/                    the list search box and filter helper (SearchBar, searchFilters)
    time-zone/                 the preferred time zone: usePreferredTimeZone, TimeZonePicker, formatSchedule
```

Also in the same README "Layout" block, find `    ui/                        generic UI wrappers (Card)` and replace with `    ui/                        generic UI wrappers (Card) and AppHeader, the top bar with the profile link`.

### 13. Gates for Phase 2

**Gate**: `pnpm lint && pnpm typecheck && pnpm test`
**Expect**: all pass; 3 new test files (`AppHeader.test.tsx`, `ProfileShow.test.tsx`, `routes.test.tsx` under `profile`), 7 new tests.

**Gate**: `pnpm format:check`
**Expect**: pass (same rule as step 3).

**Gate (manual, needs `pnpm db:start` and `pnpm dev`)**: sign in with a seeded user, click the name at the top right.
**Expect**: URL is `/profile`, heading "Profile", a "Display preferences" card with the time zone picker showing the saved zone. Open Cleaning Jobs: no time zone picker there, `Times in <your zone>` sits at the bottom left, level with the pagination (check it with 1 page and with several), and dates are shown in the zone you saved. Back on Profile, pick another zone: a "Time zone set to ..." toast appears, and after a reload the new zone is still selected. "Profile" does not appear in the sidebar.

**Gate**: `pnpm test:all`
**Expect**: all pass (lint, typecheck, vitest, pgTAP, Deno, Playwright). The existing e2e specs do not depend on the header being plain text.

**Commit 2**:

```bash
git add src/shared/ui/AppHeader.tsx src/shared/ui/AppHeader.test.tsx src/features/profile src/app/features.ts src/app/App.tsx README.md src/features/cleaning-jobs/pages/CleaningJobList.tsx src/features/cleaning-jobs/pages/CleaningJobList.css src/features/cleaning-jobs/pages/CleaningJobList.test.tsx
git commit -m "feat(web): move time zone preference to a profile page" -m "The name in the top bar now links to /profile, which holds the time zone display preference. The picker is removed from the Cleaning Jobs list." -m "Refs: T3C-NNN" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

## Rollback

No data or schema changed. Revert the two commits (`git revert <commit 2> <commit 1>`), or delete the branch before merging.

## Conventional commits

Branch: `feat/T3C-NNN-Profile-Page`

1. `refactor(web): move time zone code to shared` — `src/shared/time-zone/`, the edited `src/features/cleaning-jobs/` files. Footer `Refs: T3C-NNN`.
2. `feat(web): move time zone preference to a profile page` — `src/shared/ui/AppHeader*.tsx`, `src/features/profile/`, `src/app/features.ts`, `src/app/App.tsx`, `README.md`, `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, `.css` and test. Footer `Refs: T3C-NNN`.
3. (when asked) `docs(plans): add the T3C-NNN profile page plan` — `.claude/plans/T3C-NNN-Profile-Page.md`.

Each commit ends with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

PR title: `feat(web): move time zone preference to a profile page`
