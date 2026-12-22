# T3C-F70 Dark mode with a saved theme preference (Auto, Light, Dark)

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.
>
> **Branch:** start from `main` as `feat/T3C-F70-Dark-Mode`.

## Why

- Users want the app to follow their device's light or dark setting and to override it. The choice must follow them across devices, so it is saved on their profile as `profiles.preferred_theme`, the same way `preferred_time_zone` is ([0005](../../docs/architecture/0005-Preferred-Time-Zone.md)).
- Dark colours are derived from the existing brand theme with Ant Design's `darkAlgorithm`. There is no custom dark palette.

## Facts (verified 2026-12-08)

1. `supabase/migrations/` ends at `0072_save_company.sql`. The next free number is `0073`. `supabase/migrations/0027_profiles_preferred_time_zone.sql` is the model: `alter table public.profiles add column ... check (...)`, then `grant update (preferred_time_zone) on public.profiles to authenticated;`. The existing `profiles_update_own` policy limits users to their own row; `role_id` is not writable by users.
2. `supabase/tests/database/preferred_time_zone.test.sql` is the pgTAP model. It inserts two `auth.users` (Alice `aaaaaaaa-0000-0000-0000-00000000000a`, Bob `bbbbbbbb-0000-0000-0000-00000000000b`), gives them the User role with `update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;`, then does `set local role authenticated;` plus two `set_config` calls for the JWT.
3. `src/types/database.types.ts` is generated (`pnpm db:reset`). It contains `preferred_time_zone` in the `profiles` Row, Insert and Update types. Never hand-edit it. `Profile` is `Tables<'profiles'>`, exported from `src/types/db.ts`.
4. `src/shared/time-zone/usePreferredTimeZone.ts` reads the signed-in user's profile with `useGetIdentity` + `useOne({ resource: 'profiles', id })` and saves with `useUpdate`. Its test is `usePreferredTimeZone.test.tsx` (mocks `@refinedev/core`). `TimeZonePicker.tsx` is the model for the picker.
5. `src/shared/brand/theme.ts` exports `brandTheme: ThemeConfig` (light). It sets `colorText: '#3e2318'`, `colorTextSecondary: '#6b402f'`, `colorBgLayout: '#f7f7f7'` and `colorPrimaryHover`/`colorPrimaryActive: '#79112d'`. Those fixed values would be unreadable in dark mode, so the dark theme leaves them out. `src/shared/brand/theme.test.ts` tests the light theme. `brandTheme` is imported by `src/app/App.tsx` (line 17) and `theme.test.ts`.
6. `src/app/App.tsx` has `<ConfigProvider theme={brandTheme}>` wrapping `<AntApp>` wrapping `<Refine ...>`. `Refine` is inside `AntApp` on purpose (`notificationProvider={useNotificationProvider}` needs it). So the theme mode **cannot** be read with Refine hooks in `App`; it comes from a small store (`themeStore`). A component inside `Refine` (`ThemeSync`) copies the saved profile value into the store. The last line inside `<Refine>` is `<DocumentTitleHandler />`.
7. `src/shared/brand/brand.css` `:root` defines `--berry-600`, `--cocoa-700`, `--cocoa-500`, `--page-ground`. `.brand-title` uses `--cocoa-700`; `.brand-title .tt-sparkle` uses `--berry-600`. `src/index.css` has `:root { color-scheme: light; ... }` and `body { background: var(--page-ground); }`. `index.html` has no inline script.
8. `src/features/profile/pages/ProfileShow.tsx` renders a `Card title="Display preferences"` with `TimeZonePicker`, or a `Skeleton.Input` inside `data-testid="profile-loading"` while loading. `ProfileShow.test.tsx` mocks `@/shared/time-zone/usePreferredTimeZone` and `@/shared/time-zone/timeZone`.
9. `src/test/setup.ts` defines a `window.matchMedia` stub that always has `matches: false`, with no-op `addEventListener`. jsdom provides `localStorage`.
10. Two colours stay hard-coded and are fine in dark mode: `#1677ff` in `src/features/cleaning-jobs/components/PreferredMark.tsx` (contrast about 4.9 on `#141414`) and `#d9d9d9` in `CleaningJobStatusSelect.tsx` (a light outline marking the selected status). The pill colours are Ant Design preset tag colours, which adapt to the dark algorithm by themselves ([0007](../../docs/architecture/0007-Color-Motifs.md)).
11. Measured 2026-12-08 with `theme.getDesignToken` and `darkAlgorithm` on the current seeds: derived link, success, warning and error colours have contrast of only 2.1 to 2.7 against the dark surfaces (`#141414`, `#1f1f1f`), below WCAG AA (4.5). With the lighter seeds in Step 6, the derived values measure: link `#d3788e` 6.01, success `#399fae` 5.92, warning `#c18e34` 6.30, error `#dc6b51` 5.50 on `#141414` (all at least 4.5 on `#1f1f1f` too). Step 6 adds a test that fails if this regresses.

## Decisions already made (do not reopen)

- **Storage:** `profiles.preferred_theme text not null default 'auto'`, check `in ('auto','light','dark')`. Users update only their own value.
- **Dark colours:** `darkAlgorithm` on the existing brand theme. The brand `colorPrimary` seed (`#b61f47`) is unchanged, so primary buttons keep white text at about 7.8:1. Only the link and status seeds are lightened, because text in those colours must be readable on dark surfaces (Fact 11). Fixed text and layout-background tokens are dropped from the dark theme so the algorithm supplies them.
- **Known trade-off:** filled danger and warning buttons use a light seed with white text, which is below AA for button labels (antd's own dark default has the same limit). Accepted.
- **Mode source:** a module-level store (`themeStore`) holds the preference, cached in `localStorage` under the key `preferred_theme`. An inline script in `index.html` sets `<html data-theme>` before first paint from the same key and the OS setting. The database value is the source of truth: `ThemeSync` copies it into the store when the profile loads.
- **Saving:** `useUpdate` with `mutationMode: 'optimistic'`, so the theme changes the moment the user picks it, and Refine rolls the cache back if the save fails.
- **Profile control:** an antd `Radio.Group` (button style) with Auto, Light, Dark, in the existing "Display preferences" card, under the time zone picker.
- **Signed-out screens** (login, register, forgot and update password) use the cached `localStorage` value, or the OS setting when nothing is cached.
- **No architecture decision file.** This is not a major architectural change. The `AGENTS.md` layout lines are updated instead (Step 10).

### Open question (does not block)

1. On a shared device, a second user who signs in sees the first user's cached theme until their own profile loads, then it switches. Accepted.

## Out of scope

- Per-page themes, time-of-day scheduling, a custom dark palette, email templates.
- An e2e test (the suite stays at its size target; the logic is unit-tested).
- Changing the two hard-coded colours in Fact 10.
- Syncing the theme between open browser tabs.

## Steps

### Step 0: baseline

```bash
git switch main && git switch -c feat/T3C-F70-Dark-Mode
pnpm db:start
ls supabase/migrations | tail -1
grep -rn "brandTheme" src --include="*.ts" --include="*.tsx" -l
```

**Expect:** the branch exists; the last migration is `0072_save_company.sql`; the grep lists exactly `src/app/App.tsx`, `src/shared/brand/theme.ts` and `src/shared/brand/theme.test.ts`. If the last migration number differs, use the next free number everywhere `0073` appears below and tell the user.

---

## Phase 1: database

### Step 1: migration

Create `supabase/migrations/0073_profiles_preferred_theme.sql` with exactly:

```sql
-- 0073_profiles_preferred_theme: the colour theme each user sees the app in.
-- 'auto' follows the device (light or dark); 'light' and 'dark' override it.

alter table public.profiles
  add column preferred_theme text not null default 'auto'
    constraint profiles_preferred_theme_valid
    check (preferred_theme in ('auto', 'light', 'dark'));

-- Users may change their own value (the existing profiles_update_own policy limits them to their
-- own row). They still cannot write role_id.
grant update (preferred_theme) on public.profiles to authenticated;
```

### Step 2: apply and regenerate types

```bash
pnpm db:reset
git diff --stat src/types/database.types.ts
grep -c "preferred_theme" src/types/database.types.ts
```

**Expect:** `db:reset` succeeds; `database.types.ts` changed; the count is `3` (Row, Insert, Update).

### Step 3: pgTAP test

Create `supabase/tests/database/preferred_theme.test.sql` with exactly:

```sql
-- pgTAP: profiles.preferred_theme. Default, validation, who can change it.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Fixed test identities. The whole file runs in one transaction and rolls back.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('bbbbbbbb-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'bob@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

-- A sign-up has no role (0040). These tests were written for a User, so give the test users that role.
update public.profiles set role_id = '30000000-0000-0000-0000-000000000002' where role_id is null;

select is(
  (select preferred_theme from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'auto',
  'a new profile defaults to auto'
);

-- Alice changes her own value.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

select lives_ok(
  $$update public.profiles set preferred_theme = 'dark' where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  'a user can change their own preferred_theme'
);

select is(
  (select preferred_theme from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'dark',
  'the change is saved'
);

select throws_ok(
  $$update public.profiles set preferred_theme = 'sepia' where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'an unknown theme is rejected'
);

-- A silent no-op: RLS hides Bob's row from Alice.
select lives_ok(
  $$update public.profiles set preferred_theme = 'light' where id = 'bbbbbbbb-0000-0000-0000-00000000000b'$$,
  'a user update of another profile is silently filtered by RLS'
);
reset role;

select is(
  (select preferred_theme from public.profiles where id = 'bbbbbbbb-0000-0000-0000-00000000000b'),
  'auto',
  'the other user keeps their value'
);

select * from finish();
rollback;
```

**Gate:** `pnpm test:db`
**Expect:** every file passes, including `preferred_theme.test.sql` (6 tests) and the existing `preferred_time_zone.test.sql` and `rbac.test.sql`.

**Commits for this phase:** see the commit list (1 and 2).

---

## Phase 2: theme logic (all new files, nothing wired in yet)

### Step 4: pure helpers and the store

Create `src/shared/theme/themeMode.ts` with exactly:

```ts
// The theme a user can choose. 'auto' follows the device; 'light' and 'dark' override it.
// The database has the same list in the check constraint profiles_preferred_theme_valid
// (supabase/migrations/0073_profiles_preferred_theme.sql).
export const THEME_PREFERENCES = ['auto', 'light', 'dark'] as const

export type ThemePreference = (typeof THEME_PREFERENCES)[number]

/** What is actually shown: 'auto' is resolved to one of these. */
export type ThemeMode = 'light' | 'dark'

export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'auto'

export const THEME_LABELS: Record<ThemePreference, string> = {
  auto: 'Auto',
  light: 'Light',
  dark: 'Dark',
}

/** The localStorage key. index.html reads the same key before first paint. */
export const THEME_STORAGE_KEY = 'preferred_theme'

export function isThemePreference(value: unknown): value is ThemePreference {
  return THEME_PREFERENCES.some((preference) => preference === value)
}

// Anything unknown (null, an old or misspelt value) means Auto.
export function toThemePreference(value: unknown): ThemePreference {
  return isThemePreference(value) ? value : DEFAULT_THEME_PREFERENCE
}

export function resolveThemeMode(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ThemeMode {
  if (preference === 'auto') return systemPrefersDark ? 'dark' : 'light'
  return preference
}

// localStorage can throw (private mode, storage turned off); the theme then just is not cached.
export function readStoredThemePreference(
  storage: Pick<Storage, 'getItem'> = window.localStorage,
): ThemePreference {
  try {
    return toThemePreference(storage.getItem(THEME_STORAGE_KEY))
  } catch {
    return DEFAULT_THEME_PREFERENCE
  }
}

export function writeStoredThemePreference(
  preference: ThemePreference,
  storage: Pick<Storage, 'setItem'> = window.localStorage,
): void {
  try {
    storage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    /* not cached; the saved profile value still applies on the next load */
  }
}
```

Create `src/shared/theme/themeMode.test.ts` with exactly:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import {
  readStoredThemePreference,
  resolveThemeMode,
  THEME_STORAGE_KEY,
  toThemePreference,
  writeStoredThemePreference,
} from '@/shared/theme/themeMode'

describe('toThemePreference', () => {
  it('keeps a known value', () => {
    expect(toThemePreference('dark')).toBe('dark')
    expect(toThemePreference('light')).toBe('light')
    expect(toThemePreference('auto')).toBe('auto')
  })

  it('falls back to auto for anything else', () => {
    for (const value of ['sepia', 'Dark', '', null, undefined, 3]) {
      expect(toThemePreference(value)).toBe('auto')
    }
  })
})

describe('resolveThemeMode', () => {
  it('auto follows the device', () => {
    expect(resolveThemeMode('auto', true)).toBe('dark')
    expect(resolveThemeMode('auto', false)).toBe('light')
  })

  it('light and dark ignore the device', () => {
    expect(resolveThemeMode('light', true)).toBe('light')
    expect(resolveThemeMode('dark', false)).toBe('dark')
  })
})

describe('stored preference', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('is auto when nothing is stored', () => {
    expect(readStoredThemePreference()).toBe('auto')
  })

  it('reads back what was written', () => {
    writeStoredThemePreference('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(readStoredThemePreference()).toBe('dark')
  })

  it('treats an unknown stored value as auto', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'sepia')
    expect(readStoredThemePreference()).toBe('auto')
  })

  it('does not throw when storage is unavailable', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(readStoredThemePreference(broken)).toBe('auto')
    expect(() => {
      writeStoredThemePreference('dark', broken)
    }).not.toThrow()
  })
})
```

Create `src/shared/theme/themeStore.ts` with exactly:

```ts
import {
  readStoredThemePreference,
  writeStoredThemePreference,
  type ThemePreference,
} from '@/shared/theme/themeMode'

// The theme preference the app is showing right now. It lives outside React because the theme
// provider in App.tsx sits outside Refine, so it cannot read the profile with Refine hooks.
// It starts from the localStorage cache; ThemeSync replaces it with the saved profile value.
let current: ThemePreference = readStoredThemePreference()
const listeners = new Set<() => void>()

export function getThemePreference(): ThemePreference {
  return current
}

export function setThemePreference(preference: ThemePreference): void {
  if (preference === current) return
  current = preference
  writeStoredThemePreference(preference)
  listeners.forEach((listener) => {
    listener()
  })
}

/** For useSyncExternalStore. Returns the function that unsubscribes. */
export function subscribeThemePreference(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
```

Create `src/shared/theme/themeStore.test.ts` with exactly:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getThemePreference,
  setThemePreference,
  subscribeThemePreference,
} from '@/shared/theme/themeStore'
import { THEME_STORAGE_KEY } from '@/shared/theme/themeMode'

beforeEach(() => {
  localStorage.clear()
  setThemePreference('auto')
})

describe('themeStore', () => {
  it('starts from the cached preference', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    vi.resetModules()
    const fresh = await import('@/shared/theme/themeStore')
    expect(fresh.getThemePreference()).toBe('dark')
  })

  it('changes the value, caches it and tells subscribers', () => {
    const listener = vi.fn()
    subscribeThemePreference(listener)
    setThemePreference('light')
    expect(getThemePreference()).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('does nothing when the value is the same', () => {
    const listener = vi.fn()
    subscribeThemePreference(listener)
    setThemePreference('auto')
    expect(listener).not.toHaveBeenCalled()
  })

  it('stops telling a subscriber that unsubscribed', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeThemePreference(listener)
    unsubscribe()
    setThemePreference('dark')
    expect(listener).not.toHaveBeenCalled()
  })
})
```

**Gate:** `pnpm exec vitest run src/shared/theme`
**Expect:** 2 test files pass (`themeMode.test.ts`, `themeStore.test.ts`), 10 tests.

### Step 5: resolver hook, saved-preference hook, picker

Create `src/shared/theme/useResolvedTheme.ts` with exactly:

```ts
import { useEffect, useSyncExternalStore } from 'react'
import { resolveThemeMode, type ThemeMode } from '@/shared/theme/themeMode'
import { getThemePreference, subscribeThemePreference } from '@/shared/theme/themeStore'

const DARK_QUERY = '(prefers-color-scheme: dark)'

function subscribeSystem(onChange: () => void): () => void {
  const query = window.matchMedia(DARK_QUERY)
  query.addEventListener('change', onChange)
  return () => {
    query.removeEventListener('change', onChange)
  }
}

function systemPrefersDark(): boolean {
  return window.matchMedia(DARK_QUERY).matches
}

/**
 * The theme to show now: the preference with 'auto' resolved against the device, updated live when
 * the device switches. Also sets <html data-theme>, which brand.css uses for the page colours.
 */
export function useResolvedTheme(): ThemeMode {
  const preference = useSyncExternalStore(subscribeThemePreference, getThemePreference)
  const systemDark = useSyncExternalStore(subscribeSystem, systemPrefersDark)
  const mode = resolveThemeMode(preference, systemDark)

  useEffect(() => {
    document.documentElement.dataset.theme = mode
  }, [mode])

  return mode
}
```

Create `src/shared/theme/useResolvedTheme.test.tsx` with exactly:

```tsx
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setThemePreference } from '@/shared/theme/themeStore'
import { useResolvedTheme } from '@/shared/theme/useResolvedTheme'

const originalMatchMedia = window.matchMedia

// A matchMedia whose "dark" answer the test can flip, telling the listeners like a real device.
function mockDevice(initiallyDark: boolean) {
  let dark = initiallyDark
  const listeners = new Set<() => void>()
  window.matchMedia = ((query: string) => ({
    get matches() {
      return dark
    },
    media: query,
    addEventListener: (_type: string, listener: () => void) => {
      listeners.add(listener)
    },
    removeEventListener: (_type: string, listener: () => void) => {
      listeners.delete(listener)
    },
  })) as unknown as typeof window.matchMedia
  return {
    setDark: (value: boolean) => {
      dark = value
      listeners.forEach((listener) => {
        listener()
      })
    },
  }
}

beforeEach(() => {
  localStorage.clear()
  setThemePreference('auto')
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
  delete document.documentElement.dataset.theme
})

describe('useResolvedTheme', () => {
  it('auto follows a dark device and marks <html>', () => {
    mockDevice(true)
    const { result } = renderHook(() => useResolvedTheme())
    expect(result.current).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('auto follows the device live when it switches while the app is open', () => {
    const device = mockDevice(false)
    const { result } = renderHook(() => useResolvedTheme())
    expect(result.current).toBe('light')
    act(() => {
      device.setDark(true)
    })
    expect(result.current).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('light ignores a dark device', () => {
    mockDevice(true)
    setThemePreference('light')
    const { result } = renderHook(() => useResolvedTheme())
    expect(result.current).toBe('light')
  })

  it('changes when the preference changes', () => {
    mockDevice(false)
    const { result } = renderHook(() => useResolvedTheme())
    expect(result.current).toBe('light')
    act(() => {
      setThemePreference('dark')
    })
    expect(result.current).toBe('dark')
  })
})
```

Create `src/shared/theme/usePreferredTheme.ts` with exactly:

```ts
import { useEffect } from 'react'
import { useGetIdentity, useOne, useUpdate } from '@refinedev/core'
import {
  DEFAULT_THEME_PREFERENCE,
  THEME_LABELS,
  toThemePreference,
  type ThemePreference,
} from '@/shared/theme/themeMode'
import { setThemePreference } from '@/shared/theme/themeStore'
import type { Profile } from '@/types/db'

/**
 * Reads and saves profiles.preferred_theme for the signed-in user. Whenever the saved value is
 * known it is copied into the theme store, which is what actually changes the colours.
 */
export function usePreferredTheme() {
  const { data: identity } = useGetIdentity<{ id: string }>()
  const userId = identity?.id
  const { result: profile } = useOne<Profile>({
    resource: 'profiles',
    id: userId,
    queryOptions: { enabled: userId !== undefined },
  })
  const { mutate, mutation } = useUpdate<Profile>()

  const saved: ThemePreference | undefined =
    profile === undefined ? undefined : toThemePreference(profile.preferred_theme)

  useEffect(() => {
    if (saved !== undefined) setThemePreference(saved)
  }, [saved])

  return {
    /** False until the saved preference has loaded. */
    isLoaded: profile !== undefined,
    preference: saved ?? DEFAULT_THEME_PREFERENCE,
    isSaving: mutation.isPending,
    save: (preference: ThemePreference) => {
      if (userId === undefined) return
      mutate({
        resource: 'profiles',
        id: userId,
        values: { preferred_theme: preference },
        // The cached profile changes at once, so the theme switches at once; Refine puts the old
        // value back when the save fails, and the effect above then switches the theme back.
        mutationMode: 'optimistic',
        successNotification: { type: 'success', message: `Theme set to ${THEME_LABELS[preference]}` },
      })
    },
  }
}
```

Create `src/shared/theme/usePreferredTheme.test.tsx` with exactly:

```tsx
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getThemePreference, setThemePreference } from '@/shared/theme/themeStore'
import { usePreferredTheme } from '@/shared/theme/usePreferredTheme'

const useGetIdentity = vi.fn()
const useOne = vi.fn()
const useUpdate = vi.fn()
const mutate = vi.fn()

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => useGetIdentity() as unknown,
  useOne: (options: unknown) => useOne(options) as unknown,
  useUpdate: () => useUpdate() as unknown,
}))

beforeEach(() => {
  localStorage.clear()
  setThemePreference('auto')
  useGetIdentity.mockReturnValue({ data: { id: 'u1' } })
  useOne.mockReturnValue({ result: { preferred_theme: 'dark' } })
  useUpdate.mockReturnValue({ mutate, mutation: { isPending: false } })
})

describe('usePreferredTheme', () => {
  it('returns the saved preference once the profile has loaded', () => {
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('dark')
    expect(result.current.isLoaded).toBe(true)
    expect(useOne).toHaveBeenCalledWith(expect.objectContaining({ resource: 'profiles', id: 'u1' }))
  })

  it('copies the saved preference into the theme store', () => {
    renderHook(() => usePreferredTheme())
    expect(getThemePreference()).toBe('dark')
  })

  it('is auto, not loaded, and leaves the store alone before the profile arrives', () => {
    setThemePreference('light')
    useOne.mockReturnValue({ result: undefined })
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('auto')
    expect(result.current.isLoaded).toBe(false)
    expect(getThemePreference()).toBe('light')
  })

  it('treats an unknown saved value as auto', () => {
    useOne.mockReturnValue({ result: { preferred_theme: 'sepia' } })
    const { result } = renderHook(() => usePreferredTheme())
    expect(result.current.preference).toBe('auto')
  })

  it('saves the new preference on the signed-in user profile, optimistically', () => {
    const { result } = renderHook(() => usePreferredTheme())
    result.current.save('light')
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'profiles',
        id: 'u1',
        values: { preferred_theme: 'light' },
        mutationMode: 'optimistic',
      }),
    )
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

Create `src/shared/theme/ThemePicker.tsx` with exactly:

```tsx
import { Radio, Space, Typography } from 'antd'
import {
  THEME_LABELS,
  THEME_PREFERENCES,
  type ThemePreference,
} from '@/shared/theme/themeMode'

interface Props {
  value: ThemePreference
  saving: boolean
  onChange: (preference: ThemePreference) => void
}

const OPTIONS = THEME_PREFERENCES.map((preference) => ({
  label: THEME_LABELS[preference],
  value: preference,
}))

/** Lets the user choose between following the device (Auto), Light and Dark. */
export function ThemePicker({ value, saving, onChange }: Props) {
  return (
    <Space wrap style={{ marginBottom: 16 }}>
      <Typography.Text>Theme</Typography.Text>
      <Radio.Group
        optionType="button"
        value={value}
        options={OPTIONS}
        disabled={saving}
        onChange={(event) => {
          onChange(event.target.value as ThemePreference)
        }}
      />
      <Typography.Text type="secondary">Auto follows your device&apos;s setting.</Typography.Text>
    </Space>
  )
}
```

Create `src/shared/theme/ThemePicker.test.tsx` with exactly:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ThemePicker } from '@/shared/theme/ThemePicker'

describe('ThemePicker', () => {
  it('offers Auto, Light and Dark and marks the saved one', () => {
    render(<ThemePicker value="light" saving={false} onChange={vi.fn()} />)
    expect(screen.getByRole('radio', { name: 'Auto' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Dark' })).not.toBeChecked()
  })

  it('reports the chosen preference', async () => {
    const onChange = vi.fn()
    render(<ThemePicker value="auto" saving={false} onChange={onChange} />)
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(onChange).toHaveBeenCalledWith('dark')
  })

  it('is disabled while saving', () => {
    render(<ThemePicker value="auto" saving onChange={vi.fn()} />)
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeDisabled()
  })
})
```

**Gate:** `pnpm exec vitest run src/shared/theme && pnpm typecheck`
**Expect:** 5 test files pass in `src/shared/theme`; `pnpm typecheck` (`tsc -b`) prints no errors.

---

## Phase 3: wire it in

### Step 6: the dark brand theme

Edit `src/shared/brand/theme.ts`. **Find** (the last line of the file):

```ts
    Menu: { itemHeight: 32, itemMarginBlock: 2, collapsedWidth: 64 },
  },
}
```

**Replace with:**

```ts
    Menu: { itemHeight: 32, itemMarginBlock: 2, collapsedWidth: 64 },
  },
}

// The dark theme is the brand theme run through antd's darkAlgorithm. The accent (colorPrimary)
// is unchanged. The fixed text, layout-background and primary hover/active colours are left out so
// the algorithm supplies dark ones. The link and status seeds are lighter than the light theme's:
// the algorithm darkens its seeds, and the light-theme seeds came out below WCAG AA (4.5:1) on the
// dark surfaces. theme.test.ts checks the contrast.
export const darkBrandTheme: ThemeConfig = {
  algorithm: theme.darkAlgorithm,
  token: {
    colorPrimary: '#b61f47',
    colorInfo: '#b61f47',
    colorLink: '#f58aa3',
    colorLinkHover: '#f9a3b6',
    colorLinkActive: '#f58aa3',
    colorSuccess: '#3fb8c9',
    colorWarning: '#e0a43a',
    colorError: '#ff7a5c',
    fontFamily: "'Figtree', system-ui, -apple-system, 'Segoe UI', sans-serif",
  },
  components: brandTheme.components,
}

export function brandThemeFor(mode: 'light' | 'dark'): ThemeConfig {
  return mode === 'dark' ? darkBrandTheme : brandTheme
}
```

Replace the whole of `src/shared/brand/theme.test.ts` with:

```ts
import { theme } from 'antd'
import { describe, expect, it } from 'vitest'
import { brandTheme, brandThemeFor, darkBrandTheme } from '@/shared/brand/theme'

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

describe('brandTheme', () => {
  it('uses berry-600 as the accent and berry-800 for hover and pressed', () => {
    expect(brandTheme.token?.colorPrimary).toBe('#b61f47')
    expect(brandTheme.token?.colorPrimaryHover).toBe('#79112d')
    expect(brandTheme.token?.colorPrimaryActive).toBe('#79112d')
  })

  it('sizes the sidebar menu compact: 32px rows and a 64px collapsed sider', () => {
    expect(brandTheme.components?.Menu).toEqual({
      itemHeight: 32,
      itemMarginBlock: 2,
      collapsedWidth: 64,
    })
  })

  it('uses the Design System status colours', () => {
    expect(brandTheme.token?.colorSuccess).toBe('#0b6b7a')
    expect(brandTheme.token?.colorWarning).toBe('#8a5a00')
    expect(brandTheme.token?.colorError).toBe('#b3260b')
  })
})

describe('darkBrandTheme', () => {
  it('runs the brand theme through the dark algorithm and keeps the accent', () => {
    expect(darkBrandTheme.algorithm).toBe(theme.darkAlgorithm)
    expect(darkBrandTheme.token?.colorPrimary).toBe('#b61f47')
    expect(darkBrandTheme.components).toBe(brandTheme.components)
  })

  it('leaves out the fixed light-theme text, background and hover colours', () => {
    expect(darkBrandTheme.token?.colorText).toBeUndefined()
    expect(darkBrandTheme.token?.colorTextSecondary).toBeUndefined()
    expect(darkBrandTheme.token?.colorBgLayout).toBeUndefined()
    expect(darkBrandTheme.token?.colorPrimaryHover).toBeUndefined()
    expect(darkBrandTheme.token?.colorPrimaryActive).toBeUndefined()
  })

  it('has link and status colours with WCAG AA contrast (4.5) on the dark surfaces', () => {
    const tokens = theme.getDesignToken(darkBrandTheme)
    const surfaces = [tokens.colorBgContainer, tokens.colorBgElevated]
    const colours = [
      tokens.colorLink,
      tokens.colorLinkHover,
      tokens.colorLinkActive,
      tokens.colorSuccess,
      tokens.colorWarning,
      tokens.colorError,
    ]
    for (const colour of colours) {
      for (const surface of surfaces) {
        expect(contrast(colour, surface)).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
})

describe('brandThemeFor', () => {
  it('picks the theme for the mode', () => {
    expect(brandThemeFor('light')).toBe(brandTheme)
    expect(brandThemeFor('dark')).toBe(darkBrandTheme)
  })
})
```

**Gate:** `pnpm exec vitest run src/shared/brand/theme.test.ts`
**Expect:** 7 tests pass. If the contrast test fails, **stop and report** the failing colour and its measured ratio.

### Step 7: page colours (CSS) and the no-flash script

Edit `src/shared/brand/brand.css`. **Find:**

```css
  --font-sans: 'Figtree', system-ui, -apple-system, 'Segoe UI', sans-serif;
}
```

**Replace with:**

```css
  --font-sans: 'Figtree', system-ui, -apple-system, 'Segoe UI', sans-serif;
}

/* Dark mode: <html data-theme="dark"> is set by index.html before first paint and by
   useResolvedTheme. These values match antd's dark algorithm (page ground = colorBgLayout, text =
   colorText and colorTextSecondary) and a berry that reads on it (7.9:1 on #141414). */
:root[data-theme='dark'] {
  color-scheme: dark;
  --berry-600: #f58aa3;
  --cocoa-700: rgba(255, 255, 255, 0.85);
  --cocoa-500: rgba(255, 255, 255, 0.65);
  --page-ground: #000000;
}
```

Edit `index.html`. **Find:**

```html
    <title>The Tidy Team</title>
  </head>
```

**Replace with:**

```html
    <title>The Tidy Team</title>
    <script>
      // Set the theme before the first paint so a dark user never sees a light flash.
      // The key and the rule match src/shared/theme/themeMode.ts.
      ;(function () {
        try {
          var saved = localStorage.getItem('preferred_theme')
          var dark =
            saved === 'dark' ||
            (saved !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
          document.documentElement.dataset.theme = dark ? 'dark' : 'light'
        } catch (e) {
          /* no storage: the app sets the theme once it loads */
        }
      })()
    </script>
  </head>
```

**Gate:** `pnpm build 2>&1 | tail -5`
**Expect:** the build succeeds with no errors.

### Step 8: App wiring and ThemeSync

Create `src/app/ThemeSync.tsx` with exactly:

```tsx
import { usePreferredTheme } from '@/shared/theme/usePreferredTheme'

// Renders nothing. Mounted inside <Refine> so the signed-in user's saved theme is loaded on every
// page and copied into the theme store, which App.tsx (outside Refine) reads.
export function ThemeSync() {
  usePreferredTheme()
  return null
}
```

Create `src/app/ThemeSync.test.tsx` with exactly:

```tsx
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ThemeSync } from '@/app/ThemeSync'

const usePreferredTheme = vi.fn()

vi.mock('@/shared/theme/usePreferredTheme', () => ({
  usePreferredTheme: () => usePreferredTheme() as unknown,
}))

describe('ThemeSync', () => {
  it('loads the saved theme and renders nothing', () => {
    const { container } = render(<ThemeSync />)
    expect(usePreferredTheme).toHaveBeenCalledTimes(1)
    expect(container).toBeEmptyDOMElement()
  })
})
```

Edit `src/app/App.tsx` (four edits, in order).

1. **Find:** `import { RoleOutlet } from '@/app/RoleOutlet'`
   **Replace with:**
   ```tsx
   import { RoleOutlet } from '@/app/RoleOutlet'
   import { ThemeSync } from '@/app/ThemeSync'
   ```
2. **Find:** `import { brandTheme } from '@/shared/brand/theme'`
   **Replace with:**
   ```tsx
   import { brandThemeFor } from '@/shared/brand/theme'
   import { useResolvedTheme } from '@/shared/theme/useResolvedTheme'
   ```
3. **Find:**
   ```tsx
   export default function App() {
     return (
       <ConfigProvider theme={brandTheme}>
   ```
   **Replace with:**
   ```tsx
   export default function App() {
     const mode = useResolvedTheme()

     return (
       <ConfigProvider theme={brandThemeFor(mode)}>
   ```
4. **Find:** `          <DocumentTitleHandler />`
   **Replace with:**
   ```tsx
             <DocumentTitleHandler />
             <ThemeSync />
   ```
   (Keep the same 10-space indent on both lines.)

**Gate:** `pnpm exec vitest run src/app && pnpm lint 2>&1 | tail -5`
**Expect:** the `src/app` tests pass (including `ThemeSync.test.tsx`, 1 test); lint reports no errors. If lint asks for different formatting of a file you touched, run `pnpm exec prettier --write` on that file only.

### Step 9: profile page

Replace the whole of `src/features/profile/pages/ProfileShow.tsx` with:

```tsx
import { Skeleton, Typography } from 'antd'
import { Card } from '@/shared/ui/Card'
import { ThemePicker } from '@/shared/theme/ThemePicker'
import { usePreferredTheme } from '@/shared/theme/usePreferredTheme'
import { TimeZonePicker } from '@/shared/time-zone/TimeZonePicker'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

export function ProfileShow() {
  const { timeZone, isLoaded, save, isSaving } = usePreferredTimeZone()
  const theme = usePreferredTheme()

  return (
    <>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Profile
      </Typography.Title>
      <Card title="Display preferences">
        {isLoaded ? (
          <>
            <TimeZonePicker value={timeZone} saving={isSaving} onChange={save} />
            <ThemePicker
              value={theme.preference}
              saving={theme.isSaving}
              onChange={theme.save}
            />
          </>
        ) : (
          <div data-testid="profile-loading">
            <Skeleton.Input active style={{ width: 280 }} />
          </div>
        )}
      </Card>
    </>
  )
}
```

Replace the whole of `src/features/profile/pages/ProfileShow.test.tsx` with:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProfileShow } from '@/features/profile/pages/ProfileShow'

const save = vi.fn()
const saveTheme = vi.fn()
const state = vi.hoisted(() => ({ isLoaded: true, timeZone: 'UTC', isSaving: false }))
const themeState = vi.hoisted(() => ({ preference: 'auto', isSaving: false }))

vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ ...state, save }),
}))
vi.mock('@/shared/theme/usePreferredTheme', () => ({
  usePreferredTheme: () => ({ ...themeState, isLoaded: state.isLoaded, save: saveTheme }),
}))
// CI runs in UTC; pin the device zone so the "use my device time zone" button is enabled there too.
vi.mock('@/shared/time-zone/timeZone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/time-zone/timeZone')>()),
  deviceTimeZone: () => 'Australia/Sydney',
}))

describe('ProfileShow', () => {
  beforeEach(() => {
    save.mockReset()
    saveTheme.mockReset()
    state.isLoaded = true
    state.timeZone = 'UTC'
    state.isSaving = false
    themeState.preference = 'auto'
    themeState.isSaving = false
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

  it('shows the saved theme and saves a new one', async () => {
    themeState.preference = 'light'
    render(<ProfileShow />)
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(saveTheme).toHaveBeenCalledWith('dark')
  })

  it('shows a loading placeholder instead of the pickers until the profile has loaded', () => {
    state.isLoaded = false
    render(<ProfileShow />)
    expect(screen.getByTestId('profile-loading')).toBeInTheDocument()
    expect(screen.queryByTestId('time-zone-select')).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Dark' })).not.toBeInTheDocument()
  })
})
```

**Gate:** `pnpm exec vitest run src/features/profile`
**Expect:** `ProfileShow.test.tsx` passes (4 tests) and `routes.test.tsx` still passes.

### Step 10: AGENTS.md layout

Edit `AGENTS.md` (two edits).

1. **Find:** `    RoleOutlet.tsx             the no-access notice for a user without a role`
   **Replace with:**
   ```
       RoleOutlet.tsx             the no-access notice for a user without a role
       ThemeSync.tsx              loads the saved theme inside Refine and copies it into the theme store
   ```
2. **Find:** `    time-zone/                 the preferred time zone: usePreferredTimeZone, TimeZonePicker, formatSchedule`
   **Replace with:**
   ```
       theme/                     the preferred theme (auto, light, dark): themeStore, useResolvedTheme, usePreferredTheme, ThemePicker
       time-zone/                 the preferred time zone: usePreferredTimeZone, TimeZonePicker, formatSchedule
   ```

(Keep the 4-space indent used by the neighbouring lines.)

---

## Phase 4: full gate and manual check

### Step 11: full gate

```bash
pnpm format:check
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm test:all
```

**Expect:** `format:check` clean for the files you touched (do not reformat other files); vitest passes with no `.env.local` (the `shared/theme` tests do not import `@/shared/supabase`); `test:all` ends green (lint, typecheck, vitest, pgTAP, Deno, Playwright). The existing e2e suite does not change.

### Step 12: manual check in the browser

```bash
pnpm dev
```

Sign in as a seeded user, then check each line. Report any that fail; do not fix.

1. With the OS in light mode and the profile on Auto: the app is light and looks as before.
2. Switch the OS to dark with the app open: the app turns dark without a reload.
3. Profile, Display preferences, Theme: choose Light. The app turns light at once and a "Theme set to Light" notice shows. Reload: still light, with no dark flash.
4. Choose Dark with the OS in light mode: dark. Choose Auto: back to following the OS.
5. Dark mode: the sidebar, header, a list, a form with a validation error, a modal and the pill colours are readable. Links are pink, not dark red.
6. Sign out. The login page uses the last theme. Sign in as another user: the theme becomes that user's saved value.

---

## Rollback

- Before the branch is merged: `git switch main && git branch -D feat/T3C-F70-Dark-Mode`, then `pnpm db:reset` to drop the column locally.
- After merge: a new migration `drop` is not needed to disable the feature; revert the web commits. The column is harmless and can stay. To remove it, add `supabase/migrations/00NN_drop_profiles_preferred_theme.sql` with `alter table public.profiles drop column preferred_theme;` and regenerate the types.

## Conventional commits

Branch: `feat/T3C-F70-Dark-Mode`. Stage explicit paths only. Every commit footer: `Refs: T3C-F70`, then `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

1. `feat(db): add preferred_theme to profiles`
   Stage: `supabase/migrations/0073_profiles_preferred_theme.sql`, `src/types/database.types.ts`
2. `test(db): cover profiles preferred_theme`
   Stage: `supabase/tests/database/preferred_theme.test.sql`
3. `feat(web): add the theme preference store and hooks`
   Stage: `src/shared/theme/themeMode.ts`, `src/shared/theme/themeStore.ts`, `src/shared/theme/useResolvedTheme.ts`, `src/shared/theme/usePreferredTheme.ts`, `src/shared/theme/ThemePicker.tsx`
4. `test(web): cover the theme preference store and hooks`
   Stage: `src/shared/theme/themeMode.test.ts`, `src/shared/theme/themeStore.test.ts`, `src/shared/theme/useResolvedTheme.test.tsx`, `src/shared/theme/usePreferredTheme.test.tsx`, `src/shared/theme/ThemePicker.test.tsx`
5. `feat(web): add dark mode with a theme picker on the profile`
   Stage: `src/shared/brand/theme.ts`, `src/shared/brand/theme.test.ts`, `src/shared/brand/brand.css`, `index.html`, `src/app/ThemeSync.tsx`, `src/app/ThemeSync.test.tsx`, `src/app/App.tsx`, `src/features/profile/pages/ProfileShow.tsx`, `src/features/profile/pages/ProfileShow.test.tsx`
   (The tests are in this commit because changing `ProfileShow` breaks its old test; a red commit is not allowed.)
6. `docs(agents): add the theme folder to the layout`
   Stage: `AGENTS.md`
7. `docs(plans): add the dark mode plan`
   Stage: `.claude/plans/T3C-F70-Dark-Mode.md`

**PR title:** `feat(web): add dark mode with a saved theme preference`
