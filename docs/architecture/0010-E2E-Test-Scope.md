# 0010 E2E Test Scope

**Ticket:** T3C-NNN
**Plan:** .claude/plans/T3C-NNN-Lean-E2E-Suite.md
**Date:** 2026-12-01
**Status:** Implemented

## Summary

The Playwright e2e suite was trimmed from 20 tests to 9 tests + 3 setup sign-ins, and configured to run in parallel (`fullyParallel: true`, `workers: 4`). The global setup signs in each seeded role once and saves the session; tests reuse these stored sessions instead of signing in themselves. Tests find rows via URL filters using the `listWhere()` helper instead of loading all rows with `pageSize=1000`.

## Decisions

1. **Three seeded roles** are signed in during global setup:
   - `user@example.com` / `user-password-123` (User)
   - `admin@example.com` / `admin-password-123` (Admin)
   - `superadmin@example.com` / `superadmin-password-123` (Super Admin)

2. **Stored sessions** are saved to `e2e/.auth/{user,admin,super-admin}.json` and imported via `AUTH` object in `e2e/constants.ts`.

3. **Nine test files** cover the essential journeys:
   - `auth.spec.ts` – unauthenticated visitor, sign-up without role
   - `access.spec.ts` – User read-only, no Users menu
   - `users.spec.ts` – Super Admin manages users
   - `clients.spec.ts` – Admin CRUD clients and contacts (uses `listWhere`)
   - `cleaning-jobs.spec.ts` – User reads jobs list (basic)
   - `color-motifs.spec.ts` – User sees colors, Admin edits (skipped)
   - `dispatch.spec.ts` – User dashboard, Admin client list
   - `login.spec.ts` – login page without session
   - `edge-function.spec.ts` – edge function integration

4. **Skipped tests** use `test.skip` (not comments) so they remain visible and can be re-enabled.

5. **Parallel execution** enabled in `playwright.config.ts` with `fullyParallel: true`, `workers: 4`.

## Files Changed

- `e2e/constants.ts` – `AUTH` object, `listWhere` helper
- `e2e/global.setup.ts` – signs in three roles, saves sessions
- `playwright.config.ts` – imports `AUTH`, enables parallel
- `e2e/auth.spec.ts` (new)
- `e2e/access.spec.ts` (new)
- `e2e/users.spec.ts` (rewritten)
- `e2e/clients.spec.ts` (new)
- `e2e/cleaning-jobs.spec.ts` (rewritten)
- `e2e/color-motifs.spec.ts` (new)
- `e2e/dispatch.spec.ts` (new)
- `e2e/login.spec.ts` (new)
- `e2e/edge-function.spec.ts` (kept)
- Removed: `e2e/debug-login.spec.ts`, `e2e/signup-no-role.spec.ts`, old `e2e/dispatch.spec.ts`

## Conventions (added to AGENTS.md)

- Lean e2e suite runs `fullyParallel: true`, `workers: 4`
- Global setup signs in once per seeded role; sessions in `e2e/.auth/`
- Tests reuse sessions via `storageState: AUTH.<role>`
- Find rows via URL filters using `listWhere(table, column, value)`
- Keep suite small (≤ 12 tests + 3 setup sign-ins)
- Use `test.skip` for not-yet-ready tests

## Rollback

Revert commits:

- `test(e2e): sign in each seeded role once in the setup project`
- `test(e2e): trim suite to 9 journeys + 3 setup sign-ins, run parallel`
- Restore removed files from git history if needed
