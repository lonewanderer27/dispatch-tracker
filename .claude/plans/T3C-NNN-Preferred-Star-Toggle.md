# T3C-NNN Mark and unmark a client's preferred cleaner with a star

> **Status: IMPLEMENTED.** This plan records what was built, so code paths may change later; check the code before reusing it.
>
> **For the implementer (if redoing it):** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- A client's preferred cleaners (`preferred_cleaners`, [0048](../../supabase/migrations/0048_preferred_cleaners.sql)) could only be changed on the Client edit page, through `save_client`. A dispatcher choosing cleaners for a job saw the blue star on preferred cleaners but could not change it there.
- A star at the end of each cleaner's row now marks (outline star) or unmarks (filled star) the cleaner as preferred for the job's client, in one click.
- `save_client` was not reused: it needs the client's name, company and the **full** set of cleaners, so one click could overwrite another user's change. A new function touches one row.

## Facts (verified 2026-12-05)

1. `supabase/migrations/0049_client_rpcs.sql` has `save_client(p_company_id, p_name, p_preferred_cleaner_ids, p_client_id)` and `delete_client`. Last migration before this work: `0061_set_cleaning_job_cleaning_types.sql`.
2. `preferred_cleaners` has RLS and `app_permissions` rows: Admin and Super Admin read, create, update, delete; User reads only. Pair `(client_id, cleaner_id)` is unique.
3. The star was `PreferredMark` (`src/features/cleaning-jobs/components/PreferredMark.tsx`), a filled blue `StarFilled`. It is used by `CleanerAssignment.tsx` (create and edit job; an antd `Transfer`) and `CleaningJobAssigneesSelect.tsx` (assignee popup on the jobs list; an antd `Checkbox.Group`).
4. `CleaningJobList.tsx` already knew `record.client_id` and each client's preferred pairs (`preferredPairs`). `CleanerAssignment` already got `clientId` and read the set through `usePreferredCleanerIds`.
5. Tests of pages that render these components mock `@refinedev/core` and `@tanstack/react-query` in part, and must not import `@/shared/supabase` ("Tests must not need `.env.local`").

## Decisions already made (do not reopen)

- **New RPC** `set_client_preferred_cleaner(p_client_id uuid, p_cleaner_id uuid, p_preferred boolean default true) returns void`, `security invoker`, one function for both directions.
  - Permission: `has_permission('preferred_cleaners', 'create')` to mark, `'delete'` to unmark; a missing permission is `42501`. Checked first.
  - A client that does not exist, or a cleaner who does not work for the client's company: `23503`, plain English, no ids. The `company_cleaners` row is locked `for share`, as in `save_client`.
  - Marking twice, or unmarking a cleaner who is not marked, is a no-op.
  - `revoke execute ... from public, anon; grant execute ... to authenticated`.
- **One component, `PreferredStar`** (`cleaning-jobs/components/`), used by both pickers:
  - preferred: filled blue star, always visible; a button that unmarks, only when the user may delete preferred cleaners (else a plain filled star);
  - not preferred: outline star button that marks, only when the user may create them and a client is chosen (else nothing). Hidden until the row is hovered (or the button has keyboard focus);
  - both sit in the same fixed 24 x 24 box (`.preferred-star-slot`), so they line up at the end of the row;
  - the click calls `stopPropagation` and `preventDefault`, so it does not tick the row's checkbox;
  - a failed call shows the database message with `message.error`.
- Permissions come from `useCan({ resource: 'preferred_cleaners', action: 'create' | 'delete' })`; the database still decides.
- After a change the hook calls Refine's `useInvalidate` for `preferred_cleaners` lists, so every star reloads.
- Locked cleaners in the Transfer ("No longer with the company") get no star.
- The assignee popup is one column of fixed height (200px, scrolls up and down, no sideways scroll), 240px wide. antd's `Checkbox.Group` wraps by default, which made a second column; `flex-wrap: nowrap` and `flex: none` on the items fix it.
- Page tests stub `PreferredStar` (`vi.mock`, renders the "Preferred cleaner" label when preferred) rather than mock `useCan` and the mutation.

## Out of scope

- Editing preferred cleaners on the Client page (unchanged; still `save_client`).
- A star in any other list (cleaners page, job Show page).
- Bulk marking, and undo after a click.

## Steps

0. **Baseline.** `git status --short`. Expect only unrelated files (`deno.lock`, plans). Do not run Prettier over whole folders: format only files you touch.
1. **Migration** `supabase/migrations/0062_set_client_preferred_cleaner.sql`: the function above (permission, client lookup, `for share` on `company_cleaners` then `insert ... on conflict do nothing` when marking, `delete` when unmarking, revoke and grant).
2. **pgTAP** `supabase/tests/database/set_client_preferred_cleaner.test.sql` (9 tests): anon refused; User refused; Admin marks; marking twice is fine; cleaner outside the company refused; unknown client refused; refused calls made no row; Admin unmarks; link gone.
   **Gate:** `pnpm db:reset && pnpm exec supabase test db`. **Expect:** `Result: PASS`, and `src/types/database.types.ts` now lists `set_client_preferred_cleaner`.
3. **API** `cleaning-jobs/api/setClientPreferredCleaner.ts` (takes the client, calls the RPC with `p_client_id`, `p_cleaner_id`, `p_preferred`, throws `new Error(error.message)`), with its test.
4. **Hook** `cleaning-jobs/hooks/useSetClientPreferredCleaner.ts` (`useMutation`; `onSuccess` calls `useInvalidate` with `{ resource: 'preferred_cleaners', invalidates: ['list'] }`), with its test.
5. **Component** `cleaning-jobs/components/PreferredStar.tsx`, `PreferredStar.css` and `PreferredStar.test.tsx` (marks on click; unmarks on click; filled star without a button when the user may not delete; nothing without a client; nothing when the user may not create).
6. **Transfer** (`CleanerAssignment.tsx`, `.css`): `render` returns `<span className="cleaner-transfer-item">` (flex, space-between, full width) with the name and tag on the left and `<PreferredStar clientId cleanerId preferred />` at the end; locked cleaners get no star.
7. **Popup** (`CleaningJobAssigneesSelect.tsx`, new `.css`): new optional prop `clientId`; each option label is a flex row, name left and `PreferredStar` at the end; the group has `className="assignee-checkboxes"` (column, no wrap, height 200px, `overflow-y: auto`); the wrapper `Flex` is 240px wide. `CleaningJobList.tsx` passes `clientId={record.client_id}`.
8. **Test stubs.** In `CleanerAssignment.test.tsx`, `CleaningJobCreate.test.tsx`, `.cleaners`, `.newClient`, `.save`, `CleaningJobEdit.test.tsx` and `CleaningJobList.test.tsx`, add above the first `vi.mock`: `vi.mock('@/features/cleaning-jobs/components/PreferredStar', () => ({ PreferredStar: ({ preferred }: { preferred: boolean }) => preferred ? <span aria-label="Preferred cleaner" /> : null }))`.
9. **Gate (full).** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`. **Expect:** no lint errors (one existing warning in `CleaningJobFilterBar.tsx`), no type errors, all tests pass (467 before the star test and the unmark tests; 254 in `src/features/cleaning-jobs`).
10. **Manual check** (`pnpm dev`, sign in as Admin): open Cleaning jobs, click an Assignee cell. Expect one column, 200px tall, scrolling; a blue star on a preferred cleaner; the outline star only on hover, in the same column as the blue one; clicking it fills it, clicking a blue star empties it, and neither ticks the checkbox. Sign in as User: stars show but cannot be clicked. Repeat in New job and Edit job (Transfer).

## Rollback

`drop function public.set_client_preferred_cleaner(uuid, uuid, boolean);` in a new migration (never edit an applied one), then `pnpm db:types`; delete the new files above and revert the edits in steps 6 to 8. Nothing else depends on the function; stars already saved stay in `preferred_cleaners`.

## Conventional commits

Branch: `feat/T3C-NNN-Preferred-Star-Toggle` from `main`.

1. `feat(db): add set_client_preferred_cleaner function` (migration, `src/types/database.types.ts`). Footer `Refs: T3C-NNN`.
2. `test(db): cover set_client_preferred_cleaner` (the pgTAP file).
3. `feat(web): mark and unmark a preferred cleaner with a star` (api, hook, `PreferredStar` and CSS, `CleanerAssignment`, `CleaningJobAssigneesSelect` and CSS, `CleaningJobList.tsx`, and their tests with the step 8 stubs). Code and tests share one commit: the existing page tests need the stubs, so a code-only commit would be red.
4. `docs(plans): record the preferred star toggle` (this file).

PR title: `feat(web): mark and unmark preferred cleaners with a star`
