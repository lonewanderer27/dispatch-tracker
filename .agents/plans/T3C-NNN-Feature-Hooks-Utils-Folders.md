# T3C-NNN Add `hooks/` and `utils/` folders to features, one hook per file

> **Implementer**: Follow the steps in order. Run every gate and compare with "Expect". Stop and report (do not fix) on any mismatch with the Facts or a gate's Expect. Do not `git add -A`, commit or push unless asked.

## Why

Feature roots mix data access (`api.ts`), React Query / form hooks, pure helpers and their tests. `cleaning-jobs/` has 27 loose files at its root, `hooks.ts` holds five hooks in one file with one 130-line test, and `api.ts` mixes the filter/query model with the RPC fetchers. Three new sub-folders sort the files by kind, next to the existing `pages/` and `components/`:

- `hooks/`: React hooks (`use*`), **one hook per file, each with its own test file**.
- `utils/`: pure, non-React helpers (formatters, builders, constants, predicates, query keys) and their tests.
- `api/`: data access, **one fetcher or mutation per file** (`api/fetchCleaningJobs.ts`), each with its own test beside it.

Each feature's `api.ts` becomes an `api/` folder with one fetcher or mutation per file and its own test, the same rule as `hooks/`. Data access stays inside its feature, per [0008](../../docs/architecture/0008-Feature-Folders.md). `roles.ts` is cross-cutting auth code, so it moves to `src/shared/auth/`.

## Facts (verified 2026-12-02)

1. All imports use the `@/features/<feature>/<file>` form (ESLint forbids `../`). No moved file uses a relative import of another moved file.
2. Loose files at feature roots (besides `api.ts`, `api.test.ts`, `routes.tsx`, `routes.test.tsx`):
   - `src/features/cleaners/`: `companyFilter.ts`, `companyFilter.test.ts`
   - `src/features/users/`: `roles.ts` (no test file)
   - `src/features/cleaning-jobs/`: `cleanerName(.test).ts`, `createJobError(.test).ts`, `createJobForm(.test).ts`, `createJobPayload(.test).ts`, `filterChips(.test).ts`, `hooks.ts`, `hooks.test.tsx`, `createCleaningJob.test.tsx`, `useInfiniteSelect.ts`, `useSaveReady.ts`, `useSaveReady.test.tsx`
3. `src/features/cleaning-jobs/hooks.ts` exports `useCleaningJobs`, `useCompleteAddress`, `useCleanersForCleaningJob`, `useCreateCleaningJob`, `useClientFeedbacks`. It also holds `STALE_TIME_MS` (30_000) and `cleaningJobKeys` (not exported). `hooks.test.tsx` covers the first three plus `useClientFeedbacks`; `createCleaningJob.test.tsx` has two `describe`s: `createCleaningJob` (the api fetcher, 3 tests) and `useCreateCleaningJob` (the hook, 2 tests).
4. `src/features/cleaning-jobs/api.ts` (171 lines): lines 1-5 imports, from `export type CleaningJobSortKey` to the closing `}` of `hasActiveFilters` is the filter/query model (types, `DATE_RANGE_LABELS`, `EMPTY_FILTERS`, `DEFAULT_QUERY`, `hasActiveFilters`), then `interface CleaningJobPage` and the five fetchers (`fetchCleaningJobs`, `fetchCompleteAddress`, `fetchCleanersForCleaningJob`, `fetchClientFeedbacks`, `createCleaningJob`).
5. Importers of the model from `@/features/cleaning-jobs/api`: `filterChips.ts`, `filterChips.test.ts`, `components/CleaningJobFilterBar.tsx`, `components/CleaningJobFilterBar.test.tsx`, `pages/CleaningJobList.tsx`, `pages/CleaningJobList.test.tsx` (model only), `hooks.ts` (model type + fetchers), `hooks.test.tsx` (`DEFAULT_QUERY`), `api.test.ts` (both). `api.test.ts` uses `EMPTY_FILTERS` at line ~100 inside a fetch test, so it still needs it after the `hasActiveFilters` describe leaves.
6. Hook importers: `components/FeedbackModal.tsx` (`useClientFeedbacks`), `pages/CleaningJobCreate.tsx` (`useCreateCleaningJob`), `pages/CleaningJobList.tsx` (`useCleaningJobs`). `vi.mock('@/features/cleaning-jobs/hooks', ...)` appears in: `components/FeedbackModal.test.tsx` (mocks `useClientFeedbacks`), `pages/CleaningJobCreate.test.tsx`, `.cleaners.test.tsx`, `.newClient.test.tsx`, `.save.test.tsx` (each mocks `useCreateCleaningJob` only), and `pages/CleaningJobList.test.tsx` (mocks `useCleaningJobs` **and** `useClientFeedbacks` in one factory, lines 15-26).
7. `src/features/users/roles.ts` importers: `src/app/providers/accessControlProvider.ts`, `src/app/providers/accessControlProvider.test.ts`, `src/features/users/pages/UserList.tsx`. `canChangeDispatchData` governs clients and contacts too.
8. Components: every component file already sits in `components/` or is a List/Create/Edit/Show/Dashboard page in `pages/`. **No component needs to move.** `areas`, `cleaning-statuses`, `cleaning-types`, `clients`, `companies`, `contacts`, `dashboard`, `items`, `profile` have no loose helper or hook, so they get no new folder.
9. `eslint.config.js` globs `src/features/<name>/**` and `src/shared/**`, so new sub-folders need no config change. `src/shared/` must not import a feature (`roles.ts` imports nothing from a feature; verify in Step 2).
10. Scripts: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format:check`.
11. (verified 2026-12-03, state at the start of Phase 4, i.e. after Phase 3) Feature `api.ts` files: `cleaning-jobs/api.ts` (`CleaningJobPage` and the five fetchers, 94 lines) with `cleaning-jobs/api.test.ts` (227 lines, 5 `describe`s: `fetchCleaningJobs` (4 tests), `fetchCompleteAddress` (2), `fetchCleanersForCleaningJob` (2), `fetchClientFeedbacks` (2), `createCleaningJob` (3), plus the `createPayload` const); `cleaners/api.ts` (53 lines: `NewCleanerInput`, `createCleanerWithCompanies`, `CleanerUpdateInput`, `updateCleanerWithCompanies`; no test file); `users/api.ts` (21 lines: `UpdateUserInput`, `updateUserProfile`) with `users/api.test.ts` (33 lines, one `describe`, 2 tests).
12. (verified 2026-12-03) Importers of the cleaners and users fetchers: `cleaners/pages/CleanerEdit.tsx` imports `updateCleanerWithCompanies`, `CleanerCreate.tsx` imports `createCleanerWithCompanies`; `CleanerEdit.test.tsx` and `CleanerCreate.test.tsx` mock `@/features/cleaners/api` (one function each); `users/pages/UserEdit.tsx` imports `updateUserProfile`. Hooks importing a fetcher: the five `cleaning-jobs/hooks/use*.ts` files (Phase 3).

## Decisions already made (do not reopen)

- Folder names are exactly `hooks/`, `utils/` and `api/`. Create one only where it gets a file.
- **One hook per file, named after the hook** (`hooks/useCleaningJobs.ts`), with its test beside it (`hooks/useCleaningJobs.test.tsx`). `hooks.ts` and `hooks.test.tsx` are deleted. The hook-less `createCleaningJob` api tests go to `api.test.ts`.
- Shared constants of the five hooks (`STALE_TIME_MS`, `cleaningJobKeys`) go to `utils/cleaningJobKeys.ts` and are exported.
- Each hook test file repeats its own 6-line `setup()` and `vi.mock('@/shared/supabase')`; no shared test helper (keeps `vi.mock` paths local and exact).
- `api.ts` keeps only `CleaningJobPage` and the five fetchers. The model moves to `utils/cleaningJobQuery.ts` (with `hasActiveFilters` and its test). Phase 4 then replaces `api.ts` with `api/` (below).
- `roles.ts` moves to `src/shared/auth/roles.ts` (not `users/utils/`). Writing a new `roles.test.ts` is not in scope.
- `utils/` also gets: `companyFilter`, `cleanerName`, `createJobError`, `createJobForm`, `createJobPayload`, `filterChips`, each with its test (names unchanged).
- `useInfiniteSelect.ts`, `useSaveReady.ts` and `useSaveReady.test.tsx` keep their names, move to `hooks/`.
- `routes.tsx` and `routes.test.tsx` stay at the feature root.
- `api.ts` and `api.test.ts` are replaced by an `api/` folder in every feature that has them (cleaning-jobs, cleaners, users). One file per function: `api/<functionName>.ts`, with `api/<functionName>.test.ts` beside it. Same rule as hooks. No barrel `index.ts`; importers and `vi.mock` paths name the specific file.
- A type used by one file lives in that file (`CleaningJobPage` stays unexported inside `api/fetchCleaningJobs.ts`; `UpdateUserInput` in `api/updateUserProfile.ts`). Types shared by the cleaners files go in `cleaners/api/types.ts` (`NewCleanerInput`, `CleanerUpdateInput`).
- Each test keeps its `describe` block from the old `api.test.ts` unchanged; only its imports change to the files it uses. Cleaners gets no test file (it had none).
- `git mv` for moves. No barrel `index.ts` (per 0008).
- The new ADR is `0013-Feature-Hooks-Utils-Folders.md`. `0012` is taken by the E2E ADR renumber in `T3C-NNN-Docs-And-Housekeeping.md`. If that plan is not yet applied, still use `0013`.
- Implemented plans and ADRs 0004 / 0011 keep their old paths (records).

**Open question (does not block):** `CleaningJobList.tsx` and `CleaningJobFilterBar.tsx` hold pure helpers (`CAD` formatter, sort-key mapping, option builders) that could join `utils/`. Separate ticket.

## Out of scope

- Moving or renaming components, pages, other `src/shared/` folders.
- Changing any code inside a moved file other than import paths and the explicit splits below.
- Pages calling `supabase` directly in `cleaners` / `users` (separate ticket).
- ESLint config changes.

## Steps

### Phase 1: move helpers and roles (one commit)

**Step 0: baseline**

```bash
pnpm lint && pnpm typecheck && pnpm test
```

Expect: all pass. Write down the test count. If anything fails, stop and report.

**Step 1: create folders and move files**

```bash
mkdir -p src/features/cleaners/utils src/features/cleaning-jobs/hooks src/features/cleaning-jobs/utils src/shared/auth
cd src/features
git mv cleaners/companyFilter.ts cleaners/companyFilter.test.ts cleaners/utils/
git mv cleaning-jobs/cleanerName.ts cleaning-jobs/cleanerName.test.ts cleaning-jobs/utils/
git mv cleaning-jobs/createJobError.ts cleaning-jobs/createJobError.test.ts cleaning-jobs/utils/
git mv cleaning-jobs/createJobForm.ts cleaning-jobs/createJobForm.test.ts cleaning-jobs/utils/
git mv cleaning-jobs/createJobPayload.ts cleaning-jobs/createJobPayload.test.ts cleaning-jobs/utils/
git mv cleaning-jobs/filterChips.ts cleaning-jobs/filterChips.test.ts cleaning-jobs/utils/
git mv cleaning-jobs/useInfiniteSelect.ts cleaning-jobs/useSaveReady.ts cleaning-jobs/useSaveReady.test.tsx cleaning-jobs/hooks/
git mv users/roles.ts ../shared/auth/roles.ts
cd ../..
```

Gate: `ls src/features/cleaners src/features/users src/shared/auth`
Expect: `cleaners`: `api.ts pages routes.tsx utils`; `users`: `api.test.ts api.ts pages routes.tsx`; `src/shared/auth`: `roles.ts`.

**Step 2: rewrite import and `vi.mock` paths**

Run from the repo root (macOS `sed -i ''`):

```bash
FILES=$(grep -rlE "@/features/(cleaners|cleaning-jobs|users)/" src)
for f in $FILES; do
  sed -i '' \
    -e "s#'@/features/cleaners/companyFilter'#'@/features/cleaners/utils/companyFilter'#g" \
    -e "s#'@/features/users/roles'#'@/shared/auth/roles'#g" \
    -e "s#'@/features/cleaning-jobs/cleanerName'#'@/features/cleaning-jobs/utils/cleanerName'#g" \
    -e "s#'@/features/cleaning-jobs/createJobError'#'@/features/cleaning-jobs/utils/createJobError'#g" \
    -e "s#'@/features/cleaning-jobs/createJobForm'#'@/features/cleaning-jobs/utils/createJobForm'#g" \
    -e "s#'@/features/cleaning-jobs/createJobPayload'#'@/features/cleaning-jobs/utils/createJobPayload'#g" \
    -e "s#'@/features/cleaning-jobs/filterChips'#'@/features/cleaning-jobs/utils/filterChips'#g" \
    -e "s#'@/features/cleaning-jobs/useInfiniteSelect'#'@/features/cleaning-jobs/hooks/useInfiniteSelect'#g" \
    -e "s#'@/features/cleaning-jobs/useSaveReady'#'@/features/cleaning-jobs/hooks/useSaveReady'#g" \
    "$f"
done
```

Gate (no stale paths):

```bash
grep -rnE "@/features/(cleaners/companyFilter|users/roles|cleaning-jobs/(cleanerName|createJobError|createJobForm|createJobPayload|filterChips|useInfiniteSelect|useSaveReady))'" src; echo "exit=$?"
grep -n "@/features" src/shared/auth/roles.ts; echo "exit=$?"
```

Expect: first prints nothing, `exit=1`; second prints nothing, `exit=1` (roles.ts imports no feature).

**Step 3: format touched files, then gate**

```bash
git diff --name-only HEAD -- src | xargs pnpm exec prettier --write
pnpm lint && pnpm typecheck && pnpm test
```

Expect: all pass, same test count as Step 0. (`hooks.ts` still exists and still passes: it imports `@/features/cleaning-jobs/api` and `.../utils/createJobPayload`, both valid.)

Commit (when asked): `refactor(web): move feature helpers into utils/ and roles to shared/auth`. Stage: `git add src`. Footer `Refs: T3C-NNN` + `Co-Authored-By`.

### Phase 2: split `api.ts` (one commit)

**Step 4: create `src/features/cleaning-jobs/utils/cleaningJobQuery.ts`** (in full):

```ts
// The Cleaning Jobs list's filter and query model. Pure data: no database calls.
export type CleaningJobSortKey = 'schedule' | 'client' | 'status' | 'cleaning_type' | 'rating'
type SortDirection = 'asc' | 'desc'
export type DateRangeKey =
  | 'all'
  | 'next_month'
  | 'current_week'
  | 'current_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'custom'

export const DATE_RANGE_LABELS: Record<DateRangeKey, string> = {
  all: 'All dates',
  next_month: 'Next month',
  current_week: 'Current week',
  current_month: 'Current month',
  last_3_months: 'Last 3 months',
  last_6_months: 'Last 6 months',
  custom: 'Custom range',
}

export interface CleaningJobFilters {
  cleanerIds: string[]
  companyIds: string[]
  clientIds: string[]
  cleaningTypeIds: string[]
  cleaningStatusIds: string[]
  feedbackSearch: string
  ratings: number[]
  dateRange: DateRangeKey
  /** Custom range only. Calendar days as YYYY-MM-DD, read in the user's time zone. */
  dateFrom: string | null
  dateTo: string | null
}

export interface CleaningJobQuery {
  filters: CleaningJobFilters
  sortBy: CleaningJobSortKey
  sortDir: SortDirection
  page: number
  pageSize: number
}

export const EMPTY_FILTERS: CleaningJobFilters = {
  cleanerIds: [],
  companyIds: [],
  clientIds: [],
  cleaningTypeIds: [],
  cleaningStatusIds: [],
  feedbackSearch: '',
  ratings: [],
  dateRange: 'all',
  dateFrom: null,
  dateTo: null,
}

export const DEFAULT_QUERY: CleaningJobQuery = {
  filters: EMPTY_FILTERS,
  sortBy: 'schedule',
  sortDir: 'desc',
  page: 1,
  pageSize: 10,
}

/** True when any filter is set. A feedback search of only spaces does not count. */
export function hasActiveFilters(filters: CleaningJobFilters): boolean {
  return (
    filters.cleanerIds.length > 0 ||
    filters.companyIds.length > 0 ||
    filters.clientIds.length > 0 ||
    filters.cleaningTypeIds.length > 0 ||
    filters.cleaningStatusIds.length > 0 ||
    filters.feedbackSearch.trim() !== '' ||
    filters.ratings.length > 0 ||
    filters.dateRange !== 'all'
  )
}
```

Gate: `grep -c "^export" src/features/cleaning-jobs/utils/cleaningJobQuery.ts && grep -c "^export" src/features/cleaning-jobs/api.ts`
Expect: `8` for the new file; for `api.ts` the count of its `export` lines is at least 13 (8 model exports plus 5 fetchers; the model is removed in Step 5). If the model in `api.ts` differs from the file above (extra or changed exports), stop and report.

**Step 5: remove the model from `api.ts`.** Run this Python (deletes from `export type CleaningJobSortKey` up to, not including, `interface CleaningJobPage`, and fixes the imports):

```bash
python3 - <<'EOF'
p = 'src/features/cleaning-jobs/api.ts'
s = open(p).read()
a = s.index('export type CleaningJobSortKey')
b = s.index('interface CleaningJobPage')
s = s[:a] + s[b:]
old = "import { CreateJobError } from '@/features/cleaning-jobs/utils/createJobError'\nimport type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'\n"
new = old + "import type { CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'\n"
assert old in s
s = s.replace(old, new)
open(p, 'w').write(s)
EOF
sed -n 1,12p src/features/cleaning-jobs/api.ts
```

Expect: top of file is the comment line, the five imports (the last one `CleaningJobQuery`), a blank line, then `interface CleaningJobPage {`. If `assert` fails, stop and report.

**Step 6: update importers of the model.** The six files below import only the model from `api`; one `sed` fixes them:

```bash
sed -i '' "s#'@/features/cleaning-jobs/api'#'@/features/cleaning-jobs/utils/cleaningJobQuery'#g" \
  src/features/cleaning-jobs/utils/filterChips.ts \
  src/features/cleaning-jobs/utils/filterChips.test.ts \
  src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx \
  src/features/cleaning-jobs/components/CleaningJobFilterBar.test.tsx \
  src/features/cleaning-jobs/pages/CleaningJobList.tsx \
  src/features/cleaning-jobs/pages/CleaningJobList.test.tsx
```

`hooks.ts` and `hooks.test.tsx` are deleted in Phase 3, but must compile until then. Edit `src/features/cleaning-jobs/hooks.ts`: find

```ts
  fetchCompleteAddress,
  type CleaningJobQuery,
} from '@/features/cleaning-jobs/api'
```

replace with

```ts
  fetchCompleteAddress,
} from '@/features/cleaning-jobs/api'
import type { CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
```

Edit `src/features/cleaning-jobs/hooks.test.tsx`: find `import { DEFAULT_QUERY } from '@/features/cleaning-jobs/api'` replace with `import { DEFAULT_QUERY } from '@/features/cleaning-jobs/utils/cleaningJobQuery'`.

**Step 7: split `api.test.ts`.**

(a) In `src/features/cleaning-jobs/api.test.ts` find the import block

```ts
import {
  DEFAULT_QUERY,
  EMPTY_FILTERS,
  fetchCleanersForCleaningJob,
  fetchCleaningJobs,
  fetchClientFeedbacks,
  fetchCompleteAddress,
  hasActiveFilters,
} from '@/features/cleaning-jobs/api'
```

replace with

```ts
import {
  createCleaningJob,
  fetchCleanersForCleaningJob,
  fetchCleaningJobs,
  fetchClientFeedbacks,
  fetchCompleteAddress,
} from '@/features/cleaning-jobs/api'
import { DEFAULT_QUERY, EMPTY_FILTERS } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { CreateJobError } from '@/features/cleaning-jobs/utils/createJobError'
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'
```

(b) Delete the whole `describe('hasActiveFilters', ...)` block (from `describe('hasActiveFilters', () => {` to its closing `})`, plus the blank line after it).

(c) Append at the end of the file (blank line first):

```ts
const createPayload: CreateCleaningJobPayload = {
  schedule: '2026-12-01T16:00:00.000Z',
  company_id: 'co1',
  cleaning_type_ids: ['ct1'],
  est_hours: 3,
  rate: 150,
  notes: null,
  cleaner_ids: [],
  client: { id: 'cl1' },
  contact: { id: 'k1' },
  property: { id: 'p1' },
}

describe('createCleaningJob', () => {
  it('calls create_cleaning_job once with the payload and returns the new id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'job-1', error: null }) }
    const id = await createCleaningJob(client as unknown as AppSupabaseClient, createPayload)
    expect(id).toBe('job-1')
    expect(client.rpc).toHaveBeenCalledTimes(1)
    expect(client.rpc).toHaveBeenCalledWith('create_cleaning_job', { p_payload: createPayload })
  })

  it('throws the database error message', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Choose at least one cleaning type', code: '22023' },
      }),
    }
    await expect(
      createCleaningJob(client as unknown as AppSupabaseClient, createPayload),
    ).rejects.toThrow('Choose at least one cleaning type')
  })

  it('keeps the database error code for the message shown to the user', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Choose at least one cleaning type', code: '22023' },
      }),
    }
    const error = await createCleaningJob(
      client as unknown as AppSupabaseClient,
      createPayload,
    ).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(CreateJobError)
    expect((error as CreateJobError).code).toBe('22023')
  })
})
```

(d) Create `src/features/cleaning-jobs/utils/cleaningJobQuery.test.ts` (in full):

```ts
import { describe, expect, it } from 'vitest'
import { EMPTY_FILTERS, hasActiveFilters } from '@/features/cleaning-jobs/utils/cleaningJobQuery'

describe('hasActiveFilters', () => {
  it('is false for the empty filters and for a blank search', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, feedbackSearch: '   ' })).toBe(false)
  })

  it('is true when any filter is set', () => {
    expect(hasActiveFilters({ ...EMPTY_FILTERS, ratings: [5] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, cleanerIds: ['k1'] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, cleaningStatusIds: ['s1'] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, feedbackSearch: 'oven' })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, dateRange: 'current_week' })).toBe(true)
  })
})
```

(e) In `src/features/cleaning-jobs/createCleaningJob.test.tsx`, delete the `describe('createCleaningJob', ...)` block only (the 3 api tests). It keeps compiling until Phase 3 removes the file; remove now-unused imports only if lint demands (`createCleaningJob`, `CreateJobError`, `AppSupabaseClient`).

**Gate (phase 2)**

```bash
git diff --name-only HEAD -- src | xargs pnpm exec prettier --write
pnpm lint && pnpm typecheck && pnpm test
```

Expect: all pass; test count equals Step 0 (3 api tests and the `hasActiveFilters` tests moved, none lost). Fix only unused-import lint errors in `createCleaningJob.test.tsx`; stop and report anything else.

Commit (when asked): `refactor(web): split cleaning jobs query model out of api.ts`. Stage: `git add src`. Footer `Refs: T3C-NNN`.

### Phase 3: one hook per file (one commit)

**Step 8: create `src/features/cleaning-jobs/utils/cleaningJobKeys.ts`** (in full):

```ts
import type { CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'

/** Cached results stay fresh for 30 seconds, then refresh in the background when used again. */
export const STALE_TIME_MS = 30_000

/** React Query keys for every cleaning-jobs query. `all` is what a save invalidates. */
export const cleaningJobKeys = {
  all: ['cleaning-jobs'] as const,
  list: (query: CleaningJobQuery, timeZone: string) =>
    [...cleaningJobKeys.all, 'list', query, timeZone] as const,
  address: (propertyId: string | undefined) =>
    [...cleaningJobKeys.all, 'address', propertyId] as const,
  cleaners: (cleaningJobId: string | undefined) =>
    [...cleaningJobKeys.all, 'cleaners', cleaningJobId] as const,
  feedbacks: (cleaningJobId: string | undefined) =>
    [...cleaningJobKeys.all, 'feedbacks', cleaningJobId] as const,
}
```

**Step 9: create the five hook files** (in full).

`src/features/cleaning-jobs/hooks/useCleaningJobs.ts`:

```ts
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchCleaningJobs } from '@/features/cleaning-jobs/api'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import type { CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { supabase } from '@/shared/supabase'

/** get_cleaning_jobs. Keeps the previous page on screen while the next one loads. */
export function useCleaningJobs(query: CleaningJobQuery, timeZone: string, enabled = true) {
  return useQuery({
    queryKey: cleaningJobKeys.list(query, timeZone),
    queryFn: () => fetchCleaningJobs(supabase, query, timeZone),
    enabled,
    staleTime: STALE_TIME_MS,
    placeholderData: keepPreviousData,
  })
}
```

`src/features/cleaning-jobs/hooks/useCompleteAddress.ts`:

```ts
import { useQuery } from '@tanstack/react-query'
import { fetchCompleteAddress } from '@/features/cleaning-jobs/api'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** get_complete_address_for_property_id. Does nothing until a property id is given. */
export function useCompleteAddress(propertyId: string | undefined) {
  return useQuery({
    queryKey: cleaningJobKeys.address(propertyId),
    queryFn: () => fetchCompleteAddress(supabase, propertyId ?? ''),
    enabled: propertyId !== undefined,
    staleTime: STALE_TIME_MS,
  })
}
```

`src/features/cleaning-jobs/hooks/useCleanersForCleaningJob.ts`:

```ts
import { useQuery } from '@tanstack/react-query'
import { fetchCleanersForCleaningJob } from '@/features/cleaning-jobs/api'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** get_cleaners_for_cleaning_job_id. Does nothing until a job id is given. */
export function useCleanersForCleaningJob(cleaningJobId: string | undefined) {
  return useQuery({
    queryKey: cleaningJobKeys.cleaners(cleaningJobId),
    queryFn: () => fetchCleanersForCleaningJob(supabase, cleaningJobId ?? ''),
    enabled: cleaningJobId !== undefined,
    staleTime: STALE_TIME_MS,
  })
}
```

`src/features/cleaning-jobs/hooks/useCreateCleaningJob.ts`:

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createCleaningJob } from '@/features/cleaning-jobs/api'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'
import { supabase } from '@/shared/supabase'

/** create_cleaning_job. After a save, every cached list of cleaning jobs is refreshed. */
export function useCreateCleaningJob() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateCleaningJobPayload) => createCleaningJob(supabase, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all }),
  })
}
```

`src/features/cleaning-jobs/hooks/useClientFeedbacks.ts`:

```ts
import { useQuery } from '@tanstack/react-query'
import { fetchClientFeedbacks } from '@/features/cleaning-jobs/api'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** get_client_feedbacks_for_cleaning_job_id. Does nothing until a job id is given. */
export function useClientFeedbacks(cleaningJobId: string | undefined) {
  return useQuery({
    queryKey: cleaningJobKeys.feedbacks(cleaningJobId),
    queryFn: () => fetchClientFeedbacks(supabase, cleaningJobId ?? ''),
    enabled: cleaningJobId !== undefined,
    staleTime: STALE_TIME_MS,
  })
}
```

**Step 10: create the five test files** (in full). Each starts with the same preamble; it is repeated on purpose (see Decisions).

`src/features/cleaning-jobs/hooks/useCleaningJobs.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useCleaningJobs } from '@/features/cleaning-jobs/hooks/useCleaningJobs'
import { DEFAULT_QUERY } from '@/features/cleaning-jobs/utils/cleaningJobQuery'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return wrapper
}

describe('useCleaningJobs', () => {
  it('calls get_cleaning_jobs and returns the rows and the total', async () => {
    rpc.mockResolvedValue({ data: [{ id: 'j1', total_count: 7 }], error: null })
    const { result } = renderHook(() => useCleaningJobs(DEFAULT_QUERY, 'UTC'), {
      wrapper: setup(),
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(rpc).toHaveBeenCalledWith(
      'get_cleaning_jobs',
      expect.objectContaining({ p_time_zone: 'UTC', p_sort_by: 'schedule' }),
    )
    expect(result.current.data?.total).toBe(7)
  })

  it('does not call the database while disabled', () => {
    renderHook(() => useCleaningJobs(DEFAULT_QUERY, 'UTC', false), { wrapper: setup() })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('asks again when the time zone changes', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    const wrapper = setup()
    const { result, rerender } = renderHook(
      ({ zone }: { zone: string }) => useCleaningJobs(DEFAULT_QUERY, zone),
      { wrapper, initialProps: { zone: 'UTC' } },
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    rerender({ zone: 'Australia/Sydney' })
    await waitFor(() => {
      expect(rpc).toHaveBeenCalledTimes(2)
    })
  })
})
```

Note: the old file relied on `rpc` call counts across tests; check whether `vitest` config uses `clearMocks`/`mockReset`. If a test fails on `not.toHaveBeenCalled()` because of call history, **stop and report** (do not add resets); the old file had the same structure so it should pass.

`src/features/cleaning-jobs/hooks/useCompleteAddress.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return wrapper
}

describe('useCompleteAddress', () => {
  it('calls get_complete_address_for_property_id', async () => {
    rpc.mockResolvedValue({ data: '1 Test St', error: null })
    const { result } = renderHook(() => useCompleteAddress('p1'), { wrapper: setup() })
    await waitFor(() => {
      expect(result.current.data).toBe('1 Test St')
    })
    expect(rpc).toHaveBeenCalledWith('get_complete_address_for_property_id', {
      p_property_id: 'p1',
    })
  })

  it('does nothing without a property id', () => {
    renderHook(() => useCompleteAddress(undefined), { wrapper: setup() })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('shares one cached request between two components', async () => {
    rpc.mockResolvedValue({ data: '1 Test St', error: null })
    const wrapper = setup()
    const first = renderHook(() => useCompleteAddress('p1'), { wrapper })
    await waitFor(() => {
      expect(first.result.current.isSuccess).toBe(true)
    })
    const second = renderHook(() => useCompleteAddress('p1'), { wrapper })
    expect(second.result.current.data).toBe('1 Test St')
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
```

`src/features/cleaning-jobs/hooks/useCleanersForCleaningJob.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useCleanersForCleaningJob } from '@/features/cleaning-jobs/hooks/useCleanersForCleaningJob'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return wrapper
}

describe('useCleanersForCleaningJob', () => {
  it('calls get_cleaners_for_cleaning_job_id', async () => {
    const rows = [{ cleaner_id: 'c1', full_name: 'Zed Adams' }]
    rpc.mockResolvedValue({ data: rows, error: null })
    const { result } = renderHook(() => useCleanersForCleaningJob('j1'), { wrapper: setup() })
    await waitFor(() => {
      expect(result.current.data).toEqual(rows)
    })
    expect(rpc).toHaveBeenCalledWith('get_cleaners_for_cleaning_job_id', {
      p_cleaning_job_id: 'j1',
    })
  })

  it('does nothing without a job id', () => {
    renderHook(() => useCleanersForCleaningJob(undefined), { wrapper: setup() })
    expect(rpc).not.toHaveBeenCalled()
  })
})
```

`src/features/cleaning-jobs/hooks/useClientFeedbacks.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useClientFeedbacks } from '@/features/cleaning-jobs/hooks/useClientFeedbacks'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return wrapper
}

describe('useClientFeedbacks', () => {
  it('calls get_client_feedbacks_for_cleaning_job_id', async () => {
    const rows = [
      { id: 'f1', rating: 5, feedback: 'Great', created_at: '2026-12-05T10:00:00+00:00' },
    ]
    rpc.mockResolvedValue({ data: rows, error: null })
    const { result } = renderHook(() => useClientFeedbacks('j1'), { wrapper: setup() })
    await waitFor(() => {
      expect(result.current.data).toEqual(rows)
    })
    expect(rpc).toHaveBeenCalledWith('get_client_feedbacks_for_cleaning_job_id', {
      p_cleaning_job_id: 'j1',
    })
  })

  it('does nothing without a job id and reports an error from the database', async () => {
    renderHook(() => useClientFeedbacks(undefined), { wrapper: setup() })
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockResolvedValue({ data: null, error: { message: 'denied' } })
    const { result } = renderHook(() => useClientFeedbacks('j1'), { wrapper: setup() })
    await waitFor(() => {
      expect(result.current.error?.message).toBe('denied')
    })
  })
})
```

`src/features/cleaning-jobs/hooks/useCreateCleaningJob.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useCreateCleaningJob } from '@/features/cleaning-jobs/hooks/useCreateCleaningJob'
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'

const rpc = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/shared/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}))

const payload: CreateCleaningJobPayload = {
  schedule: '2026-12-01T16:00:00.000Z',
  company_id: 'co1',
  cleaning_type_ids: ['ct1'],
  est_hours: 3,
  rate: 150,
  notes: null,
  cleaner_ids: [],
  client: { id: 'cl1' },
  contact: { id: 'k1' },
  property: { id: 'p1' },
}

describe('useCreateCleaningJob', () => {
  it('saves the job and refreshes the cached job lists', async () => {
    rpc.mockResolvedValue({ data: 'job-2', error: null })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useCreateCleaningJob(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(payload)
    })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(rpc).toHaveBeenCalledWith('create_cleaning_job', { p_payload: payload })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cleaning-jobs'] })
  })

  it('reports the error and does not refresh the lists when the save fails', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: 'new row violates row-level security policy' },
    })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useCreateCleaningJob(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(payload).catch(() => undefined)
    })

    await waitFor(() => {
      expect(result.current.isError).toBe(true)
    })
    expect(result.current.error?.message).toBe('new row violates row-level security policy')
    expect(invalidate).not.toHaveBeenCalled()
  })
})
```

**Step 11: delete the old files and point importers at the new hook files.**

```bash
git rm src/features/cleaning-jobs/hooks.ts src/features/cleaning-jobs/hooks.test.tsx src/features/cleaning-jobs/createCleaningJob.test.tsx
```

Then edit (find / replace, each string occurs once in its file):

| File | Find | Replace |
|---|---|---|
| `components/FeedbackModal.tsx` | `from '@/features/cleaning-jobs/hooks'` | `from '@/features/cleaning-jobs/hooks/useClientFeedbacks'` |
| `components/FeedbackModal.test.tsx` | `vi.mock('@/features/cleaning-jobs/hooks', () => ({` | `vi.mock('@/features/cleaning-jobs/hooks/useClientFeedbacks', () => ({` |
| `pages/CleaningJobCreate.tsx` | `from '@/features/cleaning-jobs/hooks'` | `from '@/features/cleaning-jobs/hooks/useCreateCleaningJob'` |
| `pages/CleaningJobCreate.test.tsx` | `vi.mock('@/features/cleaning-jobs/hooks', () => ({` | `vi.mock('@/features/cleaning-jobs/hooks/useCreateCleaningJob', () => ({` |
| `pages/CleaningJobCreate.cleaners.test.tsx` | same as above | same as above |
| `pages/CleaningJobCreate.newClient.test.tsx` | same as above | same as above |
| `pages/CleaningJobCreate.save.test.tsx` | same as above | same as above |
| `pages/CleaningJobList.tsx` | `from '@/features/cleaning-jobs/hooks'` | `from '@/features/cleaning-jobs/hooks/useCleaningJobs'` |

(all paths relative to `src/features/cleaning-jobs/`).

`pages/CleaningJobList.test.tsx`: find

```tsx
vi.mock('@/features/cleaning-jobs/hooks', () => ({
  useCleaningJobs: (...args: unknown[]) => useCleaningJobs(...args) as unknown,
  useClientFeedbacks: () => ({
```

replace with

```tsx
vi.mock('@/features/cleaning-jobs/hooks/useCleaningJobs', () => ({
  useCleaningJobs: (...args: unknown[]) => useCleaningJobs(...args) as unknown,
}))
vi.mock('@/features/cleaning-jobs/hooks/useClientFeedbacks', () => ({
  useClientFeedbacks: () => ({
```

(the rest of the original factory, ending `}),\n}))`, stays and now closes the second mock).

**Gate (phase 3)**

```bash
grep -rn "cleaning-jobs/hooks'" src; echo "exit=$?"
ls src/features/cleaning-jobs src/features/cleaning-jobs/hooks src/features/cleaning-jobs/utils
git diff --name-only HEAD -- src | xargs pnpm exec prettier --write
pnpm lint && pnpm typecheck && pnpm test && pnpm format:check
```

Expect: grep prints nothing, `exit=1`. `cleaning-jobs`: `api.test.ts api.ts components hooks pages routes.test.tsx routes.tsx utils`. `hooks`: `useCleanersForCleaningJob(.test.tsx|.ts) useCleaningJobs(...) useClientFeedbacks(...) useCompleteAddress(...) useCreateCleaningJob(...) useInfiniteSelect.ts useSaveReady(.test.tsx|.ts)`. Lint, typecheck, vitest pass; test count equals Step 0 (the `createCleaningJob` api tests now run in `api.test.ts`, the hook tests in their own files, `hasActiveFilters` in `cleaningJobQuery.test.ts`). `format:check` may flag untouched files such as `.vitest/`; only files under `src/` must be clean.

Commit (when asked): `refactor(web): split cleaning job hooks into one file each`. Stage: `git add src`. Footer `Refs: T3C-NNN`.

### Phase 4: one file per api function (one commit)

Starts from the Phase 3 state. Each feature's `api.ts` becomes an `api/` folder. The scripts slice the existing code, so nothing is retyped; the markers must match exactly once or the script stops.

**Step 12: generate the per-function source files.** Reads the current `api.ts` files and writes the new files. The old files stay until Step 13.

```bash
python3 - <<'PYEOF'
import os
R = 'src/features/'

def read(p): return open(p).read()
def cut(s, a, b=None):
    assert s.count(a) == 1, a
    i = s.index(a)
    j = len(s)
    if b is not None:
        assert s.count(b) == 1, b
        j = s.index(b)
    return s[i:j].strip() + '\n'
def write(p, text):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    assert not os.path.exists(p), p
    open(p, 'w').write(text)
    print('wrote', p)

cj = read(R + 'cleaning-jobs/api.ts')
A = '/** Calls get_complete_address'
B = '/** Calls get_cleaners_for_cleaning_job_id'
C = '/** Calls get_client_feedbacks'
D = '/**\n * Calls create_cleaning_job'
d = R + 'cleaning-jobs/api/'
write(d + 'fetchCleaningJobs.ts', """import type { AppSupabaseClient } from '@/shared/supabase'
import type { CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import type { CleaningJobListRow } from '@/types/db'

""" + cut(cj, 'interface CleaningJobPage', A))
write(d + 'fetchCompleteAddress.ts', """import type { AppSupabaseClient } from '@/shared/supabase'

""" + cut(cj, A, B))
write(d + 'fetchCleanersForCleaningJob.ts', """import type { AppSupabaseClient } from '@/shared/supabase'
import type { JobCleaner } from '@/types/db'

""" + cut(cj, B, C))
write(d + 'fetchClientFeedbacks.ts', """import type { AppSupabaseClient } from '@/shared/supabase'
import type { ClientFeedback } from '@/types/db'

""" + cut(cj, C, D))
write(d + 'createCleaningJob.ts', """import type { AppSupabaseClient } from '@/shared/supabase'
import { CreateJobError } from '@/features/cleaning-jobs/utils/createJobError'
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'

""" + cut(cj, D))

cl = read(R + 'cleaners/api.ts')
ci = cut(cl, 'export interface NewCleanerInput', '/**\n * Calls create_and_assign_cleaners')
cu = cut(cl, 'export interface CleanerUpdateInput', '/**\n * Calls update_cleaner')
d = R + 'cleaners/api/'
write(d + 'types.ts', ci + '\n' + cu)
write(d + 'createCleanerWithCompanies.ts', """import type { AppSupabaseClient } from '@/shared/supabase'
import type { NewCleanerInput } from '@/features/cleaners/api/types'

""" + cut(cl, '/**\n * Calls create_and_assign_cleaners', 'export interface CleanerUpdateInput'))
write(d + 'updateCleanerWithCompanies.ts', """import type { AppSupabaseClient } from '@/shared/supabase'
import type { CleanerUpdateInput } from '@/features/cleaners/api/types'

""" + cut(cl, '/**\n * Calls update_cleaner'))

us = read(R + 'users/api.ts')
write(R + 'users/api/updateUserProfile.ts', """import type { AppSupabaseClient } from '@/shared/supabase'

""" + cut(us, 'export interface UpdateUserInput'))
PYEOF
```

Gate: `ls src/features/cleaning-jobs/api src/features/cleaners/api src/features/users/api`
Expect: `cleaning-jobs/api`: `createCleaningJob.ts fetchClientFeedbacks.ts fetchCleaningJobs.ts fetchCleanersForCleaningJob.ts fetchCompleteAddress.ts`; `cleaners/api`: `createCleanerWithCompanies.ts types.ts updateCleanerWithCompanies.ts`; `users/api`: `updateUserProfile.ts`. The script prints one `wrote` line per file (9 lines). An assert failure means a marker moved: stop and report.

**Step 13: generate the per-function test files, then delete the old api files.**

```bash
python3 - <<'PYEOF'
import os
R = 'src/features/'

def read(p): return open(p).read()
def cut(s, a, b=None):
    assert s.count(a) == 1, a
    i = s.index(a)
    j = len(s)
    if b is not None:
        assert s.count(b) == 1, b
        j = s.index(b)
    return s[i:j].strip() + '\n'
def write(p, head, body):
    assert not os.path.exists(p), p
    open(p, 'w').write(head.strip() + '\n\n' + body)
    print('wrote', p)

VI = "import { describe, expect, it, vi } from 'vitest'"
AS = "import type { AppSupabaseClient } from '@/shared/supabase'"

t = read(R + 'cleaning-jobs/api.test.ts')
A = "describe('fetchCompleteAddress'"
B = "describe('fetchCleanersForCleaningJob'"
C = "describe('fetchClientFeedbacks'"
D = "const createPayload"
d = R + 'cleaning-jobs/api/'
write(d + 'fetchCleaningJobs.test.ts', VI + '\n' + AS + """
import { fetchCleaningJobs } from '@/features/cleaning-jobs/api/fetchCleaningJobs'
import { DEFAULT_QUERY, EMPTY_FILTERS } from '@/features/cleaning-jobs/utils/cleaningJobQuery'""",
      cut(t, "describe('fetchCleaningJobs'", A))
write(d + 'fetchCompleteAddress.test.ts', VI + '\n' + AS + """
import { fetchCompleteAddress } from '@/features/cleaning-jobs/api/fetchCompleteAddress'""",
      cut(t, A, B))
write(d + 'fetchCleanersForCleaningJob.test.ts', VI + '\n' + AS + """
import { fetchCleanersForCleaningJob } from '@/features/cleaning-jobs/api/fetchCleanersForCleaningJob'""",
      cut(t, B, C))
write(d + 'fetchClientFeedbacks.test.ts', VI + '\n' + AS + """
import { fetchClientFeedbacks } from '@/features/cleaning-jobs/api/fetchClientFeedbacks'""",
      cut(t, C, D))
write(d + 'createCleaningJob.test.ts', VI + '\n' + AS + """
import { createCleaningJob } from '@/features/cleaning-jobs/api/createCleaningJob'
import { CreateJobError } from '@/features/cleaning-jobs/utils/createJobError'
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'""",
      cut(t, D))

u = read(R + 'users/api.test.ts')
write(R + 'users/api/updateUserProfile.test.ts', VI + '\n' + AS + """
import { updateUserProfile } from '@/features/users/api/updateUserProfile'""",
      cut(u, 'const input = {'))
PYEOF
git rm src/features/cleaning-jobs/api.ts src/features/cleaning-jobs/api.test.ts src/features/cleaners/api.ts src/features/users/api.ts src/features/users/api.test.ts
```

(Use `git rm -f` only if these files still carry uncommitted edits from an earlier phase; after the Phase 3 commit a plain `git rm` works.)

Gate: `ls src/features/cleaning-jobs/api src/features/users/api`
Expect: `cleaning-jobs/api` has 10 files: the 5 `.ts` from Step 12 and 5 `.test.ts` (`createCleaningJob`, `fetchCleanersForCleaningJob`, `fetchCleaningJobs`, `fetchClientFeedbacks`, `fetchCompleteAddress`). `users/api`: `updateUserProfile.test.ts updateUserProfile.ts`. The 9 `wrote` lines appear in Step 12 and 6 here.

**Step 14: repoint importers and mocks.** Each find string occurs once in its file.

| File (under `src/features/`) | Find | Replace |
|---|---|---|
| `cleaning-jobs/hooks/useCleaningJobs.ts` | `from '@/features/cleaning-jobs/api'` | `from '@/features/cleaning-jobs/api/fetchCleaningJobs'` |
| `cleaning-jobs/hooks/useCompleteAddress.ts` | same find | `from '@/features/cleaning-jobs/api/fetchCompleteAddress'` |
| `cleaning-jobs/hooks/useCleanersForCleaningJob.ts` | same find | `from '@/features/cleaning-jobs/api/fetchCleanersForCleaningJob'` |
| `cleaning-jobs/hooks/useClientFeedbacks.ts` | same find | `from '@/features/cleaning-jobs/api/fetchClientFeedbacks'` |
| `cleaning-jobs/hooks/useCreateCleaningJob.ts` | same find | `from '@/features/cleaning-jobs/api/createCleaningJob'` |
| `cleaners/pages/CleanerCreate.tsx` | `from '@/features/cleaners/api'` | `from '@/features/cleaners/api/createCleanerWithCompanies'` |
| `cleaners/pages/CleanerEdit.tsx` | `from '@/features/cleaners/api'` | `from '@/features/cleaners/api/updateCleanerWithCompanies'` |
| `cleaners/pages/CleanerCreate.test.tsx` | `vi.mock('@/features/cleaners/api', () => ({` | `vi.mock('@/features/cleaners/api/createCleanerWithCompanies', () => ({` |
| `cleaners/pages/CleanerEdit.test.tsx` | `vi.mock('@/features/cleaners/api', () => ({` | `vi.mock('@/features/cleaners/api/updateCleanerWithCompanies', () => ({` |
| `users/pages/UserEdit.tsx` | `from '@/features/users/api'` | `from '@/features/users/api/updateUserProfile'` |

Then format the touched folders and gate:

```bash
pnpm exec prettier --write src/features/cleaning-jobs/api src/features/cleaners/api src/features/users/api src/features/cleaning-jobs/hooks src/features/cleaners/pages/CleanerCreate.tsx src/features/cleaners/pages/CleanerEdit.tsx src/features/cleaners/pages/CleanerCreate.test.tsx src/features/cleaners/pages/CleanerEdit.test.tsx src/features/users/pages/UserEdit.tsx
grep -rnE "features/(cleaning-jobs|cleaners|users)/api'" src; echo "exit=$?"
pnpm lint && pnpm typecheck && pnpm test
```

Expect: grep prints nothing, `exit=1`. Lint and typecheck pass. Vitest: 61 files and the same test count as Step 0 (the 5 `api.test.ts` describes and the 2 users tests moved, none lost). If `tsc` reports an unused import in a generated test, remove only that import line.

Commit (when asked): `refactor(web): split feature api.ts into one file per function`. Stage: `git add src`. Footer `Refs: T3C-NNN`.

### Phase 5: docs (one commit)

**Step 15: README layout block.** Find (line ~83):

```
    api.ts, hooks.ts, *.ts     data access (takes the client as an argument), React Query hooks, helpers
```

Replace with:

```
    api/                       data access, one function per file (takes the client as an argument), with its own test
    hooks/                     React hooks, one per file (use*.ts) with its own test
    utils/                     pure helpers (formatters, builders, predicates, constants, query keys) and their tests
```

Find `    supabase.ts                typed client and AppSupabaseClient` and add a line after it:

```
    auth/                      role ids and role checks (roles.ts), used by the access control provider and pages
```

In item 5 of the "add a new table" list (line ~103) find `any other component goes in `src/features/<table>/components/`)` and replace with `any other component goes in `src/features/<table>/components/`, hooks in `hooks/` (one per file), pure helpers in `utils/`; add a folder only when it has a file)`.

**Step 16: AGENTS.md.** In the "Follow the feature-folder layout" bullet find `and its data access, hooks and helpers at the feature root.` and replace with `` `hooks/` (React hooks, one hook per file with its own test), `utils/` (pure helpers and their tests) and `api/` (data access, one function per file with its own test) at the feature root. Create `hooks/`, `utils/` or `api/` only when the feature has a file for it. Role checks used across features live in `src/shared/auth/`. ``

**Step 17: ADR.** Create `docs/architecture/0013-Feature-Hooks-Utils-Folders.md` (in full):

```markdown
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
```

Gate: `pnpm exec prettier --check README.md AGENTS.md docs/architecture/0013-Feature-Hooks-Utils-Folders.md`
Expect: "All matched files use Prettier code style!"

Commit (when asked): `docs(agents): document hooks and utils feature folders`; stage `README.md AGENTS.md docs/architecture/0013-Feature-Hooks-Utils-Folders.md`; footer `Refs: T3C-NNN`.

## Rollback

Each phase is its own commit: `git revert <commit>` in reverse order (5, 4, 3, 2, 1). Before the commit exists, `git restore --staged --worktree src` plus deleting the newly created files undoes it.

## Conventional commits

1. `refactor(web): move feature helpers into utils/ and roles to shared/auth`. Files: `src/`. Footer: `Refs: T3C-NNN`.
2. `refactor(web): split cleaning jobs query model out of api.ts`. Files: `src/features/cleaning-jobs`. Footer: `Refs: T3C-NNN`.
3. `refactor(web): split cleaning job hooks into one file each`. Files: `src/features/cleaning-jobs`. Footer: `Refs: T3C-NNN`.
4. `refactor(web): split feature api.ts into one file per function`. Files: `src/features/cleaning-jobs`, `src/features/cleaners`, `src/features/users`. Footer: `Refs: T3C-NNN`.
5. `docs(agents): document hooks, utils and api feature folders`. Files: `README.md`, `AGENTS.md`, `docs/architecture/0013-Feature-Hooks-Utils-Folders.md`. Footer: `Refs: T3C-NNN`.

(Code and tests share a commit here because each moved file travels with its test; a split would leave red commits.)

Branch: `refactor/T3C-NNN-Feature-Hooks-Utils-Folders`
PR title: `refactor(web): add hooks and utils folders to features`
