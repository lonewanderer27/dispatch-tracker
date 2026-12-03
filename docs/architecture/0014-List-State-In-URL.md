# 0014 List state in the URL

- Ticket: T3C-F38
- Plan: `.claude/plans/T3C-F38-All-Lists-Filter-URL-Query.md`
- Date: 2026-12-03
- Status: accepted

## Context

A list's filters, search text, sort and page lived partly in React state. Refresh, Back and a shared
link lost them. Refine's `useTable` keeps search, filters, sort and page in the URL when it is given
`syncWithLocation: true`. Most lists did this; Cleaning Jobs (which reads through an RPC, not
`useTable`) and the cleaners company filter did not.

## Decision

- Every list keeps its filters, search text, sort and page in the URL query.
- A Refine list sets `syncWithLocation: true` on its `useTable` call.
- A list with its own state uses `useSearchParams` from `react-router`, and the helpers in
  `src/shared/url/` (`readList`, `writeList`, `isUuid`, `useUrlIdList`) for comma-separated lists.
- A value equal to its default is not written, so the default view has a clean URL. A bad value falls
  back to its default and never throws.
- Each change pushes a history entry, so Back restores the previous view.
- `src/shared/url/listsSyncWithLocation.test.ts` fails when a feature list calls `useTable` without
  `syncWithLocation: true`.

## Consequences

- A new list must set `syncWithLocation: true`, or the guard test fails.
- Parameter names are part of a list's behaviour: changing one breaks old bookmarks, so rename one only
  with a fallback.
- Cleaning Jobs keeps its own param names (see `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.ts`).
- Option ids that no longer exist show as the raw id or as `Unknown`; the user clears them.
