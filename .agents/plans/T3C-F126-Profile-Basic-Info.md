# T3C-F126 Profile basic information and password change

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Operations currently sees only **Display preferences** (time zone and theme) on `/profile` (`ProfileShow`).
- `public.profiles` stores `display_name`, `role_id`, `company_id`, and `created_at`, but has no `updated_at` column or trigger, and `auth.users` stores `email`.
- Adding an **Account overview** header card, a **Basic information** card, and a **Change password** card in a responsive two-column layout on `/profile` lets any signed-in user see their identity, `Role`, `Company`, `Created`, and `Updated` timestamps at a glance without cluttering the edit forms; update `Nickname` and `Email` (via Supabase Auth confirmation); update their own `Company` (Super Admin only); and change their password after verifying their current password.

## Facts (verified 2026-12-28)

1. Latest migration in `supabase/migrations/`: `0101_cancelled_cleaning_status_and_reschedule.sql`. Next free number: `0102`.
2. `supabase/migrations/0001_init.sql` lines 6-11 define `public.profiles` with `(id, display_name, role, created_at)`, no `updated_at`, and no length check on `display_name`. Lines 79-80 grant `select` and `update (display_name)` on `public.profiles` to `authenticated`. Lines 88-90 define policy `profiles_update_own` (`using (id = (select auth.uid())) with check (id = (select auth.uid()))`).
3. `supabase/migrations/0085_profiles_company_id.sql` lines 5-8 add `company_id uuid references public.companies (id) on delete set null` (no direct column update grant for `authenticated`). Lines 15-52 define `public.admin_update_profile(p_user_id uuid, p_display_name text, p_role_id uuid, p_company_id uuid default null)` (`security definer`), which checks `is_super_admin()`, trims `p_display_name`, rejects `char_length(v_name) > 100`, blocks a Super Admin from changing their own `role_id`, and updates `display_name`, `role_id`, and `company_id` (including on the Super Admin's own profile).
4. `supabase/migrations/0078_invoices_billing.sql` lines 186-199 define `public.invoices_set_updated_at()` and `before update` trigger `invoices_set_updated_at` setting `new.updated_at := now();`.
5. `supabase/config.jsonc` line 232 is `"additional_redirect_urls": ["http://127.0.0.1:5173", "http://127.0.0.1:5173/update-password"],`, line 251 is `"minimum_password_length": 8,`, and lines 302-306 have `"double_confirm_changes": true,`, `"enable_confirmations": true,`, and `"secure_password_change": false,`.
6. `src/types/database.types.ts` lines 682-693 define `profiles` `Row` with `company_id`, `created_at`, `display_name`, `id`, `preferred_theme`, `preferred_time_zone`, `role_id` (no `updated_at`). `src/types/db.ts` lines 30-34 define `Profile = Tables<'profiles'>` and `UserRow = Profile & { roles: { name: string } | null; companies?: { name: string; color_motif: string } | null }`.
7. `src/app/providers/authProvider.ts` lines 13-41 define `IDENTITY_TTL_MS = 30_000`, `identityCache`, `clearIdentityCache()`, `IdentityInfo`, and `cachedIdentity()`. `src/app/providers/authProvider.test.ts` lines 26-30 import `authProvider, clearIdentityCache` from `@/app/providers/authProvider`.
8. `eslint.config.js` lines 18-21 and 72-86 forbid `src/features/<name>/` from importing `@/app/...` or another `@/features/...`.
9. `src/features/users/api/updateUserProfile.ts` (lines 1-22) and `updateUserProfile.test.ts` (lines 1-46) wrap `client.rpc('admin_update_profile', ...)`. Only `src/features/users/pages/UserEdit.tsx` (line 6) and `src/features/users/pages/UserEdit.test.tsx` (line 79) import `@/features/users/api/updateUserProfile`.
10. `src/shared/auth/roles.ts` lines 3-7 export `SUPER_ADMIN_ROLE_ID` and `isSuperAdmin(roleId)`. `src/shared/company/CompanyTag.tsx` exports `CompanyTag`. `src/shared/time-zone/timeZone.ts` exports `formatSchedule(schedule, timeZone)`. `src/shared/ui/Card.tsx` exports `Card`.
11. `src/features/profile/pages/ProfileShow.tsx` (lines 1-33) renders `Typography.Title` `"Profile"` and one `<Card title="Display preferences" style={{ maxWidth: 680 }}>` with `TimeZonePicker` and `ThemePicker`. `src/features/profile/pages/ProfileShow.test.tsx` (lines 1-64) tests `ProfileShow`. `src/shared/ui/AppHeader.tsx` uses `<Avatar size="small" style={{ backgroundColor: token.colorFillSecondary }}>🦊</Avatar>` for the signed-in user's avatar. `src/features/cleaning-jobs/pages/CleaningJobShow.tsx` lines 253-322 demonstrate the repo's overview-header + responsive two-column card layout (`token.colorFillAlter` + `token.colorBorderSecondary` metadata pill box).
12. `e2e/docs/screenshots.docs.ts` lines 44-60 visit `/profile` and assert `getByTestId('time-zone-select')` and `getByText('Display preferences')` are visible.
13. `AGENTS.md` line 71 describes `src/shared/auth/` (`roles.ts`). `docs-site/src/content/docs/getting-started/profile-and-preferences.md` documents the Profile page.

## Decisions already made (do not reopen)

- **Layout & visual hierarchy**: `ProfileShow` calls `useOwnProfile()`, `usePreferredTimeZone()`, and `usePreferredTheme()` once and lays out `/profile` in a `maxWidth: 1120` container so everything stays scannable above and near the fold on desktop while stacking cleanly on mobile:
  1. **Top overview card (`ProfileOverviewCard`)**: Displays the `🦊` `Avatar`, display name (`display_name.trim() || email`), email (`overflowWrap: 'anywhere'`), `Role` tag (`red` for Super Admin, `default` otherwise, `"No role"` if null), and `Company` pill (`CompanyTag` or secondary `"No company"`), plus a right-aligned bordered metadata box (`token.colorFillAlter` / `token.colorBorderSecondary`, wrapping cleanly on narrow viewports) showing `Created` and `Updated` timestamps formatted with `formatSchedule(..., timeZone)`. Keeping read-only metadata (`Role`, `Created`, `Updated`) in the overview card keeps the editable forms clean and uniformly aligned.
  2. **Two-column grid (`Row gutter={[16, 16]}`)**:
     - **Left column (`xs={24} lg={13}`)**: **Basic information** (`ProfileBasicInfoCard`, single-column form with `Email`, `Nickname`, `Company` `Select` for Super Admin or a secondary note `"Your role and company are managed by a Super Admin on the Users page."` for Admin/User, and `"Save changes"` submit button) stacked above **Display preferences** (`TimeZonePicker` + `ThemePicker`).
     - **Right column (`xs={24} lg={11}`)**: **Change password** (`ProfilePasswordCard` with `Current password`, `New password`, `Confirm new password`, and `"Update password"` submit button).
- **Form UX & accessibility**: Each form card passes `aria-labelledby` pointing to its card heading (`useId()`) so screen readers distinguish multiple forms on `/profile`, and uses `validateTrigger={['onBlur', 'onSubmit']}` so errors do not fire mid-keystroke. `Email` uses `type="email"`, `autoComplete="email"`, `autoCorrect="off"`, `autoCapitalize="none"`, and `spellCheck={false}`; `Nickname` uses `autoComplete="nickname"`, `maxLength={100}`, and `showCount`; password fields use `autoComplete="current-password"` / `autoComplete="new-password"` with persistent constraint helper text on `New password`.
- **Email (`auth.users.email`)**: Editable on `/profile` by any signed-in user via `supabase.auth.updateUser({ email }, { emailRedirectTo: `${window.location.origin}/profile` })`. With `double_confirm_changes = true` in `supabase/config.jsonc`, Supabase sends confirmation emails to both current and new addresses and sets `user.new_email` until confirmed; when `new_email` is present, the Email field shows a pending-confirmation helper line underneath. Only call `updateOwnEmail` when the trimmed email actually differs (case-insensitively) from the current confirmed email.
- **Display Name (as `Nickname`, `profiles.display_name`)**: Editable on `/profile` by any signed-in user. Labelled `Nickname` with helper text `"Display name shown in the top bar and user lists."`, trimmed on save, max 100 characters (enforced in both UI and DB constraint `profiles_display_name_length`), and allowed to be empty `''` (matching `0001_init.sql` and `UserEdit.tsx`; `AppHeader` falls back to email when blank).
- **Company (`profiles.company_id`)**: Displayed as a pill in `ProfileOverviewCard` for all users and editable in `ProfileBasicInfoCard` **only by a Super Admin** (using `admin_update_profile` via shared `updateUserProfile`, matching ADR 0024 and `user_admin.test.sql`).
- **Role (`profiles.role_id`)**: Always read-only on `/profile` for all roles (including Super Admin, who cannot change their own role).
- **Created At & Updated At (`profiles.created_at`, `profiles.updated_at`)**: Both are read-only timestamps in `ProfileOverviewCard`. `profiles.updated_at` is added in migration `0102` (backfilled to `created_at` for existing rows) and maintained automatically by a `before update` trigger `profiles_set_updated_at` (with no direct `update` grant to `authenticated`).
- **Change password**: `updateOwnPassword` fetches the current user's email via `client.auth.getUser()`, verifies `Current password` via `client.auth.signInWithPassword` (mapping `Invalid login credentials` to `"Current password is incorrect"`), and applies the change via `client.auth.updateUser({ password: newPassword })`. On success, all password fields reset.
- **Identity & cache refresh**: Saving `Nickname` or `Company` clears `identityCache` (moved to `src/shared/auth/identityCache.ts` so `profile` can import it without violating ESLint's `no-app-imports` rule) and calls `invalidateAuthStore()` + `invalidate({ resource: 'profiles', invalidates: ['detail', 'list'] })` so `AppHeader`, `useUserCompany`, and `ProfileShow` refresh immediately.
- **Realtime safety**: `useOwnProfile` passes `liveMode: 'off'` to `useOne` on `profiles` so it never opens a second realtime channel alongside `usePreferredTimeZone`.
- **Tests must not need `.env.local`**: All Vitest tests run with `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY=`.

### Open questions (do not block)

- None.

## Out of scope

- Letting Users or Admins change their own `Company` or `Role`, or letting a Super Admin change their own `Role`.
- Adding custom `email_change` or `password_changed` HTML templates in `supabase/templates/` or enabling `secure_password_change` in `supabase/config.jsonc`.
- Adding a new Playwright spec (keeping the E2E suite lean per ADR 0012).
- Modifying `UserList.tsx` or `UserEdit.tsx` fields (beyond moving `updateUserProfile` to `src/shared/auth/`).

---

## Steps

### 0. Baseline and branch

Verify the working tree and latest migration, then create the feature branch:

```bash
ls supabase/migrations/ | tail -n 3
git checkout -b feat/T3C-F126-Profile-Basic-Info
```

**Gate**: `git branch --show-current && ls supabase/migrations/ | tail -n 1`
**Expect**: `feat/T3C-F126-Profile-Basic-Info` and `0101_cancelled_cleaning_status_and_reschedule.sql`. If not, stop and report.

---

### Phase 1: Database migration, redirect URL, generated types, and pgTAP tests

### 1. Create `supabase/migrations/0102_profiles_updated_at_and_display_name_check.sql` (new file, in full)

```sql
-- 0102_profiles_updated_at_and_display_name_check: track profiles.updated_at automatically via
-- a before-update trigger and enforce the 100-character limit on profiles.display_name at the table level.

alter table public.profiles
  add column updated_at timestamptz not null default now();

-- Backfill existing profiles before attaching the trigger so updated_at matches created_at until edited.
update public.profiles
set updated_at = created_at;

alter table public.profiles
  add constraint profiles_display_name_length
  check (char_length(display_name) <= 100);

create function public.profiles_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.profiles_set_updated_at();
```

### 2. Edit `supabase/config.jsonc`

Find:

```jsonc
    "additional_redirect_urls": ["http://127.0.0.1:5173", "http://127.0.0.1:5173/update-password"],
```

Replace with:

```jsonc
    "additional_redirect_urls": ["http://127.0.0.1:5173", "http://127.0.0.1:5173/update-password", "http://127.0.0.1:5173/profile"],
```

**Gate**: `grep -n '"additional_redirect_urls"' supabase/config.jsonc`
**Expect**: line 232 includes `"http://127.0.0.1:5173/profile"`.

### 3. Create `supabase/tests/database/profile_updated_at.test.sql` (new file, in full)

```sql
-- pgTAP: profiles.updated_at trigger, column protection, and profiles.display_name length check.
-- Run with: pnpm test:db   (supabase test db)
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'alice@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('dddddddd-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sam@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002'
  where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000003'
  where id = 'dddddddd-0000-0000-0000-00000000000d';

-- Backdate created_at and updated_at so transaction-time now() is strictly newer after an update.
update public.profiles
set created_at = now() - interval '2 days',
    updated_at = now() - interval '2 days'
where id in ('aaaaaaaa-0000-0000-0000-00000000000a', 'dddddddd-0000-0000-0000-00000000000d');

-- 1: updated_at starts equal to created_at.
select is(
  (select updated_at from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  (select created_at from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'initial updated_at matches created_at'
);

-- Act as Alice (User).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);

-- 2-4: User can update own display_name (advancing updated_at), cannot exceed 100 chars, cannot write updated_at directly.
select lives_ok(
  $$update public.profiles set display_name = 'Ally' where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  'a User can update their own display_name'
);
select ok(
  (select updated_at > created_at from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'updating display_name advances updated_at via trigger'
);
select throws_ok(
  $$update public.profiles set display_name = repeat('x', 101) where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  '23514',
  null,
  'display_name over 100 characters is rejected by table constraint'
);
select throws_ok(
  $$update public.profiles set updated_at = '2000-01-01T00:00:00Z' where id = 'aaaaaaaa-0000-0000-0000-00000000000a'$$,
  '42501',
  null,
  'a User cannot write updated_at directly'
);
reset role;

-- Act as Sam (Super Admin).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-00000000000d","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-00000000000d', true);

-- 6-7: Super Admin updating own company_id via admin_update_profile advances updated_at.
select lives_ok(
  $$select public.admin_update_profile('dddddddd-0000-0000-0000-00000000000d', 'Sam', '30000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001')$$,
  'a Super Admin can update their own company_id via admin_update_profile'
);
select ok(
  (select updated_at > created_at from public.profiles where id = 'dddddddd-0000-0000-0000-00000000000d'),
  'admin_update_profile advances updated_at via trigger'
);
reset role;

select * from finish();
rollback;
```

### 4. Reset local DB, regenerate types, and run pgTAP

(Requires Docker running via `pnpm db:start`.)

**Gate**: `pnpm db:reset && pnpm test:db`
**Expect**: `db:reset` completes cleanly, `src/types/database.types.ts` includes `"updated_at": string` on `profiles`, and every pgTAP test suite (including `profile_updated_at.test.sql` and `rbac.test.sql`) passes.

**Gate**: `grep -n "updated_at" src/types/database.types.ts`
**Expect**: `profiles` Row/Insert/Update include `"updated_at"`.

**Commit 1** (stage explicit paths):

```bash
git add supabase/migrations/0102_profiles_updated_at_and_display_name_check.sql supabase/config.jsonc supabase/tests/database/profile_updated_at.test.sql src/types/database.types.ts
git commit -m "feat(db): add updated_at and display name limit to profiles" -m "Adds profiles.updated_at maintained by a before-update trigger, enforces the 100-character limit on display_name, and allows /profile auth redirects." -m "Refs: T3C-F126" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Phase 2: Shared auth helpers (`identityCache` and `updateUserProfile`)

### 5. Create `src/shared/auth/identityCache.ts` (new file, in full)

```ts
/**
 * How long a signed-in user's identity (id, name, role) is reused. Access checks ask for it on every
 * button of a list, so it must not cost a request each time. A role change shows after this delay.
 */
export const IDENTITY_TTL_MS = 30_000

export interface IdentityInfo {
  id: string
  email: string | undefined
  name: string | undefined
  role: string | null
  roleId: string | null
  companyId: string | null
}

let identityCache: { until: number; promise: Promise<IdentityInfo | null> } | null = null

/** Forgets the cached identity, so the next check reads it again (on sign-in, sign-out, or profile save). */
export function clearIdentityCache() {
  identityCache = null
}

/** Returns a cached identity promise while fresh, or runs `loader` and caches its result for IDENTITY_TTL_MS. */
export function getCachedIdentity(
  loader: () => Promise<IdentityInfo | null>,
): Promise<IdentityInfo | null> {
  const now = Date.now()
  if (identityCache && identityCache.until > now) return identityCache.promise
  const promise = loader()
  identityCache = { until: now + IDENTITY_TTL_MS, promise }
  // A failed lookup is not kept: the next check asks again.
  promise.catch(() => {
    identityCache = null
  })
  return promise
}
```

### 6. Create `src/shared/auth/identityCache.test.ts` (new file, in full)

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearIdentityCache,
  getCachedIdentity,
  type IdentityInfo,
} from '@/shared/auth/identityCache'

const sampleIdentity: IdentityInfo = {
  id: 'u1',
  email: 'a@b.co',
  name: 'Ada',
  role: 'Admin',
  roleId: '30000000-0000-0000-0000-000000000001',
  companyId: null,
}

describe('identityCache', () => {
  beforeEach(() => {
    clearIdentityCache()
  })

  it('reuses a fresh identity without calling loader again', async () => {
    const loader = vi.fn().mockResolvedValue(sampleIdentity)
    expect(await getCachedIdentity(loader)).toEqual(sampleIdentity)
    expect(await getCachedIdentity(loader)).toEqual(sampleIdentity)
    expect(loader).toHaveBeenCalledTimes(1)
  })

  it('calls loader again after clearIdentityCache()', async () => {
    const loader = vi.fn().mockResolvedValue(sampleIdentity)
    await getCachedIdentity(loader)
    clearIdentityCache()
    await getCachedIdentity(loader)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('does not retain a rejected loader promise', async () => {
    const loader = vi
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(sampleIdentity)

    await expect(getCachedIdentity(loader)).rejects.toThrow('network')
    expect(await getCachedIdentity(loader)).toEqual(sampleIdentity)
    expect(loader).toHaveBeenCalledTimes(2)
  })
})
```

### 7. Edit `src/app/providers/authProvider.ts`

Find:

```ts
import type { AuthProvider } from '@refinedev/core'
import { supabase } from '@/shared/supabase'

interface Credentials {
  email: string
  password: string
}

/**
 * How long a signed-in user's identity (id, name, role) is reused. Access checks ask for it on every
 * button of a list, so it must not cost a request each time. A role change shows after this delay.
 */
const IDENTITY_TTL_MS = 30_000

let identityCache: { until: number; promise: Promise<IdentityInfo | null> } | null = null

/** Forgets the cached identity, so the next check reads it again (on sign-in and sign-out). */
export function clearIdentityCache() {
  identityCache = null
}

export interface IdentityInfo {
  id: string
  email: string | undefined
  name: string | undefined
  role: string | null
  roleId: string | null
  companyId: string | null
}

function cachedIdentity(): Promise<IdentityInfo | null> {
  const now = Date.now()
  if (identityCache && identityCache.until > now) return identityCache.promise
  const promise = loadIdentity()
  identityCache = { until: now + IDENTITY_TTL_MS, promise }
  // A failed lookup is not kept: the next check asks again.
  promise.catch(() => {
    identityCache = null
  })
  return promise
}
```

Replace with:

```ts
import type { AuthProvider } from '@refinedev/core'
import {
  clearIdentityCache,
  getCachedIdentity,
  type IdentityInfo,
} from '@/shared/auth/identityCache'
import { supabase } from '@/shared/supabase'

export { clearIdentityCache, type IdentityInfo }

interface Credentials {
  email: string
  password: string
}
```

Find:

```ts
  getIdentity: () => cachedIdentity(),
```

Replace with:

```ts
  getIdentity: () => getCachedIdentity(loadIdentity),
```

### 8. Move `updateUserProfile` to `src/shared/auth/`

```bash
git mv src/features/users/api/updateUserProfile.ts src/shared/auth/updateUserProfile.ts
git mv src/features/users/api/updateUserProfile.test.ts src/shared/auth/updateUserProfile.test.ts
rmdir src/features/users/api
```

Edit `src/shared/auth/updateUserProfile.test.ts`:

Find:

```ts
import { updateUserProfile } from '@/features/users/api/updateUserProfile'
```

Replace with:

```ts
import { updateUserProfile } from '@/shared/auth/updateUserProfile'
```

Edit `src/features/users/pages/UserEdit.tsx`:

Find:

```ts
import { updateUserProfile } from '@/features/users/api/updateUserProfile'
```

Replace with:

```ts
import { updateUserProfile } from '@/shared/auth/updateUserProfile'
```

Edit `src/features/users/pages/UserEdit.test.tsx`:

Find:

```ts
vi.mock('@/features/users/api/updateUserProfile', () => ({
```

Replace with:

```ts
vi.mock('@/shared/auth/updateUserProfile', () => ({
```

**Gate**: `grep -rn "features/users/api/updateUserProfile" src; echo "exit=$?"`
**Expect**: no matches, then `exit=1`.

### 9. Check Phase 2 is green

**Gate**: `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm format:check`
**Expect**: all pass, with `identityCache.test.ts` (3 tests) passing and `authProvider.test.ts`, `updateUserProfile.test.ts`, `UserEdit.test.tsx` green. If Prettier names a file you touched, run `pnpm exec prettier --write <that file>` and re-run.

**Commit 2** (stage explicit paths):

```bash
git add src/shared/auth/identityCache.ts src/shared/auth/identityCache.test.ts src/shared/auth/updateUserProfile.ts src/shared/auth/updateUserProfile.test.ts src/app/providers/authProvider.ts src/features/users
git commit -m "refactor(web): move identity cache and admin profile update to shared" -m "Allows the profile feature to clear the identity cache and lets Super Admins update their own company without violating layer boundaries." -m "Refs: T3C-F126" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Phase 3: Profile basic information API, hook, card, and page

### 10. Create `src/features/profile/api/fetchAuthUserEmail.ts` (new file, in full)

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

export interface AuthUserEmail {
  email: string | null
  pendingEmail: string | null
}

/** Reads the signed-in user's current email and any pending new_email from Supabase Auth. */
export async function fetchAuthUserEmail(client: AppSupabaseClient): Promise<AuthUserEmail> {
  const { data, error } = await client.auth.getUser()
  if (error) throw new Error(error.message)

  return {
    email: data.user?.email ?? null,
    pendingEmail: data.user?.new_email ?? null,
  }
}
```

### 11. Create `src/features/profile/api/fetchAuthUserEmail.test.ts` (new file, in full)

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchAuthUserEmail } from '@/features/profile/api/fetchAuthUserEmail'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchAuthUserEmail', () => {
  it('returns the current and pending email from supabase.auth.getUser', async () => {
    const client = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { email: 'old@example.com', new_email: 'new@example.com' } },
          error: null,
        }),
      },
    }

    expect(await fetchAuthUserEmail(client as unknown as AppSupabaseClient)).toEqual({
      email: 'old@example.com',
      pendingEmail: 'new@example.com',
    })
  })

  it('returns null fields when user or new_email is absent', async () => {
    const client = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { email: 'user@example.com' } },
          error: null,
        }),
      },
    }

    expect(await fetchAuthUserEmail(client as unknown as AppSupabaseClient)).toEqual({
      email: 'user@example.com',
      pendingEmail: null,
    })
  })

  it('throws the auth error message when getUser fails', async () => {
    const client = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: null },
          error: { message: 'Auth session missing!' },
        }),
      },
    }

    await expect(fetchAuthUserEmail(client as unknown as AppSupabaseClient)).rejects.toThrow(
      'Auth session missing!',
    )
  })
})
```

### 12. Create `src/features/profile/api/updateOwnDisplayName.ts` (new file, in full)

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

export interface UpdateOwnDisplayNameInput {
  id: string
  displayName: string
}

/** Updates profiles.display_name for the signed-in user (allowed by profiles_update_own). */
export async function updateOwnDisplayName(
  client: AppSupabaseClient,
  input: UpdateOwnDisplayNameInput,
): Promise<void> {
  const { error } = await client
    .from('profiles')
    .update({ display_name: input.displayName.trim() })
    .eq('id', input.id)
  if (error) throw new Error(error.message)
}
```

### 13. Create `src/features/profile/api/updateOwnDisplayName.test.ts` (new file, in full)

```ts
import { describe, expect, it, vi } from 'vitest'
import { updateOwnDisplayName } from '@/features/profile/api/updateOwnDisplayName'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('updateOwnDisplayName', () => {
  it('trims displayName and updates the signed-in user profile row', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn().mockReturnValue({ eq })
    const from = vi.fn().mockReturnValue({ update })
    const client = { from } as unknown as AppSupabaseClient

    await updateOwnDisplayName(client, { id: 'u1', displayName: '  Tidy Ops  ' })

    expect(from).toHaveBeenCalledWith('profiles')
    expect(update).toHaveBeenCalledWith({ display_name: 'Tidy Ops' })
    expect(eq).toHaveBeenCalledWith('id', 'u1')
  })

  it('throws the database error message when update fails', async () => {
    const eq = vi.fn().mockResolvedValue({ error: { message: 'new row violates check constraint' } })
    const update = vi.fn().mockReturnValue({ eq })
    const from = vi.fn().mockReturnValue({ update })
    const client = { from } as unknown as AppSupabaseClient

    await expect(updateOwnDisplayName(client, { id: 'u1', displayName: 'x' })).rejects.toThrow(
      'new row violates check constraint',
    )
  })
})
```

### 14. Create `src/features/profile/api/updateOwnEmail.ts` (new file, in full)

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Requests an email change for the signed-in user via Supabase Auth confirmation links.
 * Returns the pending new_email recorded by Auth until confirmation completes.
 */
export async function updateOwnEmail(
  client: AppSupabaseClient,
  email: string,
  emailRedirectTo: string,
): Promise<{ pendingEmail: string | null }> {
  const trimmed = email.trim()
  const { data, error } = await client.auth.updateUser({ email: trimmed }, { emailRedirectTo })
  if (error) throw new Error(error.message)

  return { pendingEmail: data.user.new_email ?? trimmed }
}
```

### 15. Create `src/features/profile/api/updateOwnEmail.test.ts` (new file, in full)

```ts
import { describe, expect, it, vi } from 'vitest'
import { updateOwnEmail } from '@/features/profile/api/updateOwnEmail'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('updateOwnEmail', () => {
  it('calls supabase.auth.updateUser with trimmed email and emailRedirectTo', async () => {
    const updateUser = vi.fn().mockResolvedValue({
      data: { user: { email: 'old@example.com', new_email: 'new@example.com' } },
      error: null,
    })
    const client = { auth: { updateUser } } as unknown as AppSupabaseClient

    const result = await updateOwnEmail(
      client,
      '  new@example.com  ',
      'http://127.0.0.1:5173/profile',
    )

    expect(updateUser).toHaveBeenCalledWith(
      { email: 'new@example.com' },
      { emailRedirectTo: 'http://127.0.0.1:5173/profile' },
    )
    expect(result).toEqual({ pendingEmail: 'new@example.com' })
  })

  it('throws the auth error message when updateUser fails', async () => {
    const updateUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: { message: 'A user with this email address has already been registered' },
    })
    const client = { auth: { updateUser } } as unknown as AppSupabaseClient

    await expect(
      updateOwnEmail(client, 'taken@example.com', 'http://127.0.0.1:5173/profile'),
    ).rejects.toThrow('A user with this email address has already been registered')
  })
})
```

### 15b. Create `src/features/profile/api/updateOwnPassword.ts` (new file, in full)

```ts
import type { AppSupabaseClient } from '@/shared/supabase'

export interface UpdateOwnPasswordInput {
  currentPassword: string
  newPassword: string
}

/**
 * Verifies the signed-in user's current password, then updates their Supabase Auth password.
 */
export async function updateOwnPassword(
  client: AppSupabaseClient,
  input: UpdateOwnPasswordInput,
): Promise<void> {
  const { data: userData, error: userError } = await client.auth.getUser()
  if (userError) throw new Error(userError.message)

  const email = userData.user?.email
  if (!email) throw new Error('Unable to verify current user')

  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password: input.currentPassword,
  })
  if (signInError) {
    throw new Error(
      signInError.message === 'Invalid login credentials'
        ? 'Current password is incorrect'
        : signInError.message,
    )
  }

  const { error: updateError } = await client.auth.updateUser({ password: input.newPassword })
  if (updateError) throw new Error(updateError.message)
}
```

### 15c. Create `src/features/profile/api/updateOwnPassword.test.ts` (new file, in full)

```ts
import { describe, expect, it, vi } from 'vitest'
import { updateOwnPassword } from '@/features/profile/api/updateOwnPassword'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('updateOwnPassword', () => {
  it('verifies current password then calls updateUser with newPassword', async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: { user: { email: 'user@example.com' } },
      error: null,
    })
    const signInWithPassword = vi.fn().mockResolvedValue({ data: {}, error: null })
    const updateUser = vi.fn().mockResolvedValue({ data: {}, error: null })
    const client = {
      auth: { getUser, signInWithPassword, updateUser },
    } as unknown as AppSupabaseClient

    await updateOwnPassword(client, {
      currentPassword: 'old-password-123',
      newPassword: 'new-password-456',
    })

    expect(signInWithPassword).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'old-password-123',
    })
    expect(updateUser).toHaveBeenCalledWith({ password: 'new-password-456' })
  })

  it('rejects with a clear message when the current password is wrong', async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: { user: { email: 'user@example.com' } },
      error: null,
    })
    const signInWithPassword = vi.fn().mockResolvedValue({
      data: {},
      error: { message: 'Invalid login credentials' },
    })
    const updateUser = vi.fn()
    const client = {
      auth: { getUser, signInWithPassword, updateUser },
    } as unknown as AppSupabaseClient

    await expect(
      updateOwnPassword(client, {
        currentPassword: 'wrong-password',
        newPassword: 'new-password-456',
      }),
    ).rejects.toThrow('Current password is incorrect')
    expect(updateUser).not.toHaveBeenCalled()
  })

  it('throws the updateUser error message when updating the password fails', async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: { user: { email: 'user@example.com' } },
      error: null,
    })
    const signInWithPassword = vi.fn().mockResolvedValue({ data: {}, error: null })
    const updateUser = vi.fn().mockResolvedValue({
      data: {},
      error: { message: 'New password should be different from the old password.' },
    })
    const client = {
      auth: { getUser, signInWithPassword, updateUser },
    } as unknown as AppSupabaseClient

    await expect(
      updateOwnPassword(client, {
        currentPassword: 'old-password-123',
        newPassword: 'new-password-456',
      }),
    ).rejects.toThrow('New password should be different from the old password.')
  })

  it('throws when the current user cannot be loaded', async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: { message: 'Auth session missing!' },
    })
    const client = {
      auth: { getUser, signInWithPassword: vi.fn(), updateUser: vi.fn() },
    } as unknown as AppSupabaseClient

    await expect(
      updateOwnPassword(client, {
        currentPassword: 'old-password-123',
        newPassword: 'new-password-456',
      }),
    ).rejects.toThrow('Auth session missing!')
  })
})
```

### 16. Create `src/features/profile/hooks/useOwnProfile.ts` (new file, in full)

```ts
import { useState } from 'react'
import { useGetIdentity, useInvalidate, useInvalidateAuthStore, useOne } from '@refinedev/core'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchAuthUserEmail } from '@/features/profile/api/fetchAuthUserEmail'
import { updateOwnDisplayName } from '@/features/profile/api/updateOwnDisplayName'
import { updateOwnEmail } from '@/features/profile/api/updateOwnEmail'
import { clearIdentityCache, type IdentityInfo } from '@/shared/auth/identityCache'
import { isSuperAdmin } from '@/shared/auth/roles'
import { updateUserProfile } from '@/shared/auth/updateUserProfile'
import { supabase } from '@/shared/supabase'
import type { UserRow } from '@/types/db'

export interface SaveOwnProfileInput {
  email: string
  displayName: string
  companyId: string | null
}

export interface SaveOwnProfileResult {
  profileSaved: boolean
  emailRequested: boolean
}

/**
 * Loads the signed-in user's profile (including role and company details) and Auth email state,
 * and saves changes to Nickname, Email (via Auth confirmation), and Company (Super Admin only).
 */
export function useOwnProfile() {
  const { data: identity } = useGetIdentity<IdentityInfo>()
  const userId = identity?.id
  const invalidate = useInvalidate()
  const invalidateAuthStore = useInvalidateAuthStore()
  const queryClient = useQueryClient()
  const [isSaving, setIsSaving] = useState(false)

  const { result: profile } = useOne<UserRow>({
    resource: 'profiles',
    id: userId,
    // ProfileShow also runs usePreferredTimeZone; keep this read liveMode: 'off' so profiles
    // never opens a second realtime channel.
    liveMode: 'off',
    meta: { select: '*, roles(name), companies(name, color_motif)' },
    queryOptions: { enabled: userId !== undefined },
  })

  const authEmailQuery = useQuery({
    queryKey: ['profile', 'auth-email', userId],
    queryFn: () => fetchAuthUserEmail(supabase),
    enabled: userId !== undefined,
  })

  const email = authEmailQuery.data?.email ?? identity?.email ?? ''
  const pendingEmail = authEmailQuery.data?.pendingEmail ?? null
  const canEditCompany = isSuperAdmin(identity?.roleId)
  const isLoaded = profile !== undefined && authEmailQuery.data !== undefined

  async function save(input: SaveOwnProfileInput): Promise<SaveOwnProfileResult> {
    if (userId === undefined || profile === undefined) {
      throw new Error('Profile is still loading')
    }

    const trimmedEmail = input.email.trim()
    const trimmedDisplayName = input.displayName.trim()
    const nextCompanyId = canEditCompany ? input.companyId : profile.company_id
    const emailChanged = trimmedEmail.toLowerCase() !== email.toLowerCase()
    const displayNameChanged = trimmedDisplayName !== profile.display_name
    const companyChanged = canEditCompany && nextCompanyId !== profile.company_id
    const profileChanged = displayNameChanged || companyChanged

    if (!emailChanged && !profileChanged) {
      return { profileSaved: false, emailRequested: false }
    }

    setIsSaving(true)
    try {
      if (profileChanged) {
        if (canEditCompany && profile.role_id) {
          await updateUserProfile(supabase, {
            id: userId,
            displayName: trimmedDisplayName,
            roleId: profile.role_id,
            companyId: nextCompanyId,
          })
        } else {
          await updateOwnDisplayName(supabase, {
            id: userId,
            displayName: trimmedDisplayName,
          })
        }
        clearIdentityCache()
        await Promise.all([
          invalidateAuthStore(),
          invalidate({ resource: 'profiles', invalidates: ['detail', 'list'] }),
        ])
      }

      if (emailChanged) {
        await updateOwnEmail(supabase, trimmedEmail, `${window.location.origin}/profile`)
        clearIdentityCache()
        await Promise.all([
          invalidateAuthStore(),
          queryClient.invalidateQueries({ queryKey: ['profile', 'auth-email', userId] }),
        ])
      }

      return { profileSaved: profileChanged, emailRequested: emailChanged }
    } finally {
      setIsSaving(false)
    }
  }

  return {
    isLoaded,
    profile,
    email,
    pendingEmail,
    canEditCompany,
    isSaving,
    save,
  }
}
```

### 17. Create `src/features/profile/hooks/useOwnProfile.test.tsx` (new file, in full)

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useOwnProfile } from '@/features/profile/hooks/useOwnProfile'
import { ADMIN_ROLE_ID, SUPER_ADMIN_ROLE_ID } from '@/shared/auth/roles'

const mocks = vi.hoisted(() => ({
  useGetIdentity: vi.fn(),
  useOne: vi.fn(),
  invalidate: vi.fn(),
  invalidateAuthStore: vi.fn(),
  fetchAuthUserEmail: vi.fn(),
  updateOwnDisplayName: vi.fn(),
  updateOwnEmail: vi.fn(),
  updateUserProfile: vi.fn(),
  clearIdentityCache: vi.fn(),
}))

vi.mock('@refinedev/core', () => ({
  useGetIdentity: () => mocks.useGetIdentity() as unknown,
  useOne: (options: unknown) => mocks.useOne(options) as unknown,
  useInvalidate: () => mocks.invalidate,
  useInvalidateAuthStore: () => mocks.invalidateAuthStore,
}))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/shared/auth/identityCache', () => ({
  clearIdentityCache: () => {
    mocks.clearIdentityCache()
  },
}))
vi.mock('@/shared/auth/updateUserProfile', () => ({
  updateUserProfile: (...args: unknown[]) => mocks.updateUserProfile(...args) as unknown,
}))
vi.mock('@/features/profile/api/fetchAuthUserEmail', () => ({
  fetchAuthUserEmail: (...args: unknown[]) => mocks.fetchAuthUserEmail(...args) as unknown,
}))
vi.mock('@/features/profile/api/updateOwnDisplayName', () => ({
  updateOwnDisplayName: (...args: unknown[]) => mocks.updateOwnDisplayName(...args) as unknown,
}))
vi.mock('@/features/profile/api/updateOwnEmail', () => ({
  updateOwnEmail: (...args: unknown[]) => mocks.updateOwnEmail(...args) as unknown,
}))

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

const baseProfile = {
  id: 'u1',
  display_name: 'Local Admin',
  role_id: ADMIN_ROLE_ID,
  company_id: 'co1',
  preferred_time_zone: 'America/Edmonton',
  preferred_theme: 'auto',
  created_at: '2026-12-01T10:00:00+00:00',
  updated_at: '2026-12-02T10:00:00+00:00',
  roles: { name: 'Admin' },
  companies: { name: 'The Tidy Team', color_motif: 'rose' },
}

describe('useOwnProfile', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.useGetIdentity.mockReturnValue({
      data: { id: 'u1', email: 'admin@example.com', roleId: ADMIN_ROLE_ID },
    })
    mocks.useOne.mockReturnValue({ result: baseProfile })
    mocks.fetchAuthUserEmail.mockResolvedValue({
      email: 'admin@example.com',
      pendingEmail: null,
    })
    mocks.updateOwnDisplayName.mockResolvedValue(undefined)
    mocks.updateOwnEmail.mockResolvedValue({ pendingEmail: 'new@example.com' })
    mocks.updateUserProfile.mockResolvedValue(undefined)
    mocks.invalidate.mockResolvedValue(undefined)
    mocks.invalidateAuthStore.mockResolvedValue(undefined)
  })

  it('loads the profile with role and company relations using liveMode off', async () => {
    const { result } = renderHook(() => useOwnProfile(), { wrapper: createWrapper() })

    await waitFor(() => {
      expect(result.current.isLoaded).toBe(true)
    })
    expect(mocks.useOne).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'profiles',
        id: 'u1',
        liveMode: 'off',
        meta: { select: '*, roles(name), companies(name, color_motif)' },
      }),
    )
    expect(result.current.email).toBe('admin@example.com')
    expect(result.current.canEditCompany).toBe(false)
  })

  it('saves display_name for non-Super Admin without calling updateOwnEmail when email is unchanged', async () => {
    const { result } = renderHook(() => useOwnProfile(), { wrapper: createWrapper() })
    await waitFor(() => {
      expect(result.current.isLoaded).toBe(true)
    })

    let saveResult: Awaited<ReturnType<typeof result.current.save>> | undefined
    await act(async () => {
      saveResult = await result.current.save({
        email: 'ADMIN@example.com',
        displayName: '  Ops Lead  ',
        companyId: 'co2',
      })
    })

    expect(saveResult).toEqual({ profileSaved: true, emailRequested: false })
    expect(mocks.updateOwnDisplayName).toHaveBeenCalledWith(
      { tag: 'client' },
      { id: 'u1', displayName: '  Ops Lead  ' },
    )
    expect(mocks.updateUserProfile).not.toHaveBeenCalled()
    expect(mocks.updateOwnEmail).not.toHaveBeenCalled()
    expect(mocks.clearIdentityCache).toHaveBeenCalledTimes(1)
    expect(mocks.invalidateAuthStore).toHaveBeenCalledTimes(1)
    expect(mocks.invalidate).toHaveBeenCalledWith({
      resource: 'profiles',
      invalidates: ['detail', 'list'],
    })
  })

  it('uses updateUserProfile for Super Admin when changing company or nickname', async () => {
    mocks.useGetIdentity.mockReturnValue({
      data: { id: 'u1', email: 'super@example.com', roleId: SUPER_ADMIN_ROLE_ID },
    })
    mocks.useOne.mockReturnValue({
      result: { ...baseProfile, role_id: SUPER_ADMIN_ROLE_ID, roles: { name: 'Super Admin' } },
    })
    mocks.fetchAuthUserEmail.mockResolvedValue({
      email: 'super@example.com',
      pendingEmail: null,
    })

    const { result } = renderHook(() => useOwnProfile(), { wrapper: createWrapper() })
    await waitFor(() => {
      expect(result.current.isLoaded).toBe(true)
    })
    expect(result.current.canEditCompany).toBe(true)

    let saveResult: Awaited<ReturnType<typeof result.current.save>> | undefined
    await act(async () => {
      saveResult = await result.current.save({
        email: 'super@example.com',
        displayName: 'Local Admin',
        companyId: 'co2',
      })
    })

    expect(saveResult).toEqual({ profileSaved: true, emailRequested: false })
    expect(mocks.updateUserProfile).toHaveBeenCalledWith(
      { tag: 'client' },
      {
        id: 'u1',
        displayName: 'Local Admin',
        roleId: SUPER_ADMIN_ROLE_ID,
        companyId: 'co2',
      },
    )
    expect(mocks.updateOwnDisplayName).not.toHaveBeenCalled()
  })

  it('requests email confirmation when email changes and skips profile write when profile is unchanged', async () => {
    const { result } = renderHook(() => useOwnProfile(), { wrapper: createWrapper() })
    await waitFor(() => {
      expect(result.current.isLoaded).toBe(true)
    })

    let saveResult: Awaited<ReturnType<typeof result.current.save>> | undefined
    await act(async () => {
      saveResult = await result.current.save({
        email: 'new@example.com',
        displayName: 'Local Admin',
        companyId: 'co1',
      })
    })

    expect(saveResult).toEqual({ profileSaved: false, emailRequested: true })
    expect(mocks.updateOwnEmail).toHaveBeenCalledWith(
      { tag: 'client' },
      'new@example.com',
      `${window.location.origin}/profile`,
    )
    expect(mocks.updateOwnDisplayName).not.toHaveBeenCalled()
    expect(mocks.clearIdentityCache).toHaveBeenCalledTimes(1)
  })

  it('returns false/false without network calls when nothing changed', async () => {
    const { result } = renderHook(() => useOwnProfile(), { wrapper: createWrapper() })
    await waitFor(() => {
      expect(result.current.isLoaded).toBe(true)
    })

    let saveResult: Awaited<ReturnType<typeof result.current.save>> | undefined
    await act(async () => {
      saveResult = await result.current.save({
        email: 'admin@example.com',
        displayName: 'Local Admin',
        companyId: 'co1',
      })
    })

    expect(saveResult).toEqual({ profileSaved: false, emailRequested: false })
    expect(mocks.updateOwnDisplayName).not.toHaveBeenCalled()
    expect(mocks.updateOwnEmail).not.toHaveBeenCalled()
  })
})
```

### 17b. Create `src/features/profile/components/ProfileOverviewCard.tsx` (new file, in full)

```tsx
import { Avatar, Divider, Flex, Skeleton, Tag, Typography, theme } from 'antd'
import { SUPER_ADMIN_ROLE_ID } from '@/shared/auth/roles'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { Card } from '@/shared/ui/Card'
import type { UserRow } from '@/types/db'

interface Props {
  isLoaded: boolean
  profile: UserRow | undefined
  email: string
  timeZone: string
}

function TimestampStat({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <Flex vertical gap={2}>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {label}
      </Typography.Text>
      <Typography.Text style={{ fontSize: 13 }} data-testid={testId}>
        {value}
      </Typography.Text>
    </Flex>
  )
}

/** Top summary card showing the signed-in user's identity, role, company, and audit timestamps. */
export function ProfileOverviewCard({ isLoaded, profile, email, timeZone }: Props) {
  const { token } = theme.useToken()

  if (!isLoaded || !profile) {
    return (
      <Card>
        <Skeleton active avatar paragraph={{ rows: 1 }} data-testid="profile-overview-loading" />
      </Card>
    )
  }

  const trimmedName = profile.display_name.trim()
  const heading = trimmedName === '' ? email : trimmedName
  const showSubtitleEmail = trimmedName !== '' && email !== ''

  return (
    <Card>
      <Flex justify="space-between" align="center" wrap gap={16}>
        <Flex align="center" gap={16} style={{ minWidth: 0, flex: '1 1 280px' }}>
          <Avatar size={48} style={{ backgroundColor: token.colorFillSecondary, flexShrink: 0 }}>
            <span aria-hidden="true">🦊</span>
          </Avatar>
          <Flex vertical gap={4} style={{ minWidth: 0 }}>
            <Flex align="center" wrap gap={8}>
              <Typography.Title
                level={4}
                style={{ margin: 0, overflowWrap: 'anywhere' }}
                data-testid="profile-overview-name"
              >
                {heading}
              </Typography.Title>
              <Tag
                color={profile.role_id === SUPER_ADMIN_ROLE_ID ? 'red' : 'default'}
                style={{ marginInlineEnd: 0 }}
                data-testid="profile-role"
              >
                {profile.role_id === null ? 'No role' : (profile.roles?.name ?? 'Unknown')}
              </Tag>
              <span data-testid="profile-company">
                {profile.companies ? (
                  <CompanyTag company={profile.companies} style={{ marginInlineEnd: 0 }} />
                ) : (
                  <Tag style={{ marginInlineEnd: 0 }}>No company</Tag>
                )}
              </span>
            </Flex>
            {showSubtitleEmail ? (
              <Typography.Text
                type="secondary"
                style={{ overflowWrap: 'anywhere' }}
                data-testid="profile-overview-email"
              >
                {email}
              </Typography.Text>
            ) : null}
          </Flex>
        </Flex>

        <Flex
          align="center"
          wrap
          gap={16}
          style={{
            padding: '8px 14px',
            borderRadius: token.borderRadiusLG,
            background: token.colorFillAlter,
            border: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <TimestampStat
            label="Created at"
            value={formatSchedule(profile.created_at, timeZone)}
            testId="profile-created-at"
          />
          <Divider type="vertical" style={{ height: 28, margin: 0 }} />
          <TimestampStat
            label="Updated at"
            value={formatSchedule(profile.updated_at, timeZone)}
            testId="profile-updated-at"
          />
        </Flex>
      </Flex>
    </Card>
  )
}
```

### 17c. Create `src/features/profile/components/ProfileOverviewCard.test.tsx` (new file, in full)

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProfileOverviewCard } from '@/features/profile/components/ProfileOverviewCard'
import { ADMIN_ROLE_ID, SUPER_ADMIN_ROLE_ID } from '@/shared/auth/roles'
import type { UserRow } from '@/types/db'

const baseProfile: UserRow = {
  id: 'u1',
  display_name: 'Local Admin',
  role_id: ADMIN_ROLE_ID,
  company_id: 'co1',
  preferred_time_zone: 'UTC',
  preferred_theme: 'auto',
  created_at: '2026-12-01T10:00:00+00:00',
  updated_at: '2026-12-02T14:30:00+00:00',
  roles: { name: 'Admin' },
  companies: { name: 'The Tidy Team', color_motif: 'rose' },
}

describe('ProfileOverviewCard', () => {
  it('shows a loading skeleton until loaded', () => {
    render(
      <ProfileOverviewCard
        isLoaded={false}
        profile={undefined}
        email=""
        timeZone="UTC"
      />,
    )
    expect(screen.getByTestId('profile-overview-loading')).toBeInTheDocument()
  })

  it('shows nickname, email, role tag, company tag, and formatted timestamps', () => {
    render(
      <ProfileOverviewCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        timeZone="UTC"
      />,
    )

    expect(screen.getByTestId('profile-overview-name')).toHaveTextContent('Local Admin')
    expect(screen.getByTestId('profile-overview-email')).toHaveTextContent('admin@example.com')
    expect(screen.getByTestId('profile-role')).toHaveTextContent('Admin')
    expect(screen.getByTestId('profile-company')).toHaveTextContent('The Tidy Team')
    expect(screen.getByTestId('profile-created-at')).toHaveTextContent('Tue 1 Dec 2026, 10:00 AM')
    expect(screen.getByTestId('profile-updated-at')).toHaveTextContent('Wed 2 Dec 2026, 2:30 PM')
  })

  it('falls back to email as heading and shows No company / Super Admin tag when applicable', () => {
    render(
      <ProfileOverviewCard
        isLoaded
        profile={{
          ...baseProfile,
          display_name: '',
          role_id: SUPER_ADMIN_ROLE_ID,
          company_id: null,
          roles: { name: 'Super Admin' },
          companies: null,
        }}
        email="super@example.com"
        timeZone="UTC"
      />,
    )

    expect(screen.getByTestId('profile-overview-name')).toHaveTextContent('super@example.com')
    expect(screen.queryByTestId('profile-overview-email')).not.toBeInTheDocument()
    expect(screen.getByTestId('profile-role')).toHaveTextContent('Super Admin')
    expect(screen.getByTestId('profile-company')).toHaveTextContent('No company')
  })
})
```

### 18. Create `src/features/profile/components/ProfileBasicInfoCard.tsx` (new file, in full)

```tsx
import { useEffect, useId } from 'react'
import { useSelect } from '@refinedev/antd'
import { Button, Form, Input, Select, Skeleton, Typography, message } from 'antd'
import type { SaveOwnProfileInput, SaveOwnProfileResult } from '@/features/profile/hooks/useOwnProfile'
import { Card } from '@/shared/ui/Card'
import type { Company, UserRow } from '@/types/db'

interface Props {
  isLoaded: boolean
  profile: UserRow | undefined
  email: string
  pendingEmail: string | null
  canEditCompany: boolean
  isSaving: boolean
  onSave: (input: SaveOwnProfileInput) => Promise<SaveOwnProfileResult>
}

interface FormValues {
  email: string
  display_name?: string
  company_id?: string | null
}

/** Form card for updating the signed-in user's Email, Nickname, and (for Super Admins) Company. */
export function ProfileBasicInfoCard({
  isLoaded,
  profile,
  email,
  pendingEmail,
  canEditCompany,
  isSaving,
  onSave,
}: Props) {
  const headingId = useId()
  const [form] = Form.useForm<FormValues>()

  const { selectProps: companySelectProps } = useSelect<Company>({
    resource: 'companies',
    optionLabel: 'name',
    optionValue: 'id',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
    queryOptions: { enabled: canEditCompany },
  })

  useEffect(() => {
    if (!isLoaded || !profile) return
    form.setFieldsValue({
      email,
      display_name: profile.display_name,
      company_id: profile.company_id,
    })
  }, [isLoaded, email, profile, form])

  async function onFinish(values: FormValues) {
    try {
      const result = await onSave({
        email: values.email,
        displayName: values.display_name ?? '',
        companyId: values.company_id ?? null,
      })
      if (result.profileSaved && result.emailRequested) {
        void message.success('Profile saved. Check your email to confirm the new address.')
      } else if (result.profileSaved) {
        void message.success('Profile saved')
      } else if (result.emailRequested) {
        void message.success('Confirmation email sent. Check your email to confirm the new address.')
      } else {
        void message.info('No changes to save')
      }
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Update failed')
    }
  }

  return (
    <Card title={<span id={headingId}>Basic information</span>}>
      {isLoaded && profile ? (
        <Form
          form={form}
          layout="vertical"
          aria-labelledby={headingId}
          validateTrigger={['onBlur', 'onSubmit']}
          initialValues={{
            email,
            display_name: profile.display_name,
            company_id: profile.company_id,
          }}
          onFinish={(values: FormValues) => {
            void onFinish(values)
          }}
        >
          <Form.Item
            label="Email"
            name="email"
            rules={[
              { required: true, whitespace: true, message: 'Email is required' },
              { type: 'email', message: 'Enter a valid email address' },
            ]}
            extra={
              pendingEmail
                ? `Pending confirmation for ${pendingEmail}. Check your email to confirm.`
                : undefined
            }
          >
            <Input
              type="email"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </Form.Item>

          <Form.Item
            label="Nickname"
            name="display_name"
            rules={[{ max: 100, message: 'Keep it under 100 characters' }]}
            extra="Display name shown in the top bar and user lists."
          >
            <Input
              placeholder="Your nickname"
              autoComplete="nickname"
              maxLength={100}
              showCount
            />
          </Form.Item>

          {canEditCompany ? (
            <Form.Item
              label="Company"
              name="company_id"
              normalize={(value: string | undefined) => value ?? null}
            >
              <Select {...companySelectProps} allowClear placeholder="None" />
            </Form.Item>
          ) : (
            <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
              Your role and company are managed by a Super Admin on the Users page.
            </Typography.Paragraph>
          )}

          <Form.Item style={{ marginBottom: 0 }}>
            <Button type="primary" htmlType="submit" loading={isSaving}>
              Save changes
            </Button>
          </Form.Item>
        </Form>
      ) : (
        <Skeleton active paragraph={{ rows: 4 }} data-testid="profile-basic-loading" />
      )}
    </Card>
  )
}
```

### 19. Create `src/features/profile/components/ProfileBasicInfoCard.test.tsx` (new file, in full)

```tsx
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProfileBasicInfoCard } from '@/features/profile/components/ProfileBasicInfoCard'
import { ADMIN_ROLE_ID, SUPER_ADMIN_ROLE_ID } from '@/shared/auth/roles'
import type { UserRow } from '@/types/db'

const mocks = vi.hoisted(() => ({
  onSave: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
  messageInfo: vi.fn(),
}))

vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({
    selectProps: {
      options: [
        { label: 'Maids in Pink', value: 'co2' },
        { label: 'The Tidy Team', value: 'co1' },
      ],
    },
  }),
}))

vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>()
  return {
    ...actual,
    message: {
      success: mocks.messageSuccess,
      error: mocks.messageError,
      info: mocks.messageInfo,
    },
  }
})

const baseProfile: UserRow = {
  id: 'u1',
  display_name: 'Local Admin',
  role_id: ADMIN_ROLE_ID,
  company_id: 'co1',
  preferred_time_zone: 'UTC',
  preferred_theme: 'auto',
  created_at: '2026-12-01T10:00:00+00:00',
  updated_at: '2026-12-02T14:30:00+00:00',
  roles: { name: 'Admin' },
  companies: { name: 'The Tidy Team', color_motif: 'rose' },
}

function dropdown() {
  const el = document.querySelector<HTMLElement>(
    '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
  )
  if (!el) throw new Error('dropdown not open')
  return el
}

describe('ProfileBasicInfoCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.onSave.mockResolvedValue({ profileSaved: true, emailRequested: false })
  })

  it('shows a loading skeleton until the profile is loaded', () => {
    render(
      <ProfileBasicInfoCard
        isLoaded={false}
        profile={undefined}
        email=""
        pendingEmail={null}
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )
    expect(screen.getByTestId('profile-basic-loading')).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })

  it('prefills Email and Nickname and shows the admin-managed notice for non-Super Admins', () => {
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        pendingEmail={null}
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    expect(screen.getByRole('form', { name: 'Basic information' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveValue('admin@example.com')
    expect(screen.getByLabelText('Nickname')).toHaveValue('Local Admin')
    expect(screen.queryByRole('combobox', { name: 'Company' })).not.toBeInTheDocument()
    expect(
      screen.getByText('Your role and company are managed by a Super Admin on the Users page.'),
    ).toBeInTheDocument()
  })

  it('shows pending email confirmation notice when pendingEmail is set', () => {
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        pendingEmail="pending@example.com"
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    expect(
      screen.getByText('Pending confirmation for pending@example.com. Check your email to confirm.'),
    ).toBeInTheDocument()
  })

  it('saves an updated nickname and shows a success message', async () => {
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        pendingEmail={null}
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    const nickname = screen.getByLabelText('Nickname')
    await userEvent.clear(nickname)
    await userEvent.type(nickname, 'Ops Lead')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mocks.onSave).toHaveBeenCalledWith({
        email: 'admin@example.com',
        displayName: 'Ops Lead',
        companyId: 'co1',
      })
    })
    expect(mocks.messageSuccess).toHaveBeenCalledWith('Profile saved')
  })

  it('shows the confirmation email message when an email change is requested', async () => {
    mocks.onSave.mockResolvedValue({ profileSaved: false, emailRequested: true })
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        pendingEmail={null}
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    const emailInput = screen.getByLabelText('Email')
    await userEvent.clear(emailInput)
    await userEvent.type(emailInput, 'new@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mocks.onSave).toHaveBeenCalledWith({
        email: 'new@example.com',
        displayName: 'Local Admin',
        companyId: 'co1',
      })
    })
    expect(mocks.messageSuccess).toHaveBeenCalledWith(
      'Confirmation email sent. Check your email to confirm the new address.',
    )
  })

  it('lets a Super Admin change or clear their own Company', async () => {
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={{
          ...baseProfile,
          role_id: SUPER_ADMIN_ROLE_ID,
          roles: { name: 'Super Admin' },
        }}
        email="super@example.com"
        pendingEmail={null}
        canEditCompany
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(within(dropdown()).getByText('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mocks.onSave).toHaveBeenCalledWith({
        email: 'super@example.com',
        displayName: 'Local Admin',
        companyId: 'co2',
      })
    })

    const clear = document.querySelector('.ant-select-clear')
    if (!clear) throw new Error('clear button not found')
    fireEvent.mouseDown(clear)
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mocks.onSave).toHaveBeenCalledWith({
        email: 'super@example.com',
        displayName: 'Local Admin',
        companyId: null,
      })
    })
  })

  it('rejects invalid email and surfaces save errors', async () => {
    mocks.onSave.mockRejectedValue(new Error('Update rejected'))
    render(
      <ProfileBasicInfoCard
        isLoaded
        profile={baseProfile}
        email="admin@example.com"
        pendingEmail={null}
        canEditCompany={false}
        isSaving={false}
        onSave={mocks.onSave}
      />,
    )

    const emailInput = screen.getByLabelText('Email')
    await userEvent.clear(emailInput)
    await userEvent.type(emailInput, 'not-an-email')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    expect(mocks.onSave).not.toHaveBeenCalled()

    await userEvent.clear(emailInput)
    await userEvent.type(emailInput, 'valid@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mocks.messageError).toHaveBeenCalledWith('Update rejected')
    })
  })
})
```

### 19b. Create `src/features/profile/components/ProfilePasswordCard.tsx` (new file, in full)

```tsx
import { useId, useState } from 'react'
import { Button, Form, Input, message } from 'antd'
import { updateOwnPassword } from '@/features/profile/api/updateOwnPassword'
import { supabase } from '@/shared/supabase'
import { Card } from '@/shared/ui/Card'

interface PasswordFormValues {
  current_password: string
  new_password: string
  confirm_password: string
}

/** Lets the signed-in user change their password after confirming their current password. */
export function ProfilePasswordCard() {
  const headingId = useId()
  const [form] = Form.useForm<PasswordFormValues>()
  const [isSaving, setIsSaving] = useState(false)

  async function onFinish(values: PasswordFormValues) {
    setIsSaving(true)
    try {
      await updateOwnPassword(supabase, {
        currentPassword: values.current_password,
        newPassword: values.new_password,
      })
      form.resetFields()
      void message.success('Password updated')
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Password update failed')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Card title={<span id={headingId}>Change password</span>}>
      <Form
        form={form}
        layout="vertical"
        aria-labelledby={headingId}
        validateTrigger={['onBlur', 'onSubmit']}
        onFinish={(values: PasswordFormValues) => {
          void onFinish(values)
        }}
      >
        <Form.Item
          label="Current password"
          name="current_password"
          rules={[{ required: true, message: 'Current password is required' }]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          label="New password"
          name="new_password"
          dependencies={['current_password']}
          extra="At least 8 characters, different from your current password."
          rules={[
            { required: true, message: 'New password is required' },
            { min: 8, message: 'Password must be at least 8 characters' },
            ({ getFieldValue }) => ({
              validator(_, value: string | undefined) {
                const current = getFieldValue('current_password') as string | undefined
                if (!value || current !== value) return Promise.resolve()
                return Promise.reject(
                  new Error('New password must be different from current password'),
                )
              },
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          label="Confirm new password"
          name="confirm_password"
          dependencies={['new_password']}
          rules={[
            { required: true, message: 'Please confirm your new password' },
            ({ getFieldValue }) => ({
              validator(_, value: string | undefined) {
                const next = getFieldValue('new_password') as string | undefined
                if (!value || next === value) return Promise.resolve()
                return Promise.reject(new Error('Passwords do not match'))
              },
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item style={{ marginBottom: 0 }}>
          <Button type="primary" htmlType="submit" loading={isSaving}>
            Update password
          </Button>
        </Form.Item>
      </Form>
    </Card>
  )
}
```

### 19c. Create `src/features/profile/components/ProfilePasswordCard.test.tsx` (new file, in full)

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProfilePasswordCard } from '@/features/profile/components/ProfilePasswordCard'

const mocks = vi.hoisted(() => ({
  updateOwnPassword: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/features/profile/api/updateOwnPassword', () => ({
  updateOwnPassword: (...args: unknown[]) => mocks.updateOwnPassword(...args) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>()
  return {
    ...actual,
    message: {
      success: mocks.messageSuccess,
      error: mocks.messageError,
    },
  }
})

describe('ProfilePasswordCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.updateOwnPassword.mockResolvedValue(undefined)
  })

  it('validates minimum length, difference from current, and confirmation match', async () => {
    render(<ProfilePasswordCard />)

    expect(screen.getByRole('form', { name: 'Change password' })).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Current password'), 'same-password-1')
    await userEvent.type(screen.getByLabelText('New password'), 'short')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'different')
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }))

    expect(await screen.findByText('Password must be at least 8 characters')).toBeInTheDocument()
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument()
    expect(mocks.updateOwnPassword).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText('New password'))
    await userEvent.type(screen.getByLabelText('New password'), 'same-password-1')
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }))

    expect(
      await screen.findByText('New password must be different from current password'),
    ).toBeInTheDocument()
    expect(mocks.updateOwnPassword).not.toHaveBeenCalled()
  })

  it('updates password, resets fields, and shows a success message', async () => {
    render(<ProfilePasswordCard />)

    await userEvent.type(screen.getByLabelText('Current password'), 'old-password-123')
    await userEvent.type(screen.getByLabelText('New password'), 'new-password-456')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'new-password-456')
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }))

    await waitFor(() => {
      expect(mocks.updateOwnPassword).toHaveBeenCalledWith(
        { tag: 'client' },
        { currentPassword: 'old-password-123', newPassword: 'new-password-456' },
      )
    })
    expect(mocks.messageSuccess).toHaveBeenCalledWith('Password updated')
    expect(screen.getByLabelText('Current password')).toHaveValue('')
    expect(screen.getByLabelText('New password')).toHaveValue('')
    expect(screen.getByLabelText('Confirm new password')).toHaveValue('')
  })

  it('shows the error message when password update fails', async () => {
    mocks.updateOwnPassword.mockRejectedValue(new Error('Current password is incorrect'))
    render(<ProfilePasswordCard />)

    await userEvent.type(screen.getByLabelText('Current password'), 'wrong-password-1')
    await userEvent.type(screen.getByLabelText('New password'), 'new-password-456')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'new-password-456')
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }))

    await waitFor(() => {
      expect(mocks.messageError).toHaveBeenCalledWith('Current password is incorrect')
    })
  })
})
```

### 20. Edit `src/features/profile/pages/ProfileShow.tsx`

Find:

```tsx
import { Divider, Flex, Skeleton, Typography } from 'antd'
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
      <Card title="Display preferences" style={{ maxWidth: 680 }}>
        {isLoaded ? (
          <Flex vertical gap={20}>
            <TimeZonePicker value={timeZone} saving={isSaving} onChange={save} />
            <Divider style={{ margin: 0 }} />
            <ThemePicker value={theme.preference} saving={theme.isSaving} onChange={theme.save} />
          </Flex>
        ) : (
          <Flex vertical gap={20} data-testid="profile-loading">
            <Skeleton.Input active style={{ width: 280 }} />
            <Skeleton.Input active style={{ width: 200 }} />
          </Flex>
        )}
      </Card>
    </>
  )
}
```

Replace with:

```tsx
import { Col, Divider, Flex, Row, Skeleton, Typography } from 'antd'
import { ProfileBasicInfoCard } from '@/features/profile/components/ProfileBasicInfoCard'
import { ProfileOverviewCard } from '@/features/profile/components/ProfileOverviewCard'
import { ProfilePasswordCard } from '@/features/profile/components/ProfilePasswordCard'
import { useOwnProfile } from '@/features/profile/hooks/useOwnProfile'
import { Card } from '@/shared/ui/Card'
import { ThemePicker } from '@/shared/theme/ThemePicker'
import { usePreferredTheme } from '@/shared/theme/usePreferredTheme'
import { TimeZonePicker } from '@/shared/time-zone/TimeZonePicker'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

export function ProfileShow() {
  const { timeZone, isLoaded, save, isSaving } = usePreferredTimeZone()
  const theme = usePreferredTheme()
  const ownProfile = useOwnProfile()

  return (
    <>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Profile
      </Typography.Title>
      <Flex vertical gap={16} style={{ maxWidth: 1120 }}>
        <ProfileOverviewCard
          isLoaded={ownProfile.isLoaded}
          profile={ownProfile.profile}
          email={ownProfile.email}
          timeZone={timeZone}
        />
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={13} style={{ minWidth: 0 }}>
            <Flex vertical gap={16}>
              <ProfileBasicInfoCard
                isLoaded={ownProfile.isLoaded}
                profile={ownProfile.profile}
                email={ownProfile.email}
                pendingEmail={ownProfile.pendingEmail}
                canEditCompany={ownProfile.canEditCompany}
                isSaving={ownProfile.isSaving}
                onSave={ownProfile.save}
              />
              <Card title="Display preferences">
                {isLoaded ? (
                  <Flex vertical gap={20}>
                    <TimeZonePicker value={timeZone} saving={isSaving} onChange={save} />
                    <Divider style={{ margin: 0 }} />
                    <ThemePicker
                      value={theme.preference}
                      saving={theme.isSaving}
                      onChange={theme.save}
                    />
                  </Flex>
                ) : (
                  <Flex vertical gap={20} data-testid="profile-loading">
                    <Skeleton.Input active style={{ width: 280 }} />
                    <Skeleton.Input active style={{ width: 200 }} />
                  </Flex>
                )}
              </Card>
            </Flex>
          </Col>
          <Col xs={24} lg={11} style={{ minWidth: 0 }}>
            <ProfilePasswordCard />
          </Col>
        </Row>
      </Flex>
    </>
  )
}
```

### 21. Edit `src/features/profile/pages/ProfileShow.test.tsx`

Find:

```tsx
vi.mock('@/shared/theme/usePreferredTheme', () => ({
  usePreferredTheme: () => ({ ...themeState, isLoaded: state.isLoaded, save: saveTheme }),
}))
```

Replace with:

```tsx
vi.mock('@/shared/theme/usePreferredTheme', () => ({
  usePreferredTheme: () => ({ ...themeState, isLoaded: state.isLoaded, save: saveTheme }),
}))
vi.mock('@/features/profile/hooks/useOwnProfile', () => ({
  useOwnProfile: () => ({
    isLoaded: true,
    profile: undefined,
    email: 'user@example.com',
    pendingEmail: null,
    canEditCompany: false,
    isSaving: false,
    save: vi.fn(),
  }),
}))
vi.mock('@/features/profile/components/ProfileOverviewCard', () => ({
  ProfileOverviewCard: ({ timeZone }: { timeZone: string }) => (
    <div data-testid="profile-overview-card">Overview ({timeZone})</div>
  ),
}))
vi.mock('@/features/profile/components/ProfileBasicInfoCard', () => ({
  ProfileBasicInfoCard: () => <div data-testid="profile-basic-info">Basic info</div>,
}))
vi.mock('@/features/profile/components/ProfilePasswordCard', () => ({
  ProfilePasswordCard: () => <div data-testid="profile-password-card">Change password</div>,
}))
```

Find:

```tsx
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByText('Display preferences')).toBeInTheDocument()
    expect(screen.getByText('UTC')).toBeInTheDocument()
```

Replace with:

```tsx
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByTestId('profile-overview-card')).toHaveTextContent('Overview (UTC)')
    expect(screen.getByTestId('profile-basic-info')).toBeInTheDocument()
    expect(screen.getByTestId('profile-password-card')).toBeInTheDocument()
    expect(screen.getByText('Display preferences')).toBeInTheDocument()
    expect(screen.getByText('UTC')).toBeInTheDocument()
```

### 22. Edit `AGENTS.md` and `docs-site/src/content/docs/getting-started/profile-and-preferences.md`

Edit `AGENTS.md`:

Find:

```
    auth/                      role ids and role checks (roles.ts), used by the access control provider and pages
```

Replace with:

```
    auth/                      role ids and role checks (roles.ts), identity cache, useUserCompany, updateUserProfile
```

Edit `docs-site/src/content/docs/getting-started/profile-and-preferences.md`:

Find:

```markdown
![Profile display preferences](../../../assets/screenshots/05-profile-preferences.png)

## Time zone (`Show times in`)
```

Replace with:

```markdown
![Profile display preferences](../../../assets/screenshots/05-profile-preferences.png)

## Account overview

The summary card at the top of **Profile** displays your avatar, nickname, email, assigned **Role** and **Company** (managed by a Super Admin on **Users**), and read-only **Created at** and **Updated at** timestamps formatted in your preferred time zone.

## Basic information

Under **Basic information**, you can update your account details:

- **Email:** Update your email address. Supabase sends confirmation links to verify the change before your sign-in email updates.
- **Nickname:** Set the display name shown in the top-right header and on the **Users** list.
- **Company:** Super Admins can also update their own assigned company here.

## Change password

Under **Change password**, enter your **Current password**, a **New password** (at least 8 characters), and **Confirm new password**, then click **Update password**.

## Time zone (`Show times in`)
```

### 23. Gates for Phase 3

**Gate**: `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm format:check`
**Expect**: all pass; new test files (`fetchAuthUserEmail.test.ts`, `updateOwnDisplayName.test.ts`, `updateOwnEmail.test.ts`, `updateOwnPassword.test.ts`, `useOwnProfile.test.tsx`, `ProfileOverviewCard.test.tsx`, `ProfileBasicInfoCard.test.tsx`, `ProfilePasswordCard.test.tsx`) and updated `ProfileShow.test.tsx` all pass without needing `.env.local`. If Prettier names a file you touched, run `pnpm exec prettier --write <that file>` and re-run.

**Gate (manual, needs `pnpm db:start` and `pnpm dev`)**:
1. Sign in as `user@example.com` (`user-password-123`) and click the name at top right to open `/profile`.
   **Expect**: At desktop width, the **Account overview** card spans the top (`Local User`, `user@example.com`, `User` role tag, `No company` pill, and `Created at` / `Updated at` timestamps), with **Basic information** + **Display preferences** in the left column and **Change password** in the right column. On narrow/mobile widths, all cards stack cleanly without horizontal overflow.
2. In **Basic information**, change `Nickname` to `Updated User` and click `Save changes`.
   **Expect**: `"Profile saved"` toast appears, the top-right header and the **Account overview** heading update immediately to `Updated User`, and `Updated at` advances. Restore `Nickname` to `Local User`.
3. Change `Email` to `user-new@example.com` and click `Save changes`.
   **Expect**: `"Confirmation email sent..."` toast appears, a `"Pending confirmation for user-new@example.com..."` note shows under `Email`, and Mailpit (`http://127.0.0.1:54324`) receives the email-change confirmation message(s).
4. Under **Change password**, enter a wrong current password and click `Update password`: `"Current password is incorrect"` error appears. Enter `user-password-123`, a new 8+ character password, and confirm it: `"Password updated"` toast appears and the fields reset. Sign out and sign back in with the new password, then change it back to `user-password-123`.
5. Sign in as `superadmin@example.com` (`superadmin-password-123`) and open `/profile`.
   **Expect**: **Basic information** includes a searchable `Company` dropdown while `Role` (`Super Admin`) remains read-only in **Account overview**. Selecting a company and clicking `Save changes` saves, updates the company pill in **Account overview**, and advances `Updated at`. (Restore `Company` to `None` afterwards.)

**Gate**: `pnpm test:all`
**Expect**: all pass (lint, typecheck, vitest, pgTAP, Deno, Playwright).

**Commit 3** (stage explicit paths):

```bash
git add src/features/profile AGENTS.md docs-site/src/content/docs/getting-started/profile-and-preferences.md
git commit -m "feat(web): show and edit basic profile info and password on profile page" -m "Adds Basic information and Change password cards on /profile with Email confirmation, Nickname, Company (Super Admin only), Role, timestamps, and verified password updates." -m "Refs: T3C-F126" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

## Rollback

- Before merging: delete the branch (`git checkout main && git branch -D feat/T3C-F126-Profile-Basic-Info`) and run `pnpm db:reset`.
- After merging: revert the three commits (`git revert <commit 3> <commit 2> <commit 1>`) and add a follow-up migration dropping `profiles_set_updated_at`, `profiles_display_name_length`, and `profiles.updated_at` if a schema rollback is required.

## Conventional commits

Branch: `feat/T3C-F126-Profile-Basic-Info`

1. `feat(db): add updated_at and display name limit to profiles` — `supabase/migrations/0102_profiles_updated_at_and_display_name_check.sql`, `supabase/config.jsonc`, `supabase/tests/database/profile_updated_at.test.sql`, `src/types/database.types.ts`. Footer `Refs: T3C-F126`.
2. `refactor(web): move identity cache and admin profile update to shared` — `src/shared/auth/identityCache*`, `src/shared/auth/updateUserProfile*`, `src/app/providers/authProvider.ts`, `src/features/users/`. Footer `Refs: T3C-F126`.
3. `feat(web): show and edit basic profile info and password on profile page` — `src/features/profile/`, `AGENTS.md`, `docs-site/src/content/docs/getting-started/profile-and-preferences.md`. Footer `Refs: T3C-F126`.
4. (when asked) `docs(plans): add T3C-F126 profile basic information plan` — `.agents/plans/T3C-F126-Profile-Basic-Info.md`.

Each commit ends with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

PR title: `feat(web): show and edit basic profile info and password on profile page`
