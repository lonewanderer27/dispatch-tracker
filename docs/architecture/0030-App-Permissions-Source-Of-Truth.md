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
