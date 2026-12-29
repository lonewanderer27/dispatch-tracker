# T3C-NNN Use `app_permissions` as the single source of truth for permissions

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Permission checks are split across `public.app_permissions` (used by most Postgres RLS policies and RPCs) and hardcoded role UUIDs / resource lists in both Postgres (`is_admin()`, `is_super_admin()`) and the web app (`src/shared/auth/roles.ts`, `accessControlProvider.ts`, `useOwnProfile.ts`).
- Because `accessControlProvider.ts` duplicates permissions with hardcoded `Set`s instead of reading `app_permissions`, it has already drifted from the database:
  - `companies` and `cleaning_feedbacks` are missing from `ADMIN_WRITE_ONLY`, so a `User` sees enabled write controls that Postgres rejects.
  - `invoices` has `delete = false` for all roles in `app_permissions` (`0078_invoices_billing.sql`), yet `accessControlProvider` returns `{ can: true }` for `delete`.
  - Other tables (`payments`, `invoice_lines`, `invoice_statuses`, `invoice_templates`, `company_billing_details`, `company_subcontractors`, `properties`, `property_types`, `cleaning_job_updates`, `invoices_updates`, `roles`, `app_permissions`) are unlisted and fall through to `{ can: true }`.
- In Postgres, `profiles_admin_select` still uses `is_admin()` (allowing Admins to `SELECT` all profiles even though `/users` is hidden from Admins) and `admin_update_profile` still uses `is_super_admin()` instead of `has_permission('profiles', 'update')`.
- Refactoring both Postgres and the web app to derive all permissions from `app_permissions` eliminates hardcoded role-ID checks, fixes the UI drift, gates `Reorder` buttons and remaining `/create` and `/edit/:id` routes consistently, and leaves `app_permissions` as the single source of truth.

## Facts (verified 2026-12-29)

1. Latest migration in `supabase/migrations/`: `0104_dashboard_rpcs.sql`. Next free number: `0105`.
2. Latest ADR in `docs/architecture/`: `0029-Dashboard-Metrics.md`. Next free number: `0030`.
3. `supabase/migrations/0001_init.sql` lines 84–95 define `profiles_select_own` (`using (id = (select auth.uid()))`), `profiles_update_own` (`using (id = (select auth.uid())) with check (id = (select auth.uid()))`), and `profiles_admin_select` (`using ((select public.is_admin()))`).
4. `supabase/migrations/0004_app_permissions.sql` lines 22–34 seed `app_permissions` for `'profiles'` as `(read=true, create=false, update=true, delete=false)` for Admin (`...0001`), User (`...0002`), and Super Admin (`...0003`); lines 37–53 define `public.is_admin()` with hardcoded role UUIDs; lines 56–77 define `public.has_permission(p_resource text, p_action text)`.
5. `supabase/migrations/0005_user_admin.sql` lines 5–18 define `public.is_super_admin()` with hardcoded Super Admin UUID `'30000000-0000-0000-0000-000000000003'`.
6. `supabase/migrations/0085_profiles_company_id.sql` lines 15–56 define the latest `public.admin_update_profile(uuid, text, uuid, uuid)` checking `if not (select public.is_super_admin())`.
7. pgTAP files calling `public.is_admin()` or `public.is_super_admin()`:
   - `supabase/tests/database/rls.test.sql` lines 50–51 and 65–72;
   - `supabase/tests/database/roles.test.sql` lines 1, 108, and 121;
   - `supabase/tests/database/rbac.test.sql` lines 1, 125, and 162 (`select plan(36);`);
   - `supabase/tests/database/no_role.test.sql` lines 31–35;
   - `supabase/tests/database/user_admin.test.sql` lines 1, 48, 69, and 78 (`select plan(24);`).
8. `src/shared/auth/roles.ts` lines 1–13 export `ADMIN_ROLE_ID`, `USER_ROLE_ID`, `SUPER_ADMIN_ROLE_ID`, `isSuperAdmin`, and `canChangeDispatchData`.
9. `src/shared/auth/identityCache.ts` lines 1–36 export `IDENTITY_TTL_MS`, `IdentityInfo`, `clearIdentityCache`, and `getCachedIdentity`. It does not import `@/shared/supabase`.
10. `src/app/providers/accessControlProvider.ts` lines 1–47 define `SUPER_ADMIN_ONLY`, `ADMIN_WRITE_ONLY`, `READ_ACTIONS`, and `accessControlProvider`. `src/app/providers/accessControlProvider.test.ts` lines 1–86 test it.
11. `src/features/profile/hooks/useOwnProfile.ts` line 8 imports `isSuperAdmin` and line 54 sets `const canEditCompany = isSuperAdmin(identity?.roleId)`. `src/features/profile/hooks/useOwnProfile.test.tsx` lines 6, 17–30, 55, 69, 133, 136, 164 test it.
12. `src/features/users/pages/UserList.tsx` line 3 imports `SUPER_ADMIN_ROLE_ID` and line 26 uses `record.role_id === SUPER_ADMIN_ROLE_ID ? 'red' : 'default'`. Line 11 already selects `'*, roles(name), companies(name, color_motif)'`.
13. `src/features/profile/components/ProfileOverviewCard.tsx` line 2 imports `SUPER_ADMIN_ROLE_ID` and line 63 uses `profile.role_id === SUPER_ADMIN_ROLE_ID ? 'red' : 'default'`. `ProfileOverviewCard.test.tsx` line 4 and `ProfileBasicInfoCard.test.tsx` line 5 import `ADMIN_ROLE_ID, SUPER_ADMIN_ROLE_ID` from `@/shared/auth/roles`.
14. `src/features/cleaning-statuses/pages/CleaningStatusList.tsx` lines 25–30 call `useTable`, `useUpdate`, `useInvalidate`, and lines 101–109 render the `Reorder` button without checking `useCan`. `CleaningStatusList.test.tsx` lines 40–43 mock `@refinedev/core`.
15. `src/features/recurring-types/pages/RecurringTypeList.tsx` lines 27–32 call `useTable`, `useUpdate`, `useInvalidate`, and lines 98–106 render the `Reorder` button without checking `useCan`. `RecurringTypeList.test.tsx` lines 40–43 mock `@refinedev/core`.
16. Feature route files without `<CanAccess>` guards on create/edit routes: `src/features/areas/routes.tsx`, `src/features/cleaners/routes.tsx` (also has `link-companies` for `CompanyCleanerCreate`), `src/features/cleaning-statuses/routes.tsx`, `src/features/cleaning-types/routes.tsx`, `src/features/clients/routes.tsx` (has existing `src/features/clients/routes.test.tsx`), `src/features/companies/routes.tsx`, `src/features/items/routes.tsx`, `src/features/recurring-types/routes.tsx`. `src/features/users/routes.tsx` guards `/users` with `action="list"` but does not guard `edit/:id` with `action="edit"`.
17. `src/features/dashboard/routes.tsx` uses resource name `'dashboard'` and `src/features/profile/routes.tsx` uses resource name `'profile'`. Neither is a table in `public.app_permissions`.

## Decisions already made (do not reopen)

- **Frontend permission fetch via `get_my_permissions()` RPC:** Postgres exposes a `security definer` SQL function `public.get_my_permissions()` returning `(resource text, "read" boolean, "create" boolean, "update" boolean, "delete" boolean)` for `auth.uid()`'s `role_id` from `public.app_permissions`. It returns 0 rows when signed out or when `role_id is null`, and continues working even if direct `SELECT` on `app_permissions` is ever restricted.
- **Drop `public.is_admin()` and `public.is_super_admin()`:** Both functions are dropped in `0105_permissions_source_of_truth.sql`. `profiles_admin_select` uses `public.has_permission('profiles', 'read')` and `admin_update_profile` uses `public.has_permission('profiles', 'update')`.
- **`profiles` in `app_permissions` represents user-management access:** Admin and User have `(read=false, create=false, update=false, delete=false)` on `'profiles'`; Super Admin has `(read=true, create=false, update=true, delete=false)`. Own-profile reads and updates (`display_name`, `preferred_time_zone`, `preferred_theme`) continue to work for every signed-in user (including no-role users) via `profiles_select_own` and `profiles_update_own`.
- **Caching:** `src/shared/auth/permissionsCache.ts` caches the loaded `Map<string, ResourcePermissions>` for `PERMISSIONS_TTL_MS` (30s, matching `IDENTITY_TTL_MS`) with the same error-clearing semantics as `identityCache.ts`, and `clearIdentityCache()` also calls `clearPermissionsCache()` so sign-in, sign-out, and profile saves invalidate both without introducing circular imports. `permissionsCache.ts` does not import `@/shared/supabase` so Vitest stays `.env.local`-free.
- **Action mapping & UI-only resources:** `accessControlProvider` maps Refine actions `'list' | 'show' | 'read' -> 'read'`, `'create' -> 'create'`, `'edit' | 'update' -> 'update'`, `'delete' -> 'delete'`, and denies unknown actions. Virtual UI resources `'dashboard'` and `'profile'` allow `'read'` actions when signed in without requiring rows in `app_permissions`. All database resources fail closed (`false`) if missing or if `identity?.roleId` is null.
- **Remove `src/shared/auth/roles.ts`:** `useOwnProfile` uses `useCan({ resource: 'profiles', action: 'edit' })`. Visual-only Super Admin `<Tag color="red">` styling in `UserList.tsx` and `ProfileOverviewCard.tsx` checks `roles?.name === 'Super Admin'`.
- **Secondary UI hardening included:** `Reorder` buttons in `CleaningStatusList` and `RecurringTypeList` are disabled when `useCan(..., action: 'edit')` is not `true` (matching Refine's disabled `<CreateButton />` / `<EditButton />` pattern). All remaining feature `/create`, `/edit/:id`, and `link-companies` routes wrap their elements in `<CanAccess>`.

### Open questions (do not block)

- None.

## Out of scope

- Building a UI screen to edit `app_permissions` or create/delete roles.
- Changing `RoleOutlet.tsx` (which checks `Boolean(identity?.roleId)` to detect newly signed-up users with no role assigned yet).
- Changing Postgres RLS policies on dispatch tables (they already use `has_permission`).

## Steps

### Phase 1 — Database migration and pgTAP tests

#### Step 0 — Backup local database before migration

**Gate**
```bash
mkdir -p /tmp/dispatch-tracker-backups && supabase db dump --local -f /tmp/dispatch-tracker-backups/pre-0105.sql
```
**Expect:** Command exits 0 and creates `/tmp/dispatch-tracker-backups/pre-0105.sql` (if the local stack is not running yet, start it with `pnpm db:start` first).

#### Step 1 — Create migration `supabase/migrations/0105_permissions_source_of_truth.sql`

Create `supabase/migrations/0105_permissions_source_of_truth.sql` with the full contents below:

```sql
-- 0105_permissions_source_of_truth: make app_permissions the single source of truth for
-- profiles administration, expose get_my_permissions() for the web client, and drop the
-- hardcoded role-ID helpers is_admin() and is_super_admin().

-- 1. Align app_permissions for 'profiles' with user-management access.
-- Own-profile read/update (display_name, preferred_time_zone, preferred_theme) continues to be
-- enforced for every signed-in user via profiles_select_own and profiles_update_own.
update public.app_permissions
set "read"   = (role_id = '30000000-0000-0000-0000-000000000003'),
    "create" = false,
    "update" = (role_id = '30000000-0000-0000-0000-000000000003'),
    "delete" = false
where resource = 'profiles';

-- 2. Replace profiles_admin_select so reading all profiles comes from app_permissions.
drop policy profiles_admin_select on public.profiles;

create policy profiles_admin_select
  on public.profiles for select to authenticated
  using ((select public.has_permission('profiles', 'read')));

-- 3. Refactor admin_update_profile to check has_permission('profiles', 'update') instead of is_super_admin().
create or replace function public.admin_update_profile(
  p_user_id      uuid,
  p_display_name text,
  p_role_id      uuid,
  p_company_id   uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := coalesce(trim(p_display_name), '');
begin
  if not (select public.has_permission('profiles', 'update')) then
    raise exception 'you do not have permission to update a user' using errcode = '42501';
  end if;

  if char_length(v_name) > 100 then
    raise exception 'display name must be 100 characters or fewer' using errcode = '22023';
  end if;

  -- A user cannot change their own role, so at least one role administrator always remains.
  if p_user_id = (select auth.uid())
     and p_role_id is distinct from (select role_id from public.profiles where id = p_user_id) then
    raise exception 'you cannot change your own role' using errcode = '22023';
  end if;

  update public.profiles
  set display_name = v_name,
      role_id = p_role_id,
      company_id = p_company_id
  where id = p_user_id;

  if not found then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
end;
$$;

-- 4. Return the caller's resource permissions from app_permissions for UI access control.
create function public.get_my_permissions()
returns table (
  resource text,
  "read"   boolean,
  "create" boolean,
  "update" boolean,
  "delete" boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select ap.resource, ap."read", ap."create", ap."update", ap."delete"
  from public.profiles p
  join public.app_permissions ap on ap.role_id = p.role_id
  where p.id = (select auth.uid())
  order by ap.resource;
$$;

revoke all on function public.get_my_permissions() from public, anon;
grant execute on function public.get_my_permissions() to authenticated;

-- 5. Drop hardcoded role-ID helpers now that no policy or function uses them.
drop function if exists public.is_admin();
drop function if exists public.is_super_admin();
```

#### Step 2 — Update existing pgTAP tests and add `get_my_permissions.test.sql`

Edit `supabase/tests/database/rls.test.sql`:
- **Find**
```sql
-- 6b: is_admin() is false for a normal user.
select is(public.is_admin(), false, 'normal users are not admins (is_admin is false)');
```
- **Replace**
```sql
-- 6b: normal user has no permission to read all profiles.
select is(public.has_permission('profiles', 'read'), false, 'normal users cannot read all profiles');
```
- **Find**
```sql
-- 12: is_admin() is not callable by anon.
set local role anon;
select throws_ok(
  'select public.is_admin()',
  '42501',
  null,
  'anon cannot call is_admin()'
);
```
- **Replace**
```sql
-- 12: has_permission() is not callable by anon.
set local role anon;
select throws_ok(
  $$select public.has_permission('profiles', 'read')$$,
  '42501',
  null,
  'anon cannot call has_permission()'
);
```

Edit `supabase/tests/database/roles.test.sql`:
- **Find**
```sql
-- pgTAP: roles table, profiles.role_id, is_admin().
```
- **Replace**
```sql
-- pgTAP: roles table, profiles.role_id, has_permission().
```
- **Find**
```sql
-- 13-14: a Super Admin is recognised and can write.
select is(public.is_admin(), true, 'is_admin() is true for a profile with the Super Admin role');
```
- **Replace**
```sql
-- 13-14: a Super Admin is recognised and can write.
select is(public.has_permission('roles', 'create'), true, 'has_permission(roles, create) is true for Super Admin');
```
- **Find**
```sql
-- 15-19: a User can read but not write.
select is(public.is_admin(), false, 'is_admin() is false for a profile with the User role');
```
- **Replace**
```sql
-- 15-19: a User can read but not write.
select is(public.has_permission('roles', 'create'), false, 'has_permission(roles, create) is false for User');
```

Edit `supabase/tests/database/rbac.test.sql`:
- **Find**
```sql
-- pgTAP: Super Admin role, app_permissions, has_permission(), is_admin() with Super Admin.
```
- **Replace**
```sql
-- pgTAP: Super Admin role, app_permissions, has_permission().
```
- **Find**
```sql
-- 16-23: an Admin writes the dispatch tables but not roles or app_permissions.
select is(public.is_admin(), true, 'is_admin() is true for an Admin');
```
- **Replace**
```sql
-- 16-23: an Admin writes the dispatch tables but not profiles, roles or app_permissions.
select is(public.has_permission('profiles', 'read'), false, 'Admin cannot read all profiles');
```
- **Find**
```sql
-- 24-32: a Super Admin is an Admin and can write roles and app_permissions.
select is(public.is_admin(), true, 'is_admin() is true for a Super Admin');
```
- **Replace**
```sql
-- 24-32: a Super Admin can read profiles and write roles and app_permissions.
select is(public.has_permission('profiles', 'read'), true, 'Super Admin can read all profiles');
```

Edit `supabase/tests/database/no_role.test.sql`:
- **Find**
```sql
-- 2-5: no permission, no admin rights.
select is(public.has_permission('clients', 'read'), false, 'no role: cannot read clients');
select is(public.has_permission('cleaning_jobs', 'read'), false, 'no role: cannot read cleaning jobs');
select is(public.is_admin(), false, 'no role: not an admin');
select is(public.is_super_admin(), false, 'no role: not a Super Admin');
```
- **Replace**
```sql
-- 2-5: no permission, no profile admin rights.
select is(public.has_permission('clients', 'read'), false, 'no role: cannot read clients');
select is(public.has_permission('cleaning_jobs', 'read'), false, 'no role: cannot read cleaning jobs');
select is(public.has_permission('profiles', 'read'), false, 'no role: cannot read all profiles');
select is(public.has_permission('profiles', 'update'), false, 'no role: cannot update users');
```

Edit `supabase/tests/database/user_admin.test.sql`:
- **Find**
```sql
-- pgTAP: is_super_admin() and admin_update_profile().
```
- **Replace**
```sql
-- pgTAP: profiles permissions in app_permissions and admin_update_profile().
```
- **Find**
```sql
select plan(24);
```
- **Replace**
```sql
select plan(27);
```
- **Find**
```sql
select is(public.is_super_admin(), false, 'is_super_admin() is false for a User');
```
- **Replace**
```sql
select is(public.has_permission('profiles', 'update'), false, 'has_permission(profiles, update) is false for a User');
```
- **Find**
```sql
select is(public.is_super_admin(), false, 'is_super_admin() is false for an Admin');
reset role;
```
- **Replace**
```sql
select is(public.has_permission('profiles', 'update'), false, 'has_permission(profiles, update) is false for an Admin');
select is(
  (select count(*) from public.profiles
     where id in ('aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000c',
                  'dddddddd-0000-0000-0000-00000000000d')),
  1::bigint,
  'an Admin sees only their own profile'
);
reset role;
```
- **Find**
```sql
-- 7-11: a Super Admin reads and updates other users.
select is(public.is_super_admin(), true, 'is_super_admin() is true for a Super Admin');
```
- **Replace**
```sql
-- 7-11: a Super Admin reads and updates other users.
select is(public.has_permission('profiles', 'update'), true, 'has_permission(profiles, update) is true for a Super Admin');
```
- **Find**
```sql
select * from finish();
rollback;
```
- **Replace**
```sql
-- 25-26: granting profiles update in app_permissions allows admin_update_profile without changing roles.
update public.app_permissions
set "update" = true
where role_id = '30000000-0000-0000-0000-000000000001'
  and resource = 'profiles';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
select lives_ok(
  $$select public.admin_update_profile('aaaaaaaa-0000-0000-0000-00000000000a', 'Granted Via Matrix', '30000000-0000-0000-0000-000000000002')$$,
  'granting profiles.update in app_permissions allows admin_update_profile'
);
select is(
  (select display_name from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
  'Granted Via Matrix',
  'admin_update_profile persisted the update'
);
reset role;

select * from finish();
rollback;
```

Create `supabase/tests/database/get_my_permissions.test.sql` with the full contents below:

```sql
-- pgTAP: get_my_permissions() returns the caller's app_permissions rows and denies anon.
-- Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values
  ('e1100000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'norole@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('e1100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'user@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('e1100000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'admin@test.local', '', '{}', '{}', now(), now(), '', '', '', ''),
  ('e1100000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'super@test.local', '', '{}', '{}', now(), now(), '', '', '', '');

update public.profiles set role_id = '30000000-0000-0000-0000-000000000002'
  where id = 'e1100000-0000-0000-0000-000000000002';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000001'
  where id = 'e1100000-0000-0000-0000-000000000003';
update public.profiles set role_id = '30000000-0000-0000-0000-000000000003'
  where id = 'e1100000-0000-0000-0000-000000000004';

-- 1: anon cannot execute get_my_permissions()
set local role anon;
select throws_ok(
  'select * from public.get_my_permissions()',
  '42501',
  null,
  'anon cannot call get_my_permissions()'
);
reset role;

-- 2: no-role user gets 0 rows
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1100000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e1100000-0000-0000-0000-000000000001', true);
select is(
  (select count(*) from public.get_my_permissions()),
  0::bigint,
  'a user with no role receives 0 rows'
);
reset role;

-- 3-4: User gets read-only dispatch rows and false for profiles
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1100000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e1100000-0000-0000-0000-000000000002', true);
select is(
  (select concat_ws(',', "read", "create", "update", "delete")
     from public.get_my_permissions() where resource = 'companies'),
  't,f,f,f',
  'User gets read-only permissions for companies'
);
select is(
  (select concat_ws(',', "read", "create", "update", "delete")
     from public.get_my_permissions() where resource = 'profiles'),
  'f,f,f,f',
  'User gets no permissions for profiles'
);
reset role;

-- 5-6: Admin gets write on companies, no delete on invoices, false on profiles
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1100000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e1100000-0000-0000-0000-000000000003', true);
select is(
  (select concat_ws(',', "read", "create", "update", "delete")
     from public.get_my_permissions() where resource = 'invoices'),
  't,t,t,f',
  'Admin cannot delete invoices'
);
select is(
  (select concat_ws(',', "read", "create", "update", "delete")
     from public.get_my_permissions() where resource = 'profiles'),
  'f,f,f,f',
  'Admin gets no admin permissions for profiles'
);
reset role;

-- 7: Super Admin gets read+update on profiles
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1100000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e1100000-0000-0000-0000-000000000004', true);
select is(
  (select concat_ws(',', "read", "create", "update", "delete")
     from public.get_my_permissions() where resource = 'profiles'),
  't,f,t,f',
  'Super Admin gets read and update for profiles'
);
reset role;

-- 8: updating app_permissions updates get_my_permissions() immediately
update public.app_permissions
set "create" = true
where role_id = '30000000-0000-0000-0000-000000000002'
  and resource = 'areas';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1100000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e1100000-0000-0000-0000-000000000002', true);
select is(
  (select "create" from public.get_my_permissions() where resource = 'areas'),
  true,
  'get_my_permissions() reflects changes in app_permissions'
);
reset role;

select * from finish();
rollback;
```

**Gate**
```bash
pnpm db:reset && pnpm test:db
```
**Expect:** `db:reset` regenerates `src/types/database.types.ts` containing `get_my_permissions` and omitting `is_admin` / `is_super_admin`; `pnpm test:db` exits 0 with every pgTAP test file passing.

---

### Phase 2 — Frontend permission cache and `accessControlProvider`

#### Step 3 — Create `src/shared/auth/permissionsCache.ts` and hook `clearIdentityCache()` to it

Create `src/shared/auth/permissionsCache.ts` with the full contents below:

```ts
export const PERMISSIONS_TTL_MS = 30_000

export interface ResourcePermissions {
  read: boolean
  create: boolean
  update: boolean
  delete: boolean
}

export type PermissionMap = ReadonlyMap<string, ResourcePermissions>

let permissionsCache: { until: number; promise: Promise<PermissionMap> } | null = null

/** Forgets the cached permissions map so the next check fetches from app_permissions again. */
export function clearPermissionsCache() {
  permissionsCache = null
}

/**
 * Returns a cached permissions map while fresh, or runs `loader` and caches its result for
 * PERMISSIONS_TTL_MS. Failed lookups are never kept so the next check retries.
 */
export function getCachedPermissions(
  loader: () => Promise<PermissionMap>,
): Promise<PermissionMap> {
  const now = Date.now()
  if (permissionsCache && permissionsCache.until > now) return permissionsCache.promise
  const promise = loader()
  permissionsCache = { until: now + PERMISSIONS_TTL_MS, promise }
  promise.catch(() => {
    permissionsCache = null
  })
  return promise
}
```

Edit `src/shared/auth/identityCache.ts`:
- **Find**
```ts
/**
 * How long a signed-in user's identity (id, name, role) is reused. Access checks ask for it on every
 * button of a list, so it must not cost a request each time. A role change shows after this delay.
 */
export const IDENTITY_TTL_MS = 30_000
```
- **Replace**
```ts
import { clearPermissionsCache } from '@/shared/auth/permissionsCache'

/**
 * How long a signed-in user's identity (id, name, role) is reused. Access checks ask for it on every
 * button of a list, so it must not cost a request each time. A role change shows after this delay.
 */
export const IDENTITY_TTL_MS = 30_000
```
- **Find**
```ts
/** Forgets the cached identity, so the next check reads it again (on sign-in, sign-out, or profile save). */
export function clearIdentityCache() {
  identityCache = null
}
```
- **Replace**
```ts
/** Forgets the cached identity and permissions, so the next check reads them again (on sign-in, sign-out, or profile save). */
export function clearIdentityCache() {
  identityCache = null
  clearPermissionsCache()
}
```

Create `src/shared/auth/fetchMyPermissions.ts` with the full contents below:

```ts
import type { PermissionMap, ResourcePermissions } from '@/shared/auth/permissionsCache'
import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Fetches the signed-in user's permissions from `app_permissions` via `get_my_permissions()`.
 * Returns an empty map when the user has no role or the query returns an error (fail closed).
 */
export async function fetchMyPermissions(client: AppSupabaseClient): Promise<PermissionMap> {
  const { data, error } = await client.rpc('get_my_permissions')
  if (error) throw new Error(error.message)

  const map = new Map<string, ResourcePermissions>()
  for (const row of data) {
    map.set(row.resource, {
      read: row.read,
      create: row.create,
      update: row.update,
      delete: row.delete,
    })
  }
  return map
}
```

#### Step 4 — Refactor `src/app/providers/accessControlProvider.ts`

Replace `src/app/providers/accessControlProvider.ts` with the full contents below:

```ts
import type { AccessControlProvider } from '@refinedev/core'
import { authProvider } from '@/app/providers/authProvider'
import { fetchMyPermissions } from '@/shared/auth/fetchMyPermissions'
import { getCachedPermissions, type ResourcePermissions } from '@/shared/auth/permissionsCache'
import { supabase } from '@/shared/supabase'

// UI-only routes with no backing table in app_permissions.
const UI_ONLY_RESOURCES = new Set(['dashboard', 'profile'])

type PermissionColumn = keyof ResourcePermissions

function mapAction(action: string): PermissionColumn | null {
  switch (action) {
    case 'list':
    case 'show':
    case 'read':
      return 'read'
    case 'create':
      return 'create'
    case 'edit':
    case 'update':
      return 'update'
    case 'delete':
      return 'delete'
    default:
      return null
  }
}

export const accessControlProvider: AccessControlProvider = {
  can: async ({ resource, action }) => {
    if (!resource) return { can: true }

    const column = mapAction(action)
    if (!column) return { can: false, reason: 'Unsupported action' }

    if (UI_ONLY_RESOURCES.has(resource)) {
      return column === 'read'
        ? { can: true }
        : { can: false, reason: 'Read-only UI resource' }
    }

    const identity = await authProvider.getIdentity()
    if (!identity?.roleId) {
      return { can: false, reason: 'No role assigned' }
    }

    const permissions = await getCachedPermissions(() => fetchMyPermissions(supabase))
    const allowed = permissions.get(resource)?.[column] === true
    return allowed
      ? { can: true }
      : { can: false, reason: 'You do not have permission to perform this action' }
  },
}
```

#### Step 5 — Add unit tests for `permissionsCache`, `fetchMyPermissions`, and `accessControlProvider`

Create `src/shared/auth/permissionsCache.test.ts` with the full contents below:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearIdentityCache,
  getCachedIdentity,
  type IdentityInfo,
} from '@/shared/auth/identityCache'
import {
  clearPermissionsCache,
  getCachedPermissions,
  type PermissionMap,
} from '@/shared/auth/permissionsCache'

const sampleMap: PermissionMap = new Map([
  ['companies', { read: true, create: false, update: false, delete: false }],
])

const sampleIdentity: IdentityInfo = {
  id: 'u1',
  email: 'a@b.co',
  name: 'Ada',
  role: 'User',
  roleId: '30000000-0000-0000-0000-000000000002',
  companyId: null,
}

describe('permissionsCache', () => {
  beforeEach(() => {
    clearIdentityCache()
    clearPermissionsCache()
  })

  it('reuses a fresh permissions map without calling loader again', async () => {
    const loader = vi.fn().mockResolvedValue(sampleMap)
    expect(await getCachedPermissions(loader)).toBe(sampleMap)
    expect(await getCachedPermissions(loader)).toBe(sampleMap)
    expect(loader).toHaveBeenCalledTimes(1)
  })

  it('clears cached permissions when clearIdentityCache() is called', async () => {
    const loader = vi.fn().mockResolvedValue(sampleMap)
    const idLoader = vi.fn().mockResolvedValue(sampleIdentity)
    await getCachedIdentity(idLoader)
    await getCachedPermissions(loader)

    clearIdentityCache()
    await getCachedPermissions(loader)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('does not retain a rejected loader promise', async () => {
    const loader = vi
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(sampleMap)

    await expect(getCachedPermissions(loader)).rejects.toThrow('network')
    expect(await getCachedPermissions(loader)).toBe(sampleMap)
    expect(loader).toHaveBeenCalledTimes(2)
  })
})
```

Create `src/shared/auth/fetchMyPermissions.test.ts` with the full contents below:

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchMyPermissions } from '@/shared/auth/fetchMyPermissions'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchMyPermissions', () => {
  it('calls get_my_permissions and indexes rows by resource', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: [
          { resource: 'companies', read: true, create: false, update: false, delete: false },
          { resource: 'profiles', read: true, create: false, update: true, delete: false },
        ],
        error: null,
      }),
    }

    const map = await fetchMyPermissions(client as unknown as AppSupabaseClient)
    expect(client.rpc).toHaveBeenCalledWith('get_my_permissions')
    expect(map.get('companies')).toEqual({
      read: true,
      create: false,
      update: false,
      delete: false,
    })
    expect(map.get('profiles')).toEqual({
      read: true,
      create: false,
      update: true,
      delete: false,
    })
  })

  it('throws when the RPC returns an error', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'permission denied' } }),
    }
    await expect(fetchMyPermissions(client as unknown as AppSupabaseClient)).rejects.toThrow(
      'permission denied',
    )
  })
})
```

Replace `src/app/providers/accessControlProvider.test.ts` with the full contents below:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PermissionMap } from '@/shared/auth/permissionsCache'

const getIdentity = vi.fn<() => Promise<{ id: string; roleId: string | null } | null>>()
const fetchMyPermissions = vi.fn<() => Promise<PermissionMap>>()

vi.mock('@/app/providers/authProvider', () => ({
  authProvider: { getIdentity: () => getIdentity() },
}))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/shared/auth/fetchMyPermissions', () => ({
  fetchMyPermissions: () => fetchMyPermissions(),
}))

const { clearPermissionsCache } = await import('@/shared/auth/permissionsCache')
const { accessControlProvider } = await import('@/app/providers/accessControlProvider')

describe('accessControlProvider', () => {
  beforeEach(() => {
    clearPermissionsCache()
    vi.clearAllMocks()
  })

  it('allows checks with no resource without calling identity or permissions', async () => {
    const res = await accessControlProvider.can({ action: 'list' })
    expect(res).toEqual({ can: true })
    expect(getIdentity).not.toHaveBeenCalled()
    expect(fetchMyPermissions).not.toHaveBeenCalled()
  })

  it.each(['dashboard', 'profile'])('allows read actions on UI-only resource %s', async (resource) => {
    expect(await accessControlProvider.can({ resource, action: 'list' })).toEqual({ can: true })
    expect(await accessControlProvider.can({ resource, action: 'show' })).toEqual({ can: true })
    expect((await accessControlProvider.can({ resource, action: 'edit' })).can).toBe(false)
    expect(fetchMyPermissions).not.toHaveBeenCalled()
  })

  it('denies signed-out visitors and users without a role', async () => {
    getIdentity.mockResolvedValue(null)
    expect((await accessControlProvider.can({ resource: 'companies', action: 'list' })).can).toBe(
      false,
    )

    getIdentity.mockResolvedValue({ id: 'u0', roleId: null })
    expect((await accessControlProvider.can({ resource: 'companies', action: 'list' })).can).toBe(
      false,
    )
    expect(fetchMyPermissions).not.toHaveBeenCalled()
  })

  it('maps Refine actions to app_permissions columns and caches the lookup', async () => {
    getIdentity.mockResolvedValue({ id: 'u1', roleId: 'role-a' })
    fetchMyPermissions.mockResolvedValue(
      new Map([
        ['companies', { read: true, create: false, update: false, delete: false }],
        ['invoices', { read: true, create: true, update: true, delete: false }],
        ['profiles', { read: true, create: false, update: true, delete: false }],
      ]),
    )

    expect(await accessControlProvider.can({ resource: 'companies', action: 'list' })).toEqual({
      can: true,
    })
    expect(await accessControlProvider.can({ resource: 'companies', action: 'show' })).toEqual({
      can: true,
    })
    expect((await accessControlProvider.can({ resource: 'companies', action: 'create' })).can).toBe(
      false,
    )
    expect((await accessControlProvider.can({ resource: 'companies', action: 'edit' })).can).toBe(
      false,
    )
    expect((await accessControlProvider.can({ resource: 'companies', action: 'delete' })).can).toBe(
      false,
    )

    expect(await accessControlProvider.can({ resource: 'invoices', action: 'create' })).toEqual({
      can: true,
    })
    expect(await accessControlProvider.can({ resource: 'invoices', action: 'edit' })).toEqual({
      can: true,
    })
    expect((await accessControlProvider.can({ resource: 'invoices', action: 'delete' })).can).toBe(
      false,
    )

    expect(await accessControlProvider.can({ resource: 'profiles', action: 'list' })).toEqual({
      can: true,
    })
    expect(await accessControlProvider.can({ resource: 'profiles', action: 'edit' })).toEqual({
      can: true,
    })

    // Unknown resources and unsupported actions fail closed.
    expect((await accessControlProvider.can({ resource: 'unknown_table', action: 'list' })).can).toBe(
      false,
    )
    expect((await accessControlProvider.can({ resource: 'invoices', action: 'clone' })).can).toBe(
      false,
    )

    expect(fetchMyPermissions).toHaveBeenCalledTimes(1)
  })
})
```

**Gate**
```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/shared/auth/ src/app/providers/accessControlProvider.test.ts
```
**Expect:** All tests in `src/shared/auth/` and `accessControlProvider.test.ts` pass without `.env.local`.

---

### Phase 3 — Replace remaining role-ID checks, gate `Reorder` & routes, remove `roles.ts`

#### Step 6 — Update `useOwnProfile.ts`, `ProfileOverviewCard.tsx`, `UserList.tsx`, and `updateUserProfile.ts`

Edit `src/features/profile/hooks/useOwnProfile.ts`:
- **Find**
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
```
- **Replace**
```ts
import { useState } from 'react'
import {
  useCan,
  useGetIdentity,
  useInvalidate,
  useInvalidateAuthStore,
  useOne,
} from '@refinedev/core'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchAuthUserEmail } from '@/features/profile/api/fetchAuthUserEmail'
import { updateOwnDisplayName } from '@/features/profile/api/updateOwnDisplayName'
import { updateOwnEmail } from '@/features/profile/api/updateOwnEmail'
import { clearIdentityCache, type IdentityInfo } from '@/shared/auth/identityCache'
import { updateUserProfile } from '@/shared/auth/updateUserProfile'
```
- **Find**
```ts
  const email = authEmailQuery.data?.email ?? identity?.email ?? ''
  const pendingEmail = authEmailQuery.data?.pendingEmail ?? null
  const canEditCompany = isSuperAdmin(identity?.roleId)
  const isLoaded = profile !== undefined && authEmailQuery.data !== undefined
```
- **Replace**
```ts
  const { data: canEditProfiles } = useCan({ resource: 'profiles', action: 'edit' })
  const email = authEmailQuery.data?.email ?? identity?.email ?? ''
  const pendingEmail = authEmailQuery.data?.pendingEmail ?? null
  const canEditCompany = canEditProfiles?.can === true
  const isLoaded = profile !== undefined && authEmailQuery.data !== undefined
```

Edit `src/features/profile/components/ProfileOverviewCard.tsx`:
- **Find**
```tsx
import { Avatar, Divider, Flex, Skeleton, Tag, Typography, theme } from 'antd'
import { SUPER_ADMIN_ROLE_ID } from '@/shared/auth/roles'
import { CompanyTag } from '@/shared/company/CompanyTag'
```
- **Replace**
```tsx
import { Avatar, Divider, Flex, Skeleton, Tag, Typography, theme } from 'antd'
import { CompanyTag } from '@/shared/company/CompanyTag'
```
- **Find**
```tsx
              <Tag
                color={profile.role_id === SUPER_ADMIN_ROLE_ID ? 'red' : 'default'}
                style={{ marginInlineEnd: 0 }}
                data-testid="profile-role"
              >
```
- **Replace**
```tsx
              <Tag
                color={profile.roles?.name === 'Super Admin' ? 'red' : 'default'}
                style={{ marginInlineEnd: 0 }}
                data-testid="profile-role"
              >
```

Edit `src/features/users/pages/UserList.tsx`:
- **Find**
```tsx
import { EditButton, List, useTable } from '@refinedev/antd'
import { Space, Table, Tag, Typography } from 'antd'
import { SUPER_ADMIN_ROLE_ID } from '@/shared/auth/roles'
import { CompanyTag } from '@/shared/company/CompanyTag'
```
- **Replace**
```tsx
import { EditButton, List, useTable } from '@refinedev/antd'
import { Space, Table, Tag, Typography } from 'antd'
import { CompanyTag } from '@/shared/company/CompanyTag'
```
- **Find**
```tsx
        <Table.Column<UserRow>
          title="Role"
          render={(_, record) => (
            <Tag color={record.role_id === SUPER_ADMIN_ROLE_ID ? 'red' : 'default'}>
              {record.role_id === null ? 'No role' : (record.roles?.name ?? 'Unknown')}
            </Tag>
          )}
        />
```
- **Replace**
```tsx
        <Table.Column<UserRow>
          title="Role"
          render={(_, record) => (
            <Tag color={record.roles?.name === 'Super Admin' ? 'red' : 'default'}>
              {record.role_id === null ? 'No role' : (record.roles?.name ?? 'Unknown')}
            </Tag>
          )}
        />
```

Edit `src/shared/auth/updateUserProfile.ts`:
- **Find**
```ts
/** Calls the admin_update_profile function. The database rejects anyone who is not a Super Admin. */
```
- **Replace**
```ts
/** Calls the admin_update_profile function. The database rejects anyone without profiles update permission. */
```

Delete `src/shared/auth/roles.ts`.

#### Step 7 — Gate `Reorder` buttons in `CleaningStatusList` and `RecurringTypeList`, and guard remaining routes with `<CanAccess>`

Edit `src/features/cleaning-statuses/pages/CleaningStatusList.tsx`:
- **Find**
```tsx
import { useState } from 'react'
import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { useInvalidate, useUpdate } from '@refinedev/core'
```
- **Replace**
```tsx
import { useState } from 'react'
import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { useCan, useInvalidate, useUpdate } from '@refinedev/core'
```
- **Find**
```tsx
  const { mutateAsync: updateRow } = useUpdate<CleaningStatus>()
  const invalidate = useInvalidate()
```
- **Replace**
```tsx
  const { mutateAsync: updateRow } = useUpdate<CleaningStatus>()
  const invalidate = useInvalidate()
  const { data: canEdit } = useCan({ resource: 'cleaning_statuses', action: 'edit' })
```
- **Find**
```tsx
            <Button
              icon={<DragOutlined />}
              onClick={() => {
                setDraft(serverRows)
              }}
              disabled={serverRows.length < 2}
            >
              Reorder
            </Button>
```
- **Replace**
```tsx
            <Button
              icon={<DragOutlined />}
              onClick={() => {
                setDraft(serverRows)
              }}
              disabled={canEdit?.can !== true || serverRows.length < 2}
            >
              Reorder
            </Button>
```

Edit `src/features/recurring-types/pages/RecurringTypeList.tsx`:
- **Find**
```tsx
import { useState } from 'react'
import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { useInvalidate, useUpdate } from '@refinedev/core'
```
- **Replace**
```tsx
import { useState } from 'react'
import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { useCan, useInvalidate, useUpdate } from '@refinedev/core'
```
- **Find**
```tsx
  const { mutateAsync: updateRow } = useUpdate<RecurringType>()
  const invalidate = useInvalidate()
```
- **Replace**
```tsx
  const { mutateAsync: updateRow } = useUpdate<RecurringType>()
  const invalidate = useInvalidate()
  const { data: canEdit } = useCan({ resource: 'recurring_types', action: 'edit' })
```
- **Find**
```tsx
            <Button
              icon={<DragOutlined />}
              onClick={() => {
                setDraft(serverRows)
              }}
              disabled={serverRows.length < 2}
            >
              Reorder
            </Button>
```
- **Replace**
```tsx
            <Button
              icon={<DragOutlined />}
              onClick={() => {
                setDraft(serverRows)
              }}
              disabled={canEdit?.can !== true || serverRows.length < 2}
            >
              Reorder
            </Button>
```

Edit `src/features/areas/routes.tsx`:
- **Find**
```tsx
import { lazy } from 'react'
import { EnvironmentOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Replace**
```tsx
import { lazy } from 'react'
import { EnvironmentOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Find**
```tsx
    <Route path="/areas">
      <Route index element={<AreaList />} />
      <Route path="create" element={<AreaCreate />} />
      <Route path="edit/:id" element={<AreaEdit />} />
    </Route>
```
- **Replace**
```tsx
    <Route path="/areas">
      <Route index element={<AreaList />} />
      <Route
        path="create"
        element={
          <CanAccess resource="areas" action="create" fallback={<Navigate to="/areas" replace />}>
            <AreaCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess resource="areas" action="edit" fallback={<Navigate to="/areas" replace />}>
            <AreaEdit />
          </CanAccess>
        }
      />
    </Route>
```

Edit `src/features/cleaners/routes.tsx`:
- **Find**
```tsx
import { lazy } from 'react'
import { UserOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Replace**
```tsx
import { lazy } from 'react'
import { UserOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Find**
```tsx
    <Route path="/cleaners">
      <Route index element={<CleanerList />} />
      <Route path="create" element={<CleanerCreate />} />
      <Route path="edit/:id" element={<CleanerEdit />} />
      <Route path="link-companies" element={<CompanyCleanerCreate />} />
    </Route>
```
- **Replace**
```tsx
    <Route path="/cleaners">
      <Route index element={<CleanerList />} />
      <Route
        path="create"
        element={
          <CanAccess
            resource="cleaners"
            action="create"
            fallback={<Navigate to="/cleaners" replace />}
          >
            <CleanerCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="cleaners"
            action="edit"
            fallback={<Navigate to="/cleaners" replace />}
          >
            <CleanerEdit />
          </CanAccess>
        }
      />
      <Route
        path="link-companies"
        element={
          <CanAccess
            resource="company_cleaners"
            action="create"
            fallback={<Navigate to="/cleaners" replace />}
          >
            <CompanyCleanerCreate />
          </CanAccess>
        }
      />
    </Route>
```

Edit `src/features/cleaning-statuses/routes.tsx`:
- **Find**
```tsx
import { lazy } from 'react'
import { ClockCircleOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Replace**
```tsx
import { lazy } from 'react'
import { ClockCircleOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Find**
```tsx
    <Route path="/cleaning-statuses">
      <Route index element={<CleaningStatusList />} />
      <Route path="create" element={<CleaningStatusCreate />} />
      <Route path="edit/:id" element={<CleaningStatusEdit />} />
    </Route>
```
- **Replace**
```tsx
    <Route path="/cleaning-statuses">
      <Route index element={<CleaningStatusList />} />
      <Route
        path="create"
        element={
          <CanAccess
            resource="cleaning_statuses"
            action="create"
            fallback={<Navigate to="/cleaning-statuses" replace />}
          >
            <CleaningStatusCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="cleaning_statuses"
            action="edit"
            fallback={<Navigate to="/cleaning-statuses" replace />}
          >
            <CleaningStatusEdit />
          </CanAccess>
        }
      />
    </Route>
```

Edit `src/features/cleaning-types/routes.tsx`:
- **Find**
```tsx
import { lazy } from 'react'
import { TagsOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Replace**
```tsx
import { lazy } from 'react'
import { TagsOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Find**
```tsx
    <Route path="/cleaning-types">
      <Route index element={<CleaningTypeList />} />
      <Route path="create" element={<CleaningTypeCreate />} />
      <Route path="edit/:id" element={<CleaningTypeEdit />} />
    </Route>
```
- **Replace**
```tsx
    <Route path="/cleaning-types">
      <Route index element={<CleaningTypeList />} />
      <Route
        path="create"
        element={
          <CanAccess
            resource="cleaning_types"
            action="create"
            fallback={<Navigate to="/cleaning-types" replace />}
          >
            <CleaningTypeCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="cleaning_types"
            action="edit"
            fallback={<Navigate to="/cleaning-types" replace />}
          >
            <CleaningTypeEdit />
          </CanAccess>
        }
      />
    </Route>
```

Edit `src/features/clients/routes.tsx`:
- **Find**
```tsx
import { lazy } from 'react'
import { SolutionOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Replace**
```tsx
import { lazy } from 'react'
import { SolutionOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Find**
```tsx
    <Route path="/clients">
      <Route index element={<ClientList />} />
      <Route path="create" element={<ClientCreate />} />
      <Route path="edit/:id" element={<ClientEdit />} />
      {/* Any signed-in role may read a client; Edit and Create invoice are hidden for a User. */}
      <Route path="show/:id" element={<ClientShow />} />
    </Route>
```
- **Replace**
```tsx
    <Route path="/clients">
      <Route index element={<ClientList />} />
      <Route
        path="create"
        element={
          <CanAccess
            resource="clients"
            action="create"
            fallback={<Navigate to="/clients" replace />}
          >
            <ClientCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="clients"
            action="edit"
            fallback={<Navigate to="/clients" replace />}
          >
            <ClientEdit />
          </CanAccess>
        }
      />
      {/* Any signed-in role may read a client; Edit and Create invoice are hidden for a User. */}
      <Route path="show/:id" element={<ClientShow />} />
    </Route>
```

Edit `src/features/companies/routes.tsx`:
- **Find**
```tsx
import { lazy } from 'react'
import { ShopOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Replace**
```tsx
import { lazy } from 'react'
import { ShopOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Find**
```tsx
    <Route path="/companies">
      <Route index element={<CompanyList />} />
      <Route path="create" element={<CompanyCreate />} />
      <Route path="edit/:id" element={<CompanyEdit />} />
    </Route>
```
- **Replace**
```tsx
    <Route path="/companies">
      <Route index element={<CompanyList />} />
      <Route
        path="create"
        element={
          <CanAccess
            resource="companies"
            action="create"
            fallback={<Navigate to="/companies" replace />}
          >
            <CompanyCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="companies"
            action="edit"
            fallback={<Navigate to="/companies" replace />}
          >
            <CompanyEdit />
          </CanAccess>
        }
      />
    </Route>
```

Edit `src/features/items/routes.tsx`:
- **Find**
```tsx
import { lazy } from 'react'
import { ToolOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Replace**
```tsx
import { lazy } from 'react'
import { ToolOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Find**
```tsx
    <Route path="/items">
      <Route index element={<ItemList />} />
      <Route path="create" element={<ItemCreate />} />
      <Route path="edit/:id" element={<ItemEdit />} />
    </Route>
```
- **Replace**
```tsx
    <Route path="/items">
      <Route index element={<ItemList />} />
      <Route
        path="create"
        element={
          <CanAccess resource="items" action="create" fallback={<Navigate to="/items" replace />}>
            <ItemCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess resource="items" action="edit" fallback={<Navigate to="/items" replace />}>
            <ItemEdit />
          </CanAccess>
        }
      />
    </Route>
```

Edit `src/features/recurring-types/routes.tsx`:
- **Find**
```tsx
import { lazy } from 'react'
import { RetweetOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Replace**
```tsx
import { lazy } from 'react'
import { RetweetOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
```
- **Find**
```tsx
    <Route path="/recurring-types">
      <Route index element={<RecurringTypeList />} />
      <Route path="create" element={<RecurringTypeCreate />} />
      <Route path="edit/:id" element={<RecurringTypeEdit />} />
    </Route>
```
- **Replace**
```tsx
    <Route path="/recurring-types">
      <Route index element={<RecurringTypeList />} />
      <Route
        path="create"
        element={
          <CanAccess
            resource="recurring_types"
            action="create"
            fallback={<Navigate to="/recurring-types" replace />}
          >
            <RecurringTypeCreate />
          </CanAccess>
        }
      />
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="recurring_types"
            action="edit"
            fallback={<Navigate to="/recurring-types" replace />}
          >
            <RecurringTypeEdit />
          </CanAccess>
        }
      />
    </Route>
```

Edit `src/features/users/routes.tsx`:
- **Find**
```tsx
      <Route index element={<UserList />} />
      <Route path="edit/:id" element={<UserEdit />} />
```
- **Replace**
```tsx
      <Route index element={<UserList />} />
      <Route
        path="edit/:id"
        element={
          <CanAccess resource="profiles" action="edit" fallback={<Navigate to="/users" replace />}>
            <UserEdit />
          </CanAccess>
        }
      />
```

#### Step 8 — Update affected unit tests

Edit `src/features/profile/hooks/useOwnProfile.test.tsx`:
- **Find**
```tsx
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
```
- **Replace**
```tsx
import { useOwnProfile } from '@/features/profile/hooks/useOwnProfile'

const ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000001'
const SUPER_ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000003'

const mocks = vi.hoisted(() => ({
  useCan: vi.fn(),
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
  useCan: (options: unknown) => mocks.useCan(options) as unknown,
  useGetIdentity: () => mocks.useGetIdentity() as unknown,
  useOne: (options: unknown) => mocks.useOne(options) as unknown,
  useInvalidate: () => mocks.invalidate,
  useInvalidateAuthStore: () => mocks.invalidateAuthStore,
}))
```
- **Find**
```tsx
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.useGetIdentity.mockReturnValue({
      data: { id: 'u1', email: 'admin@example.com', roleId: ADMIN_ROLE_ID },
    })
```
- **Replace**
```tsx
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.useCan.mockReturnValue({ data: { can: false } })
    mocks.useGetIdentity.mockReturnValue({
      data: { id: 'u1', email: 'admin@example.com', roleId: ADMIN_ROLE_ID },
    })
```
- **Find**
```tsx
  it('uses updateUserProfile for Super Admin when changing company or nickname', async () => {
    mocks.useGetIdentity.mockReturnValue({
```
- **Replace**
```tsx
  it('uses updateUserProfile when profiles edit permission is granted', async () => {
    mocks.useCan.mockReturnValue({ data: { can: true } })
    mocks.useGetIdentity.mockReturnValue({
```

Edit `src/features/profile/components/ProfileOverviewCard.test.tsx`:
- **Find**
```tsx
import { ProfileOverviewCard } from '@/features/profile/components/ProfileOverviewCard'
import { ADMIN_ROLE_ID, SUPER_ADMIN_ROLE_ID } from '@/shared/auth/roles'
import type { UserRow } from '@/types/db'
```
- **Replace**
```tsx
import { ProfileOverviewCard } from '@/features/profile/components/ProfileOverviewCard'
import type { UserRow } from '@/types/db'

const ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000001'
const SUPER_ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000003'
```

Edit `src/features/profile/components/ProfileBasicInfoCard.test.tsx`:
- **Find**
```tsx
import { ProfileBasicInfoCard } from '@/features/profile/components/ProfileBasicInfoCard'
import { ADMIN_ROLE_ID, SUPER_ADMIN_ROLE_ID } from '@/shared/auth/roles'
import type { UserRow } from '@/types/db'
```
- **Replace**
```tsx
import { ProfileBasicInfoCard } from '@/features/profile/components/ProfileBasicInfoCard'
import type { UserRow } from '@/types/db'

const ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000001'
const SUPER_ADMIN_ROLE_ID = '30000000-0000-0000-0000-000000000003'
```

Edit `src/shared/auth/updateUserProfile.test.ts`:
- **Find**
```ts
        error: { message: 'only a Super Admin can update a user' },
      }),
    }
    await expect(updateUserProfile(client as unknown as AppSupabaseClient, input)).rejects.toThrow(
      'only a Super Admin can update a user',
    )
```
- **Replace**
```ts
        error: { message: 'you do not have permission to update a user' },
      }),
    }
    await expect(updateUserProfile(client as unknown as AppSupabaseClient, input)).rejects.toThrow(
      'you do not have permission to update a user',
    )
```

Edit `src/features/cleaning-statuses/pages/CleaningStatusList.test.tsx`:
- **Find**
```tsx
const updateRow = vi.fn()
const invalidate = vi.fn()
```
- **Replace**
```tsx
const updateRow = vi.fn()
const invalidate = vi.fn()
const canState = vi.hoisted(() => ({ edit: true }))
```
- **Find**
```tsx
vi.mock('@refinedev/core', () => ({
  useUpdate: () => ({ mutateAsync: updateRow }),
  useInvalidate: () => invalidate,
}))
```
- **Replace**
```tsx
vi.mock('@refinedev/core', () => ({
  useCan: () => ({ data: { can: canState.edit } }),
  useUpdate: () => ({ mutateAsync: updateRow }),
  useInvalidate: () => invalidate,
}))
```
- **Find**
```tsx
beforeEach(() => {
  vi.clearAllMocks()
  updateRow.mockResolvedValue({})
  invalidate.mockResolvedValue(undefined)
})
```
- **Replace**
```tsx
beforeEach(() => {
  vi.clearAllMocks()
  canState.edit = true
  updateRow.mockResolvedValue({})
  invalidate.mockResolvedValue(undefined)
})
```
- **Find**
```tsx
  it('starts out read-only with a Reorder button', () => {
    render(<CleaningStatusList />)
    expect(screen.getByRole('button', { name: /reorder/i })).toBeEnabled()
```
- **Replace**
```tsx
  it('disables the Reorder button when the user cannot edit cleaning_statuses', () => {
    canState.edit = false
    render(<CleaningStatusList />)
    expect(screen.getByRole('button', { name: /reorder/i })).toBeDisabled()
  })

  it('starts out read-only with a Reorder button', () => {
    render(<CleaningStatusList />)
    expect(screen.getByRole('button', { name: /reorder/i })).toBeEnabled()
```

Edit `src/features/recurring-types/pages/RecurringTypeList.test.tsx`:
- **Find**
```tsx
const updateRow = vi.fn()
const invalidate = vi.fn()
```
- **Replace**
```tsx
const updateRow = vi.fn()
const invalidate = vi.fn()
const canState = vi.hoisted(() => ({ edit: true }))
```
- **Find**
```tsx
vi.mock('@refinedev/core', () => ({
  useUpdate: () => ({ mutateAsync: updateRow }),
  useInvalidate: () => invalidate,
}))
```
- **Replace**
```tsx
vi.mock('@refinedev/core', () => ({
  useCan: () => ({ data: { can: canState.edit } }),
  useUpdate: () => ({ mutateAsync: updateRow }),
  useInvalidate: () => invalidate,
}))
```
- **Find**
```tsx
beforeEach(() => {
  vi.clearAllMocks()
  updateRow.mockResolvedValue({})
  invalidate.mockResolvedValue(undefined)
})
```
- **Replace**
```tsx
beforeEach(() => {
  vi.clearAllMocks()
  canState.edit = true
  updateRow.mockResolvedValue({})
  invalidate.mockResolvedValue(undefined)
})
```
- **Find**
```tsx
  it('starts out read-only with a Reorder button', () => {
    render(<RecurringTypeList />)
    expect(screen.getByRole('button', { name: /reorder/i })).toBeEnabled()
```
- **Replace**
```tsx
  it('disables the Reorder button when the user cannot edit recurring_types', () => {
    canState.edit = false
    render(<RecurringTypeList />)
    expect(screen.getByRole('button', { name: /reorder/i })).toBeDisabled()
  })

  it('starts out read-only with a Reorder button', () => {
    render(<RecurringTypeList />)
    expect(screen.getByRole('button', { name: /reorder/i })).toBeEnabled()
```

Replace `src/features/clients/routes.test.tsx` with the full contents below (covering `<CanAccess>` on create and edit):

```tsx
import { render, screen } from '@testing-library/react'
import { Suspense, type ReactNode } from 'react'
import { MemoryRouter, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clientsFeature } from '@/features/clients/routes'

const access = vi.hoisted(() => ({ allowed: true, calls: [] as unknown[] }))

vi.mock('@refinedev/core', () => ({
  CanAccess: (props: {
    resource?: string
    action?: string
    children: ReactNode
    fallback: ReactNode
  }) => {
    access.calls.push({ resource: props.resource, action: props.action })
    return access.allowed ? props.children : props.fallback
  },
}))
// The pages reach the Supabase client; this suite only checks routing.
vi.mock('@/features/clients/pages/ClientList', () => ({
  ClientList: () => <h1>Clients list</h1>,
}))
vi.mock('@/features/clients/pages/ClientCreate', () => ({
  ClientCreate: () => <h1>Create client form</h1>,
}))
vi.mock('@/features/clients/pages/ClientEdit', () => ({
  ClientEdit: () => <h1>Edit client form</h1>,
}))
vi.mock('@/features/clients/pages/ClientShow', () => ({
  ClientShow: () => <h1>Client page</h1>,
}))

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Suspense fallback={null}>
        <Routes>{clientsFeature.routes}</Routes>
      </Suspense>
    </MemoryRouter>,
  )
}

describe('clients routes', () => {
  beforeEach(() => {
    access.allowed = true
    access.calls = []
  })

  it('declares the resource and its list, create, edit and show paths', () => {
    expect(clientsFeature.resource).toMatchObject({
      name: 'clients',
      list: '/clients',
      create: '/clients/create',
      edit: '/clients/edit/:id',
      show: '/clients/show/:id',
      meta: { label: 'Clients' },
    })
  })

  it('opens the list, create, edit and show routes when permitted', async () => {
    const cases: [string, string][] = [
      ['/clients', 'Clients list'],
      ['/clients/create', 'Create client form'],
      ['/clients/edit/c1', 'Edit client form'],
      ['/clients/show/c1', 'Client page'],
    ]
    for (const [path, heading] of cases) {
      const { unmount } = renderAt(path)
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
      unmount()
    }
    expect(access.calls).toContainEqual({ resource: 'clients', action: 'create' })
    expect(access.calls).toContainEqual({ resource: 'clients', action: 'edit' })
  })

  it('redirects unauthorized visitors from create and edit back to the list', async () => {
    access.allowed = false
    for (const path of ['/clients/create', '/clients/edit/c1']) {
      const { unmount } = renderAt(path)
      expect(await screen.findByRole('heading', { name: 'Clients list' })).toBeInTheDocument()
      unmount()
    }
  })
})
```

**Gate**
```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
```
**Expect:** `eslint`, `tsc --noEmit`, and the entire Vitest suite pass with 0 errors and no `.env.local` dependency.

---

### Phase 4 — Architecture documentation & full test gate

#### Step 9 — Document the change in `docs/architecture/0030-App-Permissions-Source-Of-Truth.md` and update `AGENTS.md`

Create `docs/architecture/0030-App-Permissions-Source-Of-Truth.md` with the full contents below:

```markdown
# 0030 App permissions as single source of truth

- Ticket: T3C-NNN
- Plan: `.agents/plans/T3C-NNN-App-Permissions-Source-Of-Truth.md`
- Date: 2026-12-29
- Status: implemented
- Supersedes hardcoded role-ID checks in [0001](0001-Role-Based-Access.md) and [0002](0002-User-Management.md)

## Summary

Both Postgres authorization and the web app's UI access control derive permissions solely from `public.app_permissions`. No role UUID checks remain in application or database permission logic.

## Decisions

1. **User-management permissions live on `profiles` in `app_permissions` (`0105_permissions_source_of_truth.sql`):**
   - `profiles` in `app_permissions` governs administrative access (`/users`, reading all profiles via `profiles_admin_select`, updating users/company via `admin_update_profile` and `/profile`'s Company picker): Super Admin has `read = true, update = true`; Admin and User have `false` for all actions.
   - Own-profile reads and edits (`display_name`, `preferred_time_zone`, `preferred_theme`) continue to be allowed for every signed-in user (including no-role sign-ups) via `profiles_select_own` and `profiles_update_own` (`id = auth.uid()`).
2. **Removed `is_admin()` and `is_super_admin()`:**
   - `profiles_admin_select` calls `public.has_permission('profiles', 'read')` and `admin_update_profile` checks `public.has_permission('profiles', 'update')`.
3. **Frontend reads `public.get_my_permissions()`:**
   - `security definer` RPC returning `(resource, read, create, update, delete)` for `auth.uid()`'s `role_id` (0 rows when signed out or `role_id is null`).
   - Cached in `src/shared/auth/permissionsCache.ts` for `IDENTITY_TTL_MS` (30s) and cleared by `clearIdentityCache()` on login, logout, and profile save.
   - `accessControlProvider.ts` maps Refine actions (`list`/`show`/`read` -> `read`, `create` -> `create`, `edit`/`update` -> `update`, `delete` -> `delete`), allows read actions on UI-only resources (`dashboard`, `profile`), and fails closed for everything else.
```

Edit `AGENTS.md`:
- **Find**
```markdown
- Access control: [0001 Role-based access](docs/architecture/0001-Role-Based-Access.md). Users page: [0002 User management](docs/architecture/0002-User-Management.md).
```
- **Replace**
```markdown
- Access control: [0001 Role-based access](docs/architecture/0001-Role-Based-Access.md), [0030 App permissions as source of truth](docs/architecture/0030-App-Permissions-Source-Of-Truth.md). Users page: [0002 User management](docs/architecture/0002-User-Management.md).
```
- **Find**
```markdown
- Dashboard metrics: [0029 Dashboard metrics](docs/architecture/0029-Dashboard-Metrics.md).
```
- **Replace**
```markdown
- Dashboard metrics: [0029 Dashboard metrics](docs/architecture/0029-Dashboard-Metrics.md).
- Permissions source of truth: [0030 App permissions as source of truth](docs/architecture/0030-App-Permissions-Source-Of-Truth.md).
```

**Gate**
```bash
pnpm format:check && pnpm test:all
```
**Expect:** Formatting, lint, typecheck, Vitest, pgTAP, Deno edge function tests, and Playwright E2E all pass.

## Rollback

- Restore the local database dump taken in Step 0 (`psql ... < /tmp/dispatch-tracker-backups/pre-0105.sql`) or write a new down-migration restoring `is_admin()`, `is_super_admin()`, `profiles_admin_select`, `admin_update_profile`, and the prior `'profiles'` rows in `app_permissions`, then run `pnpm db:reset`.
- Revert the frontend and docs commits in reverse order (`git revert <sha>`).

## Conventional commits

- **Branch:** `refactor/T3C-NNN-app-permissions-source-of-truth`
- **PR title:** `refactor(web,db): derive all permissions from app_permissions`
- **Ordered commits** *(note: pair 1+2, 3+4, and 5+6 each keep code and test updates together or squash the pair so every commit in history stays green)*:
  1. `refactor(db): replace is_admin and is_super_admin with app_permissions`
     - Stage: `supabase/migrations/0105_permissions_source_of_truth.sql`, `src/types/database.types.ts`
  2. `test(db): test get_my_permissions and profiles matrix enforcement`
     - Stage: `supabase/tests/database/rls.test.sql`, `supabase/tests/database/roles.test.sql`, `supabase/tests/database/rbac.test.sql`, `supabase/tests/database/no_role.test.sql`, `supabase/tests/database/user_admin.test.sql`, `supabase/tests/database/get_my_permissions.test.sql`
  3. `refactor(web): load accessControlProvider permissions from app_permissions`
     - Stage: `src/shared/auth/permissionsCache.ts`, `src/shared/auth/fetchMyPermissions.ts`, `src/shared/auth/identityCache.ts`, `src/app/providers/accessControlProvider.ts`
  4. `test(web): cover permissionsCache, fetchMyPermissions and accessControlProvider`
     - Stage: `src/shared/auth/permissionsCache.test.ts`, `src/shared/auth/fetchMyPermissions.test.ts`, `src/app/providers/accessControlProvider.test.ts`
  5. `refactor(web): remove hardcoded role checks and guard remaining UI actions`
     - Stage: `src/shared/auth/roles.ts`, `src/shared/auth/updateUserProfile.ts`, `src/features/profile/hooks/useOwnProfile.ts`, `src/features/profile/components/ProfileOverviewCard.tsx`, `src/features/users/pages/UserList.tsx`, `src/features/users/routes.tsx`, `src/features/cleaning-statuses/pages/CleaningStatusList.tsx`, `src/features/recurring-types/pages/RecurringTypeList.tsx`, `src/features/areas/routes.tsx`, `src/features/cleaners/routes.tsx`, `src/features/cleaning-statuses/routes.tsx`, `src/features/cleaning-types/routes.tsx`, `src/features/clients/routes.tsx`, `src/features/companies/routes.tsx`, `src/features/items/routes.tsx`, `src/features/recurring-types/routes.tsx`
  6. `test(web): update profile, list and route tests for app_permissions`
     - Stage: `src/shared/auth/updateUserProfile.test.ts`, `src/features/profile/hooks/useOwnProfile.test.tsx`, `src/features/profile/components/ProfileOverviewCard.test.tsx`, `src/features/profile/components/ProfileBasicInfoCard.test.tsx`, `src/features/cleaning-statuses/pages/CleaningStatusList.test.tsx`, `src/features/recurring-types/pages/RecurringTypeList.test.tsx`, `src/features/clients/routes.test.tsx`
  7. `docs(agents): document app_permissions as single source of truth`
     - Stage: `docs/architecture/0030-App-Permissions-Source-Of-Truth.md`, `AGENTS.md`
