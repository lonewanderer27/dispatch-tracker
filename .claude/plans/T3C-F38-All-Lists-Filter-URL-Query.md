# T3C-F38 All lists: keep filters and search terms in the URL query

> **Status: Draft, not approved.**
>
> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.
>
> **Phases.** Phase 1 (Steps 0 to 2) adds the shared URL helpers. Phase 2 (Steps 3 to 5) moves the Cleaning Jobs list onto the URL. Phase 3 (Step 6) moves the cleaner company filter onto the URL. Phase 4 (Steps 8 to 9) adds the guard test, the per-list refresh tests and the convention. Phase 5 (Step 10) adds the Playwright test. No database change.

## Why

Source: ticket `T3C-F38` "Filter URL Query". The ticket has no detail beyond its title. This plan first applies it to every list in the web app, not only Cleaning Jobs.

- Story: "As a dispatcher, I want the filters and search terms of every list in the page URL, so that I can refresh, bookmark, share a link, or press Back without losing the list I was looking at."
- Acceptance:
  - On every list page, each filter and the search text are read from the URL query when the page opens.
  - Changing a filter or the search updates the URL. Back and Forward restore the earlier view.
  - A list with no URL params shows its default view, and its URL stays clean (a value equal to its default is not written).
  - A bad value in the URL falls back to the default (or is dropped). It never crashes a page.
  - Refresh keeps the filters, the search text, the sort and the page.
  - A new list cannot ship without this: a guard test fails if a Refine list does not sync with the location.

## Facts (verified 2026-12-03)

Branch at the time of writing: `main` (HEAD `c538ae3`, subject `docs(plans): commit plan for docs housekeeping`). Working tree has untracked plans of other tickets and `deno.lock` modified; do not touch them. Architecture ADRs run to `0013`; the next free number is `0014`.

1. **Lists that already keep their state in the URL.** Refine's `useTable` with `syncWithLocation: true` writes the sort, the page, the page size and the search and filter params to the URL. These lists set it today:

   | List file | `syncWithLocation` line | Search box | Other filter |
   | --- | --- | --- | --- |
   | `src/features/areas/pages/AreaList.tsx` | 10 | yes (`SearchBar`, `searchFilters` on `name`, `description`) | none |
   | `src/features/cleaners/pages/CleanerList.tsx` | 25 | yes (`searchFilters` on the three name fields) | **company multi-select, NOT in the URL** (Fact 3) |
   | `src/features/cleaning-statuses/pages/CleaningStatusList.tsx` | 27 | no | none |
   | `src/features/cleaning-types/pages/CleaningTypeList.tsx` | 8 | no | none |
   | `src/features/clients/pages/ClientList.tsx` | 11 | yes (`searchFilters` on `name`) | none |
   | `src/features/companies/pages/CompanyList.tsx` | 8 | no | none |
   | `src/features/contacts/pages/ContactList.tsx` | 10 | yes (`searchFilters`) | none |
   | `src/features/items/pages/ItemList.tsx` | 10 | yes (`searchFilters` on `name`, `description`) | none |
   | `src/features/users/pages/UserList.tsx` | 9 | no | none |

   The search lists use `filters: { defaultBehavior: 'replace' }` and `SearchBar` with `filters` (which reads the words back from the URL). Their search text is already in the URL. **No change needed** for these nine, apart from the guard test in Step 8.

2. **Cleaning Jobs is not in the URL.** `src/features/cleaning-jobs/pages/CleaningJobList.tsx` holds the whole query in React state: `const [query, setQuery] = useState<CleaningJobQuery>(DEFAULT_QUERY)` (line 50). It does not use `useTable` (it calls the `get_cleaning_jobs` RPC through `hooks/useCleaningJobs.ts`), so Refine's sync does not apply. Its query shape lives in `src/features/cleaning-jobs/utils/cleaningJobQuery.ts`: `CleaningJobQuery { filters, sortBy, sortDir, page, pageSize }`; `CleaningJobFilters { cleanerIds, companyIds, clientIds, cleaningTypeIds, cleaningStatusIds, feedbackSearch, ratings, dateRange, dateFrom, dateTo }`. `DEFAULT_QUERY`, `EMPTY_FILTERS` and `DATE_RANGE_LABELS` are exported there. `SortDirection` is **not** exported. `CleaningJobSortKey` is exported (`schedule | client | status | cleaning_type | rating`).

3. **Cleaners company filter is not in the URL.** `src/features/cleaners/pages/CleanerList.tsx` line 18: `const [companyFilter, setCompanyFilter] = useState<string[]>([])`. The filter runs in the browser: `matchesCompanyFilter(cleaner, companyFilter)` from `src/features/cleaners/utils/companyFilter.ts`, where `NO_COMPANY = 'none'` is the special value for "No company" and every other value is a company uuid. `CleanerList` line 1 is `import { useState } from 'react'`, used only for this line.

4. **Other lists have no filter state.** `CleaningStatusList` keeps an edit `draft` (`useState`, line 34), which is not a filter and stays as it is.

5. **Router.** `react-router` 7 (`package.json`). The app uses Refine's `routerProvider` and `<Routes>` in `src/app/App.tsx`. `App.tsx:37` sets `syncWithLocation: true` globally. A component outside a `<Router>` cannot call `useSearchParams`, so every render in a test needs a `MemoryRouter`.

6. **Shared code.** `src/shared/search/searchFilters.ts` (`searchFilters`, `searchText`) and `src/shared/search/SearchBar.tsx` are used by the five search lists. There is **no** shared URL helper yet: `src/shared/` has `auth/ brand/ cleaner/ color-motif/ company/ maps/ search/ time-zone/ ui/` and no `url/`.

7. **Test counts** (for the Expect lines):
   - `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx` renders `render(<CleaningJobList />)` **19 times**.
   - `src/features/cleaners/pages/CleanerList.test.tsx` renders `<CleanerList />` **7 times** (`render(<CleanerList />)`, no indentation). It mocks `@refinedev/antd` and `antd`'s `App.useApp`. It does **not** mock `react-router`.
   - `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx` has the feedback search `aria-label="Search feedback"` (line 210) and `key={value.feedbackSearch === '' ? 'empty' : 'set'}` (line 215).

8. **E2E.** `e2e/cleaning-jobs.spec.ts` has the signed-in `test.use({ storageState: AUTH.user })`, the helpers `openCleaningJobs(page)` and `dataRows(page)`, and skipped placeholders (do not touch them). `e2e/*.spec.ts` already holds 13 `test(` calls, over the 12-test target in `AGENTS.md`.

9. **Data.** Seed cleaning jobs are almost all `Done`. Status ids are UUIDs, for example `10000000-0000-0000-0000-000000000004` (Done) and `...0001` (Booked).

10. **Types.** `@types/node` is in `devDependencies` (`package.json:50`), so a Vitest file may use `node:fs` and `node:url`.

## Decisions already made (do not reopen)

- **Refine lists keep using `useTable` with `syncWithLocation: true`.** No change to the nine lists in Fact 1.
- **Lists without Refine (Cleaning Jobs) use `useSearchParams` from `react-router`.** No new dependency.
- **Shared helpers in `src/shared/url/`**, because two features (Cleaning Jobs and Cleaners) need them (ADR 0008 rule):
  - `urlParams.ts`: pure helpers `isUuid`, `readList`, `writeList` for comma-separated params.
  - `useUrlIdList.ts`: one hook, `useUrlIdList(name, accept)`, that keeps a comma-separated list in one param and keeps the other params.
- **Cleaning Jobs keeps its own pure module** `utils/cleaningJobUrlQuery.ts` (`parseQuery`, `serializeQuery`) and hook `hooks/useCleaningJobUrlQuery.ts`. It uses `readList` and `writeList` for its id lists.
- **Parameter names for Cleaning Jobs** (fixed write order):

  | Param | Meaning | Format | Written when |
  | --- | --- | --- | --- |
  | `range` | date range | a `DateRangeKey` | not `all` |
  | `from`, `to` | custom range days | `YYYY-MM-DD` | `range=custom` and the date is set |
  | `q` | feedback search | text | not empty after trim |
  | `cleaner`, `company`, `status`, `client`, `type` | id filters | comma-separated uuids | list not empty |
  | `rating` | ratings | comma-separated integers 0 to 5 | list not empty |
  | `sort` | sort column | a `CleaningJobSortKey` | not `schedule` |
  | `dir` | sort direction | `asc` or `desc` | not `desc` |
  | `page` | page | integer 1 or more | not `1` |
  | `size` | page size | `10`, `25` or `50` | not `10` |

- **Cleaners company filter** uses the param `company`, with the same format as Cleaning Jobs (`none` or uuids, comma-separated). Bad values are dropped.
- **Bad values fall back to the default, silently**, one param at a time. A bad id in a list is dropped; the good ids stay. The URL is not rewritten on load; it changes at the next user change.
- **Every change pushes a history entry** (no `replace`), so Back works.
- **Cleaning Jobs writes the whole query** and drops params it does not know. Its `useCleaningJobUrlQuery` replaces the query string; the cleaners hook only changes its own param and keeps the others (Refine's params such as `current`, `pageSize`, `filters[...]` and `sorters` must survive).
- **Option ids that no longer exist** (a deleted company or status) show as the chip or tag text the page already uses (`Unknown` or the raw id). The user clears them. No extra handling.
- **A convention and an ADR.** This is a cross-feature rule, so it gets [0014 List state in the URL](../../docs/architecture/0014-List-State-In-URL.md) and one line in `AGENTS.md`.
- **Enforced by a test**, not only by review: Step 8's guard test fails when a feature's Refine list has no `syncWithLocation: true`.
- **Every list has a refresh test** (Step 8b): rendering the page at a URL, unmounting it and rendering it again at the same URL gives the same page text and the same table or query options. Vitest is the only automated check for lists other than Cleaning Jobs.
- **Limit of the Vitest refresh test.** The Refine lists are mocked in Vitest, so it cannot prove that Refine itself reads the URL. That is covered by the guard test (Step 8), the manual cleaners check (Step 7) and, for Cleaning Jobs only, the real reload in the Playwright test (Step 10).
- **E2E is for Cleaning Jobs only.** No Playwright test is added for any other list.

### Open questions (do not block)

1. **Refine and the cleaners company param.** Refine's `syncWithLocation` writes the search and sort params to the URL. This plan assumes Refine keeps an unknown param such as `company` when it writes. Vitest mocks Refine, so Step 6 cannot prove this. Step 9 does not cover cleaners either. **Check it by hand** in Step 6 (the manual check there). If Refine drops `company`, **stop and report**; do not change Refine's behaviour in this ticket.
2. The e2e suite is over its target (Fact 8). This plan adds one test (Step 10) and does not trim others. The owner decides what to trim.
3. The pages do not clamp `page` to the last page. `?page=999` shows an empty table. Out of scope.
4. A company deleted while its filter is in a bookmarked URL shows its raw uuid in the cleaners filter. Acceptable for now.

## Out of scope

- Any database or migration change.
- `CleaningStatusList` (no filters; its `draft` is an edit buffer, not a filter).
- Lists that already pass Fact 1 (except the guard test that checks them).
- Saved views, a "Copy link" button, time zone in the URL, keeping the Cleaning Jobs sort keys (`schedule`, `client`, `status`, `cleaning_type`, `rating`) unchanged.
- Refine's own `useTable` options, `App.tsx`, `README.md`.
- Fixing any failing test that was already failing before Step 0.

## Steps

### Phase 1: shared URL helpers

#### Step 0. Branch and baseline

```bash
git switch main
git switch -c feat/T3C-F38-All-Lists-Filter-URL-Query
pnpm vitest run src/features/cleaning-jobs src/features/cleaners src/shared/search
```

**Expect:** the branch is created from `main`; every file in those folders passes. Write the file and test counts down. If anything fails, **stop and report**.

Check the Facts:

```bash
grep -c "render(<CleaningJobList />)" src/features/cleaning-jobs/pages/CleaningJobList.test.tsx
grep -c "<CleanerList />" src/features/cleaners/pages/CleanerList.test.tsx
grep -n "useState<CleaningJobQuery>(DEFAULT_QUERY)" src/features/cleaning-jobs/pages/CleaningJobList.tsx
grep -n "useState<string\[\]>(\[\])" src/features/cleaners/pages/CleanerList.tsx
grep -rn "syncWithLocation: true" src/features --include=*.tsx | grep -v test | wc -l
ls src/shared/url 2>&1
```

**Expect:** `19`; `7`; one line for `CleaningJobList.tsx:50`; one line for `CleanerList.tsx:18`; `9`; `ls` says `No such file or directory`. Any other result: **stop and report**.

#### Step 1. Create `src/shared/url/urlParams.ts`

Full file:

```ts
// Helpers for list state kept in URL search params. Pure, so easy to test. A list is written as
// comma-separated values in one param; an empty list is not written, so a default view has a clean URL.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True for a uuid such as a company, status or cleaner id. */
export function isUuid(value: string): boolean {
  return UUID.test(value)
}

/**
 * The values of a comma-separated param that pass `accept`, with duplicates removed, in URL order.
 * A missing param gives an empty list.
 */
export function readList(
  params: URLSearchParams,
  name: string,
  accept: (value: string) => boolean,
): string[] {
  const raw = params.get(name) ?? ''
  const values = raw.split(',').filter((value) => value !== '' && accept(value))
  return [...new Set(values)]
}

/**
 * Sets a comma-separated param, or removes it when the list is empty. Mutates and returns `params`,
 * so the caller passes a copy.
 */
export function writeList(
  params: URLSearchParams,
  name: string,
  values: readonly string[],
): URLSearchParams {
  if (values.length === 0) params.delete(name)
  else params.set(name, values.join(','))
  return params
}
```

**Gate:** `pnpm typecheck`
**Expect:** no errors.

#### Step 2. Create `src/shared/url/useUrlIdList.ts`

Full file:

```ts
// One comma-separated list kept in one URL param (for example ?company=a,b). Only that param is
// changed; every other param, including Refine's, stays as it is.
import { useSearchParams } from 'react-router'
import { readList, writeList } from '@/shared/url/urlParams'

/** `accept` decides which values the URL may hold; anything else is dropped on read. */
export function useUrlIdList(
  name: string,
  accept: (value: string) => boolean,
): [string[], (values: string[]) => void] {
  const [params, setParams] = useSearchParams()
  const values = readList(params, name, accept)
  const setValues = (next: string[]) => {
    setParams((previous) => writeList(new URLSearchParams(previous), name, next))
  }
  return [values, setValues]
}
```

**Gate:** `pnpm typecheck && pnpm lint`
**Expect:** both pass.

**Commit point (Phase 1, code):** commit 2 in "Conventional commits".

#### Step 3. Tests for the shared helpers

**3a.** Create `src/shared/url/urlParams.test.ts`. Full file:

```ts
import { describe, expect, it } from 'vitest'
import { isUuid, readList, writeList } from '@/shared/url/urlParams'

const A = '10000000-0000-0000-0000-000000000001'
const B = '10000000-0000-0000-0000-000000000004'
const anything = () => true

describe('isUuid', () => {
  it('accepts a uuid and rejects other text', () => {
    expect(isUuid(A)).toBe(true)
    expect(isUuid('nope')).toBe(false)
    expect(isUuid('')).toBe(false)
  })
})

describe('readList', () => {
  it('returns an empty list when the param is missing', () => {
    expect(readList(new URLSearchParams(''), 'status', anything)).toEqual([])
  })

  it('splits on commas, drops rejected and empty values, and removes duplicates', () => {
    const params = new URLSearchParams(`status=${A},,nope,${B},${A}`)
    expect(readList(params, 'status', isUuid)).toEqual([A, B])
  })
})

describe('writeList', () => {
  it('sets the param comma-separated', () => {
    expect(writeList(new URLSearchParams(), 'status', [A, B]).toString()).toBe(`status=${A}%2C${B}`)
  })

  it('removes the param when the list is empty, and keeps other params', () => {
    const params = new URLSearchParams(`status=${A}&page=2`)
    expect(writeList(params, 'status', []).toString()).toBe('page=2')
  })
})
```

Note: `URLSearchParams.toString()` encodes the comma as `%2C`; the first `writeList` test expects that encoding.

**3b.** Create `src/shared/url/useUrlIdList.test.tsx`. Full file:

```tsx
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { isUuid } from '@/shared/url/urlParams'
import { useUrlIdList } from '@/shared/url/useUrlIdList'

const A = '10000000-0000-0000-0000-000000000001'
const B = '10000000-0000-0000-0000-000000000004'

function setup(url: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  )
  return renderHook(
    () => ({ list: useUrlIdList('company', isUuid), location: useLocation() }),
    { wrapper },
  )
}

describe('useUrlIdList', () => {
  it('reads the list from the URL', () => {
    const { result } = setup(`/cleaners?company=${A}`)
    expect(result.current.list[0]).toEqual([A])
  })

  it('writes the list to the URL and keeps the other params', () => {
    const { result } = setup('/cleaners?page=2')
    act(() => {
      result.current.list[1]([A, B])
    })
    expect(result.current.location.search).toBe(`?page=2&company=${A}%2C${B}`)
    expect(result.current.list[0]).toEqual([A, B])
  })

  it('removes its param when the list is cleared, and keeps the other params', () => {
    const { result } = setup(`/cleaners?page=2&company=${A}`)
    act(() => {
      result.current.list[1]([])
    })
    expect(result.current.location.search).toBe('?page=2')
  })
})
```

**Gate:** `pnpm vitest run src/shared/url`
**Expect:** 8 tests pass in 2 files: 5 in `urlParams.test.ts` (1 `isUuid`, 2 `readList`, 2 `writeList`) and 3 in `useUrlIdList.test.tsx`.

**Commit point:** commit 3 in "Conventional commits".

### Phase 2: Cleaning Jobs

#### Step 4. Create `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.ts`

Full file:

```ts
// Turns the Cleaning Jobs query (filters, sort, page) into URL search params and back. Pure, so it is
// easy to test. A value equal to its default is not written, so the default list has a clean URL.
// A bad value in a URL falls back to its default; it never throws.
import {
  DATE_RANGE_LABELS,
  DEFAULT_QUERY,
  EMPTY_FILTERS,
  type CleaningJobFilters,
  type CleaningJobQuery,
  type CleaningJobSortKey,
  type DateRangeKey,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { isUuid, readList, writeList } from '@/shared/url/urlParams'

export const PAGE_SIZES: readonly number[] = [10, 25, 50]

const SORT_KEYS: readonly CleaningJobSortKey[] = [
  'schedule',
  'client',
  'status',
  'cleaning_type',
  'rating',
]
const DATE_RANGE_KEYS = Object.keys(DATE_RANGE_LABELS) as DateRangeKey[]
const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The id filters: field in the filters, its URL param, and the write order. */
const ID_PARAMS: {
  field: 'cleanerIds' | 'companyIds' | 'cleaningStatusIds' | 'clientIds' | 'cleaningTypeIds'
  param: string
}[] = [
  { field: 'cleanerIds', param: 'cleaner' },
  { field: 'companyIds', param: 'company' },
  { field: 'cleaningStatusIds', param: 'status' },
  { field: 'clientIds', param: 'client' },
  { field: 'cleaningTypeIds', param: 'type' },
]

const isRating = (value: string) => /^[0-5]$/.test(value)

/** A real calendar day as YYYY-MM-DD, else null ("2026-02-31" is not real). */
function readDay(params: URLSearchParams, name: string): string | null {
  const raw = params.get(name)
  if (raw === null || !DAY.test(raw)) return null
  const parsed = new Date(`${raw}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) return null
  return raw
}

function readPositiveInt(params: URLSearchParams, name: string): number | null {
  const raw = params.get(name)
  if (raw === null || !/^\d{1,6}$/.test(raw)) return null
  const value = Number(raw)
  return value >= 1 ? value : null
}

/** Reads a query from URL params. Anything missing or invalid becomes its default. */
export function parseQuery(params: URLSearchParams): CleaningJobQuery {
  const rangeParam = params.get('range')
  const dateRange = DATE_RANGE_KEYS.find((key) => key === rangeParam) ?? EMPTY_FILTERS.dateRange
  const sortParam = params.get('sort')
  const dirParam = params.get('dir')
  const size = readPositiveInt(params, 'size')
  const filters: CleaningJobFilters = {
    cleanerIds: readList(params, 'cleaner', isUuid),
    companyIds: readList(params, 'company', isUuid),
    clientIds: readList(params, 'client', isUuid),
    cleaningTypeIds: readList(params, 'type', isUuid),
    cleaningStatusIds: readList(params, 'status', isUuid),
    feedbackSearch: params.get('q') ?? '',
    ratings: readList(params, 'rating', isRating).map(Number),
    dateRange,
    dateFrom: dateRange === 'custom' ? readDay(params, 'from') : null,
    dateTo: dateRange === 'custom' ? readDay(params, 'to') : null,
  }
  return {
    filters,
    sortBy: SORT_KEYS.find((key) => key === sortParam) ?? DEFAULT_QUERY.sortBy,
    sortDir: dirParam === 'asc' || dirParam === 'desc' ? dirParam : DEFAULT_QUERY.sortDir,
    page: readPositiveInt(params, 'page') ?? DEFAULT_QUERY.page,
    pageSize: size !== null && PAGE_SIZES.includes(size) ? size : DEFAULT_QUERY.pageSize,
  }
}

/** Writes a query as URL params. Defaults are left out; the order of params is fixed. */
export function serializeQuery(query: CleaningJobQuery): URLSearchParams {
  const { filters } = query
  const params = new URLSearchParams()
  if (filters.dateRange !== 'all') params.set('range', filters.dateRange)
  if (filters.dateRange === 'custom') {
    if (filters.dateFrom) params.set('from', filters.dateFrom)
    if (filters.dateTo) params.set('to', filters.dateTo)
  }
  if (filters.feedbackSearch.trim() !== '') params.set('q', filters.feedbackSearch.trim())
  for (const { field, param } of ID_PARAMS) writeList(params, param, filters[field])
  writeList(params, 'rating', filters.ratings.map(String))
  if (query.sortBy !== DEFAULT_QUERY.sortBy) params.set('sort', query.sortBy)
  if (query.sortDir !== DEFAULT_QUERY.sortDir) params.set('dir', query.sortDir)
  if (query.page !== DEFAULT_QUERY.page) params.set('page', String(query.page))
  if (query.pageSize !== DEFAULT_QUERY.pageSize) params.set('size', String(query.pageSize))
  return params
}
```

**Gate:** `pnpm typecheck`
**Expect:** no errors. (If TypeScript rejects a line, **stop and report**; do not change `utils/cleaningJobQuery.ts`.)

#### Step 5. Create `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.test.ts` and the hook

**5a.** Create `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.test.ts`. Full file:

```ts
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_QUERY,
  type CleaningJobQuery,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { parseQuery, serializeQuery } from '@/features/cleaning-jobs/utils/cleaningJobUrlQuery'

const DONE = '10000000-0000-0000-0000-000000000004'
const BOOKED = '10000000-0000-0000-0000-000000000001'

function parse(search: string) {
  return parseQuery(new URLSearchParams(search))
}

describe('parseQuery', () => {
  it('returns the default query for an empty URL', () => {
    expect(parse('')).toEqual(DEFAULT_QUERY)
  })

  it('reads every filter, the sort, the page and the page size', () => {
    const query = parse(
      `range=custom&from=2026-11-01&to=2026-11-30&q=oven&status=${DONE},${BOOKED}` +
        `&rating=5,4&sort=client&dir=asc&page=3&size=25`,
    )
    expect(query).toEqual<CleaningJobQuery>({
      filters: {
        ...DEFAULT_QUERY.filters,
        dateRange: 'custom',
        dateFrom: '2026-11-01',
        dateTo: '2026-11-30',
        feedbackSearch: 'oven',
        cleaningStatusIds: [DONE, BOOKED],
        ratings: [5, 4],
      },
      sortBy: 'client',
      sortDir: 'asc',
      page: 3,
      pageSize: 25,
    })
  })

  it('reads the cleaner, company, client and type id lists', () => {
    const { filters } = parse(`cleaner=${DONE}&company=${BOOKED}&client=${DONE}&type=${BOOKED}`)
    expect(filters.cleanerIds).toEqual([DONE])
    expect(filters.companyIds).toEqual([BOOKED])
    expect(filters.clientIds).toEqual([DONE])
    expect(filters.cleaningTypeIds).toEqual([BOOKED])
  })

  it('drops bad ids and duplicates but keeps the good ones', () => {
    expect(parse(`status=nope,${DONE},${DONE},,1234`).filters.cleaningStatusIds).toEqual([DONE])
  })

  it('falls back to the default for a bad range, sort, direction, page and size', () => {
    expect(parse('range=forever&sort=foo&dir=up&page=abc&size=7')).toEqual(DEFAULT_QUERY)
    expect(parse('page=0').page).toBe(1)
    expect(parse('page=-2').page).toBe(1)
    expect(parse('size=100').pageSize).toBe(10)
  })

  it('keeps only whole ratings from 0 to 5', () => {
    expect(parse('rating=0,3,6,x,2.5,3').filters.ratings).toEqual([0, 3])
  })

  it('ignores from and to unless the range is custom', () => {
    const { filters } = parse('range=current_week&from=2026-11-01&to=2026-11-30')
    expect(filters.dateRange).toBe('current_week')
    expect(filters.dateFrom).toBeNull()
    expect(filters.dateTo).toBeNull()
  })

  it('rejects a custom day that is not a real date', () => {
    const { filters } = parse('range=custom&from=2026-02-31&to=11/30/2026')
    expect(filters.dateRange).toBe('custom')
    expect(filters.dateFrom).toBeNull()
    expect(filters.dateTo).toBeNull()
  })
})

describe('serializeQuery', () => {
  it('writes nothing for the default query', () => {
    expect(serializeQuery(DEFAULT_QUERY).toString()).toBe('')
  })

  it('writes only the values that differ from the default, in a fixed order', () => {
    const query: CleaningJobQuery = {
      filters: {
        ...DEFAULT_QUERY.filters,
        dateRange: 'custom',
        dateFrom: '2026-11-01',
        dateTo: null,
        feedbackSearch: '  oven ',
        cleaningStatusIds: [DONE],
        ratings: [5],
      },
      sortBy: 'status',
      sortDir: 'asc',
      page: 2,
      pageSize: 50,
    }
    expect(serializeQuery(query).toString()).toBe(
      `range=custom&from=2026-11-01&q=oven&status=${DONE}&rating=5&sort=status&dir=asc&page=2&size=50`,
    )
  })

  it('does not write the sort when only the direction differs from the default', () => {
    expect(serializeQuery({ ...DEFAULT_QUERY, sortDir: 'asc' }).toString()).toBe('dir=asc')
  })

  it('round-trips: parse(serialize(query)) gives the query back', () => {
    const query: CleaningJobQuery = {
      filters: {
        ...DEFAULT_QUERY.filters,
        cleanerIds: [DONE, BOOKED],
        clientIds: [BOOKED],
        ratings: [0, 5],
        dateRange: 'last_3_months',
      },
      sortBy: 'rating',
      sortDir: 'asc',
      page: 4,
      pageSize: 25,
    }
    expect(parseQuery(serializeQuery(query))).toEqual(query)
  })
})
```

**Gate:** `pnpm vitest run src/features/cleaning-jobs/utils/cleaningJobUrlQuery.test.ts`
**Expect:** 12 tests pass (8 in `parseQuery`, 4 in `serializeQuery`).

**5b.** Create `src/features/cleaning-jobs/hooks/useCleaningJobUrlQuery.ts`. Full file:

```ts
// The Cleaning Jobs query (filters, sort, page) kept in the URL, so refresh, Back and shared links
// work. Same shape as useState: [query, setQuery]. Writes replace the whole query string.
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { parseQuery, serializeQuery } from '@/features/cleaning-jobs/utils/cleaningJobUrlQuery'

export function useCleaningJobUrlQuery(): [CleaningJobQuery, (next: CleaningJobQuery) => void] {
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => parseQuery(params), [params])
  const setQuery = useCallback(
    (next: CleaningJobQuery) => {
      setParams(serializeQuery(next))
    },
    [setParams],
  )
  return [query, setQuery]
}
```

**5c.** Create `src/features/cleaning-jobs/hooks/useCleaningJobUrlQuery.test.tsx`. Full file:

```tsx
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { DEFAULT_QUERY } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { useCleaningJobUrlQuery } from '@/features/cleaning-jobs/hooks/useCleaningJobUrlQuery'

const DONE = '10000000-0000-0000-0000-000000000004'

function setup(url: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  )
  return renderHook(() => ({ url: useCleaningJobUrlQuery(), location: useLocation() }), { wrapper })
}

describe('useCleaningJobUrlQuery', () => {
  it('reads the query from the URL', () => {
    const { result } = setup(`/cleaning-jobs?status=${DONE}&page=2`)
    const [query] = result.current.url
    expect(query.filters.cleaningStatusIds).toEqual([DONE])
    expect(query.page).toBe(2)
  })

  it('writes a change to the URL, and the next read sees it', () => {
    const { result } = setup('/cleaning-jobs')
    const [query, setQuery] = result.current.url
    act(() => {
      setQuery({ ...query, filters: { ...query.filters, cleaningStatusIds: [DONE] }, page: 1 })
    })
    expect(result.current.location.search).toBe(`?status=${DONE}`)
    expect(result.current.url[0].filters.cleaningStatusIds).toEqual([DONE])
  })

  it('clears the URL when the query goes back to the default', () => {
    const { result } = setup(`/cleaning-jobs?status=${DONE}`)
    act(() => {
      result.current.url[1](DEFAULT_QUERY)
    })
    expect(result.current.location.search).toBe('')
  })
})
```

**Gate:** `pnpm vitest run src/features/cleaning-jobs/hooks/useCleaningJobUrlQuery.test.tsx`
**Expect:** 3 tests pass.

#### Step 6a. Wire the Cleaning Jobs page and the filter bar

**6a-1.** `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, three find/replace pairs.

Find:
```
  type CleaningJobFilters,
  type CleaningJobQuery,
  type CleaningJobSortKey,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
```
Replace:
```
  type CleaningJobFilters,
  type CleaningJobSortKey,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
```

Find:
```
import { useCleaningJobs } from '@/features/cleaning-jobs/hooks/useCleaningJobs'
```
Replace:
```
import { useCleaningJobs } from '@/features/cleaning-jobs/hooks/useCleaningJobs'
import { useCleaningJobUrlQuery } from '@/features/cleaning-jobs/hooks/useCleaningJobUrlQuery'
```

Find:
```
  const [query, setQuery] = useState<CleaningJobQuery>(DEFAULT_QUERY)
```
Replace:
```
  // The filters, sort and page live in the URL (T3C-F38), so refresh, Back and shared links work.
  const [query, setQuery] = useCleaningJobUrlQuery()
```

(`useState` stays: `feedbackJob` uses it. `DEFAULT_QUERY` stays: `handleChange` uses it.)

**6a-2.** `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx`, one pair.

Find:
```
          key={value.feedbackSearch === '' ? 'empty' : 'set'}
```
Replace:
```
          key={value.feedbackSearch}
```

**Gate:** `pnpm typecheck && pnpm lint`
**Expect:** both pass. (The list test is red until Step 6b; that is expected here. Do not commit between Step 6a and Step 6b.)

#### Step 6b. Update `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`

**6b-1.** Find:
```
import type { ReactNode } from 'react'
```
Replace:
```
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
```

**6b-2.** Find:
```
function lastQuery(): CleaningJobQuery {
```
Replace:
```
/** Shows the current URL query so a test can read what the page wrote. */
function LocationProbe() {
  return <output data-testid="search">{useLocation().search}</output>
}

/** The list inside a router, opened at `url`. The list reads its query from the URL. */
function renderList(url = '/cleaning-jobs') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <CleaningJobList />
      <LocationProbe />
    </MemoryRouter>,
  )
}

function lastQuery(): CleaningJobQuery {
```

**6b-3.** Replace **all 19** occurrences. Use the Edit tool with `replace_all: true`.

Find: `render(<CleaningJobList />)`
Replace: `renderList()`

**6b-4.** Import `DEFAULT_QUERY`. Find:
```
import type { CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
```
Replace:
```
import { DEFAULT_QUERY, type CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
```

**6b-5.** Add these tests at the end of the `describe('CleaningJobList', ...)` block, before its closing `})`:

```tsx
  it('reads the filters, sort, page and page size from the URL', () => {
    renderList(
      '/cleaning-jobs?range=current_week&status=10000000-0000-0000-0000-000000000004' +
        '&sort=client&dir=asc&page=2&size=25',
    )
    const query = lastQuery()
    expect(query.filters.dateRange).toBe('current_week')
    expect(query.filters.cleaningStatusIds).toEqual(['10000000-0000-0000-0000-000000000004'])
    expect(query.sortBy).toBe('client')
    expect(query.sortDir).toBe('asc')
    expect(query.page).toBe(2)
    expect(query.pageSize).toBe(25)
  })

  it('uses the default list and keeps the URL clean when there is no query', () => {
    renderList()
    expect(lastQuery()).toEqual(DEFAULT_QUERY)
    expect(screen.getByTestId('search')).toHaveTextContent('')
  })

  it('ignores a bad URL value instead of failing', () => {
    renderList('/cleaning-jobs?page=abc&size=7&sort=foo&status=nope')
    expect(lastQuery()).toEqual(DEFAULT_QUERY)
  })

  it('writes a sort click to the URL', async () => {
    const user = userEvent.setup()
    renderList()
    await user.click(screen.getByRole('columnheader', { name: 'Client Name' }))
    expect(screen.getByTestId('search')).toHaveTextContent('?sort=client&dir=asc')
    expect(lastQuery().sortBy).toBe('client')
  })

  it('writes a feedback search to the URL and goes back to page 1', async () => {
    const user = userEvent.setup()
    renderList('/cleaning-jobs?page=3')
    await user.type(screen.getByLabelText('Search feedback'), 'oven{Enter}')
    expect(screen.getByTestId('search')).toHaveTextContent('?q=oven')
    expect(lastQuery().filters.feedbackSearch).toBe('oven')
    expect(lastQuery().page).toBe(1)
  })
```

**Gate:** `pnpm vitest run src/features/cleaning-jobs`
**Expect:** every file under `src/features/cleaning-jobs` passes. The count is Step 0's count plus the new files (`utils/cleaningJobUrlQuery.test.ts`, `hooks/useCleaningJobUrlQuery.test.tsx`) and 5 new list tests (12 + 3 + 5 = 20 new tests).

**Gate (phase):** `pnpm lint && pnpm typecheck && pnpm format:check`
**Expect:** all pass. If `format:check` names a file you touched, run `pnpm exec prettier --write <that file>` and re-run. If it names a file you did not touch, ignore it.

**Commit point (Phase 2):** commit 4 in "Conventional commits" (code and tests together, because the list tests need the router).

### Phase 3: Cleaners company filter

#### Step 7. Put the cleaners company filter in the URL

**7a.** `src/features/cleaners/utils/companyFilter.ts`. Find:
```
import type { CleanerWithCompanies } from '@/types/db'
```
Replace:
```
import type { CleanerWithCompanies } from '@/types/db'
import { isUuid } from '@/shared/url/urlParams'
```

Then find:
```
export const NO_COMPANY = 'none'
```
Replace (keeps the existing line and adds the function after it):
```
export const NO_COMPANY = 'none'

// True for a value the company filter may hold: NO_COMPANY or a company uuid. Other URL values are dropped.
export function isCompanyFilterValue(value: string): boolean {
  return value === NO_COMPANY || isUuid(value)
}
```

**7b.** `src/features/cleaners/pages/CleanerList.tsx`.

Find:
```
import { useState } from 'react'
import { useDelete, useList } from '@refinedev/core'
```
Replace:
```
import { useDelete, useList } from '@refinedev/core'
```

Find:
```
import { matchesCompanyFilter, NO_COMPANY } from '@/features/cleaners/utils/companyFilter'
```
Replace:
```
import {
  isCompanyFilterValue,
  matchesCompanyFilter,
  NO_COMPANY,
} from '@/features/cleaners/utils/companyFilter'
import { useUrlIdList } from '@/shared/url/useUrlIdList'
```

Find:
```
  const [companyFilter, setCompanyFilter] = useState<string[]>([])
```
Replace:
```
  // The company filter lives in the URL (?company=...), so refresh and Back keep it (T3C-F38).
  const [companyFilter, setCompanyFilter] = useUrlIdList('company', isCompanyFilterValue)
```

The `Select` already has `value={companyFilter}` and `onChange={setCompanyFilter}`; no change.

**Gate:** `pnpm typecheck && pnpm lint`
**Expect:** both pass. (`CleanerList.test.tsx` is red until Step 7c; expected.)

**7c.** `src/features/cleaners/pages/CleanerList.test.tsx`.

**7c-1.** Find:
```
import { CleanerList } from '@/features/cleaners/pages/CleanerList'
```
Replace:
```
import { MemoryRouter } from 'react-router'
import { CleanerList } from '@/features/cleaners/pages/CleanerList'
```

**7c-2.** Add a helper. Find:
```
const useTable = vi.fn()
```
Replace:
```
/** The list inside a router. The company filter reads its value from the URL. */
function renderList(url = '/cleaners') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <CleanerList />
    </MemoryRouter>,
  )
}

const useTable = vi.fn()
```

**7c-3.** Replace **all 7** occurrences. Use the Edit tool with `replace_all: true`.

Find: `render(<CleanerList />)`
Replace: `renderList()`

If the file has `render(\n  <CleanerList />\n)` forms, Step 0 would have counted them; `grep -n "CleanerList />" src/features/cleaners/pages/CleanerList.test.tsx` must now show only the `renderList` helper's `<CleanerList />`. Otherwise **stop and report**.

**7c-4.** Add one test at the end of the `describe` block (before its closing `})`). It checks that a company in the URL is applied to the rows. Read the file's mocked `useTable` data first (the fixture cleaners and their `company_cleaners` links), pick one company id linked to exactly one cleaner, and use it in place of `COMPANY_ID` below. Use the name the fixture gives that company in place of `COMPANY_NAME`:

```tsx
  it('applies the company filter from the URL', () => {
    renderList(`/cleaners?company=${COMPANY_ID}`)
    expect(screen.getByText(COMPANY_NAME)).toBeInTheDocument()
  })
```

Where `COMPANY_ID` and `COMPANY_NAME` are constants declared at the top of the test file with the fixture values (`const COMPANY_ID = '...'`, `const COMPANY_NAME = '...'`). Declare them next to the other fixtures. If the fixture data has no company with exactly one linked cleaner, **stop and report**.

**Gate:** `pnpm vitest run src/features/cleaners`
**Expect:** every file under `src/features/cleaners` passes; the test count is Step 0's count plus 1.

**Manual check (Open question 1).** Run the app with `pnpm dev`, sign in as Admin, open `/cleaners`, choose a company in "Filter by company", then type a name in the search box and press Enter. The URL must still contain `company=`. Then press the browser Back button and confirm the filter comes back. If the `company=` param is lost, **stop and report**; do not change Refine's behaviour.

**Commit point (Phase 3):** commit 5 in "Conventional commits".

### Phase 4: the guard, the refresh tests and the convention

#### Step 8. Create the guard test `src/shared/url/listsSyncWithLocation.test.ts`

Full file:

```ts
// Every Refine list in a feature must keep its state in the URL. Refine does that only with
// `syncWithLocation: true` on its `useTable` call, so a list without it would lose its filters and
// search on reload. Fails when a feature list misses it (ADR 0014).
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const FEATURES = fileURLToPath(new URL('../../features', import.meta.url))

/** Every non-test .tsx file under `dir`, at any depth. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    const isComponent = entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx')
    return isComponent ? [path] : []
  })
}

describe('list URL state', () => {
  it('every feature file that calls useTable sets syncWithLocation: true', () => {
    const missing = sourceFiles(FEATURES)
      .filter((file) => {
        const source = readFileSync(file, 'utf8')
        return /useTable\s*[<(]/.test(source) && !/syncWithLocation:\s*true/.test(source)
      })
      .map((file) => relative(FEATURES, file))
    expect(missing).toEqual([])
  })
})
```

**Gate:** `pnpm vitest run src/shared/url/listsSyncWithLocation.test.ts`
**Expect:** 1 test passes. If `pnpm typecheck` then reports that `node:fs` or `node:url` cannot be found, **stop and report**; `@types/node` should provide them.

**Gate:** `pnpm lint`
**Expect:** passes. If ESLint blocks `node:` imports in `src/`, **stop and report**; do not disable the rule.

**Proof the guard works (run once, then undo):** temporarily delete `syncWithLocation: true` from `src/features/clients/pages/ClientList.tsx` line 11, run the gate, expect 1 failure whose message lists `clients/pages/ClientList.tsx`; then `git checkout -- src/features/clients/pages/ClientList.tsx`. Confirm with `git diff --stat src/features/clients` (expect empty output). If the file has other edits, **stop and report** instead of running `git checkout`.

#### Step 8b. Refresh test for every list

**Why:** a reload must show the same page. Vitest checks that a list renders the same text and sends the same options on a second render at the same URL.

**8b-1.** Create `src/test/renderAtUrl.tsx`. Full file:

```tsx
// Renders a page at a URL, as the browser does. renderTwiceAtUrl renders twice, as a reload does.
import { render, type RenderResult } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'

export function renderAtUrl(ui: ReactElement, url: string): RenderResult {
  return render(<MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>)
}

/** Renders at `url`, unmounts, and renders again at the same `url`. Returns the page text of each. */
export function renderTwiceAtUrl(ui: ReactElement, url: string) {
  const first = renderAtUrl(ui, url)
  const firstText = document.body.textContent
  first.unmount()
  renderAtUrl(ui, url)
  return { first: firstText, second: document.body.textContent }
}
```

**Gate:** `pnpm typecheck`
**Expect:** no errors.

**8b-2.** Add one test to each list test file below. Put it at the end of the file's top-level `describe` block (or at the end of the file if it has none), and add the import `import { renderTwiceAtUrl } from '@/test/renderAtUrl'`.

| Test file | Page | Render | URL | Name of the mocked hook |
| --- | --- | --- | --- | --- |
| `src/features/areas/pages/AreaList.test.tsx` | `AreaList` | `<AreaList />` | `/areas?q=kit&current=2` | `useTable` |
| `src/features/cleaners/pages/CleanerList.test.tsx` | `CleanerList` | `<CleanerList />` | `/cleaners?q=kit` | `useTable` |
| `src/features/clients/pages/ClientList.test.tsx` | `ClientList` | `<ClientList />` | `/clients?q=kit&current=2` | read the file |
| `src/features/contacts/pages/ContactList.test.tsx` | `ContactList` | `<ContactList />` | `/contacts?q=kit` | read the file |
| `src/features/items/pages/ItemList.test.tsx` | `ItemList` | `<ItemList />` | `/items?q=kit&current=2` | read the file |
| `src/features/cleaning-statuses/pages/CleaningStatusList.test.tsx` | `CleaningStatusList` | `<CleaningStatusList />` | `/cleaning-statuses?current=2` | read the file |
| `src/features/cleaning-types/pages/CleaningTypeList.test.tsx` (**new**) | `CleaningTypeList` | `<CleaningTypeList />` | `/cleaning-types?current=2` | `useTable` |
| `src/features/companies/pages/CompanyList.test.tsx` (**new**) | `CompanyList` | `<CompanyList />` | `/companies?current=2` | `useTable` |
| `src/features/users/pages/UserList.test.tsx` (**new**) | `UserList` | `<UserList />` | `/users?current=2` | `useTable` |

For the three **new** files, copy the `vi.mock('@refinedev/antd', ...)` block and the `const useTable = vi.fn()` line from `src/features/areas/pages/AreaList.test.tsx`, then set the mocked `useTable` to return `{ tableProps: { dataSource: [] }, searchFormProps: {}, filters: [] }` in a `beforeEach`. Keep only the mocks the page actually imports. If a page needs a mock this plan does not name, **stop and report**.

For the existing files, first read the file's mocks. If the hook the page calls has a different name from the table, use that name in the test. If the test does not render with `useTable` at all, **stop and report**.

Test body (the same for every list, only the page, render and URL change):

```tsx
  it('shows the same page after a reload at the same URL', () => {
    useTable.mockClear()
    const { first, second } = renderTwiceAtUrl(<AreaList />, '/areas?q=kit&current=2')
    expect(second).toBe(first)
    const options = new Set(useTable.mock.calls.map((call) => JSON.stringify(call[0])))
    expect(options.size).toBe(1)
  })
```

Replace `AreaList`, the URL and `useTable` for each row of the table. `JSON.stringify` drops functions, so the `onSearch` and `render` callbacks are not compared.

**8b-3.** `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`. Add the import `import { renderTwiceAtUrl } from '@/test/renderAtUrl'`, and at the end of the `describe` block add:

```tsx
  it('shows the same page after a reload at the same URL', () => {
    useCleaningJobs.mockClear()
    const url =
      '/cleaning-jobs?status=10000000-0000-0000-0000-000000000004&sort=client&dir=asc&page=2'
    const { first, second } = renderTwiceAtUrl(<CleaningJobList />, url)
    expect(second).toBe(first)
    const queries = new Set(useCleaningJobs.mock.calls.map((call) => JSON.stringify(call[0])))
    expect(queries.size).toBe(1)
  })
```

**Gate:** `pnpm vitest run src/features src/test`
**Expect:** every file passes. The new tests are 10 in total (9 list files and Cleaning Jobs), on top of the counts from Steps 0, 3, 5, 6b and 7c.

**Gate (phase):** `pnpm lint && pnpm typecheck && pnpm format:check`
**Expect:** all pass. If `format:check` names a file you touched, run `pnpm exec prettier --write <that file>` and re-run.

**Commit point (Phase 4, refresh tests):** commit 7 in "Conventional commits".

#### Step 9. Document the convention

**9a.** `AGENTS.md`. Find:
```
- Prettier and ESLint are the formatters; apply them only to files you touch (`pnpm format:check`), never reformat untouched files.
```
Replace:
```
- **Every list keeps its filters, search text, sort and page in the URL query** ([0014](docs/architecture/0014-List-State-In-URL.md)). A Refine list calls `useTable` with `syncWithLocation: true` (the guard test `src/shared/url/listsSyncWithLocation.test.ts` checks it). A list with its own state uses `useSearchParams` and the helpers in `src/shared/url/`.
- Prettier and ESLint are the formatters; apply them only to files you touch (`pnpm format:check`), never reformat untouched files.
```

**9b.** `AGENTS.md`, the architecture index. Find:
```
- Look: [0010 The Tidy Team branding](docs/architecture/0010-Branding.md). Tests: [0012 E2E test scope](docs/architecture/0012-E2E-Test-Scope.md).
```
Replace:
```
- Look: [0010 The Tidy Team branding](docs/architecture/0010-Branding.md). Tests: [0012 E2E test scope](docs/architecture/0012-E2E-Test-Scope.md).
- Lists: [0014 List state in the URL](docs/architecture/0014-List-State-In-URL.md).
```

Also add the `src/shared/url/` line to the Layout tree in `AGENTS.md`. Find:
```
    time-zone/                 the preferred time zone: usePreferredTimeZone, TimeZonePicker, formatSchedule
```
Replace:
```
    time-zone/                 the preferred time zone: usePreferredTimeZone, TimeZonePicker, formatSchedule
    url/                       list state in the URL: urlParams (readList, writeList, isUuid), useUrlIdList
```

**9c.** Create `docs/architecture/0014-List-State-In-URL.md`. Full file:

```markdown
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
```

**Gate:** `pnpm format:check`
**Expect:** AGENTS.md and the new ADR pass (or the report names only files you did not touch; ignore those). Markdown is not run through Prettier in this repo unless `format:check` covers it; if the report names the new ADR, run `pnpm exec prettier --write docs/architecture/0014-List-State-In-URL.md` and re-run.

**Commit point (Phase 4):** commits 6 and 7 in "Conventional commits".

### Phase 5: end to end

#### Step 10. Add one Playwright test

In `e2e/cleaning-jobs.spec.ts`, add inside `test.describe('Cleaning Jobs', ...)`, directly after the first test (the one ending `await expect(rows).toHaveCount(10)` and its closing `})`).

Find:
```
  // The following tests are skipped for now to focus on core coverage.
```
Replace:
```
  test('keeps the filters, sort and page in the URL', async ({ page }) => {
    const done = '10000000-0000-0000-0000-000000000004'
    await page.goto(`/cleaning-jobs?status=${done}&sort=client&dir=asc`)
    await page.waitForLoadState('networkidle')

    // The URL is the source of truth: the chip, the sort arrow and the rows follow it.
    const chips = page.getByRole('group', { name: 'Active filters' })
    await expect(chips.getByText('Status: Done')).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Client Name' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    )
    await expect(dataRows(page)).toHaveCount(10)
    for (const text of await dataRows(page).locator('td:nth-child(3)').allTextContents()) {
      expect(text.trim()).toBe('Done')
    }

    // A refresh keeps all of it.
    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(chips.getByText('Status: Done')).toBeVisible()
    await expect(page).toHaveURL(/status=10000000-0000-0000-0000-000000000004/)

    // Going to the next page writes page=2; Back returns to page 1 without it.
    await page.locator('.ant-pagination-item-2').click()
    await expect(page).toHaveURL(/page=2/)
    await page.goBack()
    await expect(page).not.toHaveURL(/page=2/)
    await expect(chips.getByText('Status: Done')).toBeVisible()

    // Clear all empties the filters; the sort stays.
    await chips.getByRole('button', { name: 'Clear all' }).click()
    await expect(page).not.toHaveURL(/status=/)
    await expect(page).toHaveURL(/sort=client/)
  })

  // The following tests are skipped for now to focus on core coverage.
```

The pagination locator `.ant-pagination-item-2` is used on purpose (antd renders page items with that class). Do not change it.

**Gate:** with the local stack up (`pnpm db:start`, seeded):
`pnpm exec playwright test e2e/cleaning-jobs.spec.ts`
**Expect:** all tests in the file pass (the existing ones plus this one); the skipped ones show as skipped. If anything else fails, **stop and report**.

**Gate (whole plan):** `pnpm test:all`
**Expect:** every stage passes: lint, typecheck, Vitest, pgTAP, Deno function tests, Playwright. If a stage fails on something outside the files this plan touches, check it also fails on a clean `main`, and **report**; do not fix it here.

## Rollback

Nothing is deployed and the database is untouched. Before merge: `git switch main && git branch -D feat/T3C-F38-All-Lists-Filter-URL-Query`. After merge: revert the PR. Lists go back to their previous state; old links with query params are ignored.

## Conventional commits

Branch: `feat/T3C-F38-All-Lists-Filter-URL-Query` (cut from `main`). Stage explicit paths only. Every commit ends with the footer lines:

```
Refs: T3C-F38
Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>
```

1. `docs(plans): add the T3C-F38 plan`. Stage: `.claude/plans/T3C-F38-All-Lists-Filter-URL-Query.md`.
2. `feat(web): add shared helpers for list state in the URL` (after Step 2's gate). Stage: `src/shared/url/urlParams.ts`, `src/shared/url/useUrlIdList.ts`.
3. `test(web): cover the shared URL list helpers` (after Step 3's gate). Stage: `src/shared/url/urlParams.test.ts`, `src/shared/url/useUrlIdList.test.tsx`.
4. `feat(web): keep the Cleaning Jobs filters in the URL` (after Step 6b's gates). Stage: `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.ts`, `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.test.ts`, `src/features/cleaning-jobs/hooks/useCleaningJobUrlQuery.ts`, `src/features/cleaning-jobs/hooks/useCleaningJobUrlQuery.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`, `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx`. Body: code and its tests are one commit because the existing list tests need the router wrapper and no commit may leave the suite red.
5. `feat(web): keep the cleaners company filter in the URL` (after Step 7c's gates and the manual check). Stage: `src/features/cleaners/utils/companyFilter.ts`, `src/features/cleaners/pages/CleanerList.tsx`, `src/features/cleaners/pages/CleanerList.test.tsx`.
6. `test(web): guard that every feature list syncs with the location` (after Step 8's gates). Stage: `src/shared/url/listsSyncWithLocation.test.ts`.
7. `test(web): check every list shows the same page after a reload` (after Step 8b's gates). Stage: `src/test/renderAtUrl.tsx`, `src/features/areas/pages/AreaList.test.tsx`, `src/features/cleaners/pages/CleanerList.test.tsx`, `src/features/clients/pages/ClientList.test.tsx`, `src/features/contacts/pages/ContactList.test.tsx`, `src/features/items/pages/ItemList.test.tsx`, `src/features/cleaning-statuses/pages/CleaningStatusList.test.tsx`, `src/features/cleaning-types/pages/CleaningTypeList.test.tsx`, `src/features/companies/pages/CompanyList.test.tsx`, `src/features/users/pages/UserList.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`. Only the files that exist or were created by Step 8b.
8. `docs(agents): record list state in the URL as a convention` (after Step 9's gate). Stage: `AGENTS.md`, `docs/architecture/0014-List-State-In-URL.md`.
9. `test(e2e): cover the Cleaning Jobs URL query` (after Step 10's gate). Stage: `e2e/cleaning-jobs.spec.ts`.

PR title: `feat(web): keep every list's filters and search in the URL` (base `main`). Body from `.github/pull_request_template.md` if it exists, ending with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
