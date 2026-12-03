# 0013 Feature sub-folders: hooks/ and utils/

- Ticket: T3C-NNN
- Plan: `.claude/plans/T3C-NNN-Feature-Hooks-Utils-Folders.md`
- Date: 2026-12-02
- Status: implemented

## Context

[0008](0008-Feature-Folders.md) kept data access, hooks and helpers loose at the feature root.
`cleaning-jobs/` reached 27 files there, `hooks.ts` held five hooks and `api.ts` mixed the filter
model with the fetchers. `roles.ts` sat in `users/` but guards every feature.

## Decision

- A feature may have `hooks/` (React hooks, one hook per file, each with its own test) and `utils/`
  (pure helpers, constants and query keys, with their tests) beside `pages/` and `components/`.
  `routes.tsx` stays at the root. A folder exists only when it holds a file.
- `api/` (data access): one fetcher or mutation per file (`api/fetchCleaningJobs.ts`), each with its
  own test beside it. Its input and output types live in the file that uses them, or in
  `api/types.ts` when several files share them. No barrel `index.ts`.
- Role ids and checks live in `src/shared/auth/roles.ts`.
- Import rules from 0008 are unchanged; no barrel files. A test that mocks a hook mocks that
  hook's own file.

## Consequences

- Import paths gain a segment, for example `@/features/cleaning-jobs/hooks/useCleaningJobs`.
- ADRs [0004](0004-Cleaning-Jobs-List-Function.md) and [0011](0011-Create-Cleaning-Job-Function.md)
  mention `hooks.ts`, `api.ts` helpers and `createJobPayload.ts` at the feature root; they are
  records and keep the old paths.
