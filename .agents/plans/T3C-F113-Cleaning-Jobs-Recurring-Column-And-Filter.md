# T3C-F113 Cleaning jobs list recurring column and filter

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Depends on **T3C-B111** (`get_cleaning_jobs` returning `recurring_type_id`, `recurring_type_name`, `recurring_type_color` and accepting `p_recurring_type_ids`).
- Dispatchers viewing the Cleaning Jobs list need to see at a glance whether each job is recurring (rendered as a `ColorMotifTag`) and filter the list by `recurring_type` with URL query persistence ([0014](../../docs/architecture/0014-List-State-In-URL.md)).

## Facts (verified 2026-12-22)

1. Prerequisite `T3C-B111` updates `get_cleaning_jobs` to accept `p_recurring_type_ids uuid[] default null` and return `recurring_type_id uuid`, `recurring_type_name text`, `recurring_type_color text`. Because Postgres `returns table` generates non-null strings in `src/types/database.types.ts`, `CleaningJobListRow` in `src/types/db.ts` omits and re-types nullable columns as `| null`.
2. `src/features/cleaning-jobs/utils/columnOrder.ts` defines `DEFAULT_COLUMN_ORDER` and `parseColumnOrder` (missing keys from saved localStorage are appended automatically).
3. `src/features/cleaning-jobs/utils/cleaningJobQuery.ts` defines `CleaningJobFilters`, `EMPTY_FILTERS`, and `hasActiveFilters`.
4. `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.ts` defines `ID_PARAMS`, `parseQuery`, and `serializeQuery`.
5. `src/features/cleaning-jobs/utils/filterChips.ts` defines `FilterLookups`, `ID_FILTERS`, `buildFilterChips`, and `countPanelFilters`.
6. `src/features/cleaning-jobs/api/fetchCleaningJobs.ts` calls `client.rpc('get_cleaning_jobs', ...)`. `fetchCleaningJobs.test.ts` asserts exact parameters passed to `client.rpc('get_cleaning_jobs', ...)`.
7. `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx` loads filter option lists via `useList` and renders `idFilters` inside the filter card.
8. `src/features/cleaning-jobs/pages/CleaningJobList.tsx` renders `columns` keyed by `ColumnKey`. `CleaningJobList.test.tsx` defines `job(overrides)` returning a `CleaningJobListRow`.

## Decisions already made (do not reopen)

- **Column key & placement:** `'recurring_type'` added to `DEFAULT_COLUMN_ORDER` directly after `'cleaning_type'`. Title: `'Recurring'`. Renders `<ColorMotifTag motif={record.recurring_type_color}>{record.recurring_type_name}</ColorMotifTag>` when `record.recurring_type_name` is non-null, or `'-'` for one-time jobs.
- **Filter field & URL param:** `recurringTypeIds: string[]` in `CleaningJobFilters`, URL param `'recurring'` (`?recurring=<uuid>,<uuid>`), chip label `'Recurring: <Name>'`, select placeholder `'Any recurring type'`, options sorted by `sort_order`.
- **RPC arg handling:** `fetchCleaningJobs` sends `p_recurring_type_ids: filters.recurringTypeIds.length > 0 ? filters.recurringTypeIds : undefined` (conditional or explicit undefined—we send `...(filters.recurringTypeIds.length > 0 ? { p_recurring_type_ids: filters.recurringTypeIds } : {})` OR include `p_recurring_type_ids` and update `fetchCleaningJobs.test.ts`—omitting when empty keeps the existing empty-query test unchanged while explicitly testing `p_recurring_type_ids` when populated, matching `p_uninvoiced_only`!).

### Open questions (do not block)

- Sorting by `recurring_type` is not part of this ticket (the column is display + filter only).

## Out of scope

- Tagging recurring jobs on Create/Edit, duplication UI on Show/Edit, and post-Done checks (handled in `T3C-F112`).

---

## Steps

### Phase 1: Types, query/URL/chip helpers, and `fetchCleaningJobs`

0. **Baseline.** Verify `src/types/database.types.ts` includes `recurring_type_id`, `recurring_type_name`, and `recurring_type_color` on `get_cleaning_jobs['Returns']`. If not, **stop and report**.

1. **Expose `recurring_type_*` fields on `CleaningJobListRow` in `src/types/db.ts`.**
   - Find (anchor line `  messenger_link: string | null`):
```ts
  whatsapp: string | null
  messenger_link: string | null
  cleaners: { cleaner_id: string; full_name: string }[]
```
   - Replace with:
```ts
  whatsapp: string | null
  messenger_link: string | null
  recurring_type_id: string | null
  recurring_type_name: string | null
  recurring_type_color: string | null
  cleaners: { cleaner_id: string; full_name: string }[]
```

2. **Update `src/features/cleaning-jobs/utils/columnOrder.ts` and `.test.ts`.**
   - In `columnOrder.ts`, find (anchor line `  'cleaning_type',`):
```ts
  'cleaning_type',
  'pets',
```
   - Replace with:
```ts
  'cleaning_type',
  'recurring_type',
  'pets',
```
   - `columnOrder.test.ts` uses `DEFAULT_COLUMN_ORDER` dynamically, so add one assertion verifying `'recurring_type'` is in `DEFAULT_COLUMN_ORDER`:
     Find (anchor line `    expect(parseColumnOrder(null)).toEqual([...DEFAULT_COLUMN_ORDER])`):
```ts
    expect(parseColumnOrder(null)).toEqual([...DEFAULT_COLUMN_ORDER])
```
     Replace with:
```ts
    expect(DEFAULT_COLUMN_ORDER).toContain('recurring_type')
    expect(parseColumnOrder(null)).toEqual([...DEFAULT_COLUMN_ORDER])
```

3. **Update `src/features/cleaning-jobs/utils/cleaningJobQuery.ts` and `.test.ts`.**
   - In `cleaningJobQuery.ts`:
     - Find (anchor line `  cleaningStatusIds: string[]`):
```ts
  cleaningTypeIds: string[]
  cleaningStatusIds: string[]
  search: string
```
       Replace with:
```ts
  cleaningTypeIds: string[]
  cleaningStatusIds: string[]
  recurringTypeIds: string[]
  search: string
```
     - Find (anchor line `  cleaningStatusIds: [],`):
```ts
  cleaningTypeIds: [],
  cleaningStatusIds: [],
  search: '',
```
       Replace with:
```ts
  cleaningTypeIds: [],
  cleaningStatusIds: [],
  recurringTypeIds: [],
  search: '',
```
     - Find (anchor line `    filters.cleaningStatusIds.length > 0 ||`):
```ts
    filters.cleaningTypeIds.length > 0 ||
    filters.cleaningStatusIds.length > 0 ||
    filters.search.trim() !== '' ||
```
       Replace with:
```ts
    filters.cleaningTypeIds.length > 0 ||
    filters.cleaningStatusIds.length > 0 ||
    filters.recurringTypeIds.length > 0 ||
    filters.search.trim() !== '' ||
```
   - In `cleaningJobQuery.test.ts`:
     - Find (anchor line `    expect(hasActiveFilters({ ...EMPTY_FILTERS, cleaningStatusIds: ['s1'] })).toBe(true)`):
```ts
    expect(hasActiveFilters({ ...EMPTY_FILTERS, cleaningStatusIds: ['s1'] })).toBe(true)
```
       Replace with:
```ts
    expect(hasActiveFilters({ ...EMPTY_FILTERS, cleaningStatusIds: ['s1'] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, recurringTypeIds: ['rt1'] })).toBe(true)
```

4. **Update `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.ts` and `.test.ts`.**
   - In `cleaningJobUrlQuery.ts`:
     - Find (anchor line `  field: 'cleanerIds' | 'companyIds' | 'cleaningStatusIds' | 'clientIds' | 'cleaningTypeIds'`):
```ts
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
```
       Replace with:
```ts
const ID_PARAMS: {
  field:
    | 'cleanerIds'
    | 'companyIds'
    | 'cleaningStatusIds'
    | 'clientIds'
    | 'cleaningTypeIds'
    | 'recurringTypeIds'
  param: string
}[] = [
  { field: 'cleanerIds', param: 'cleaner' },
  { field: 'companyIds', param: 'company' },
  { field: 'cleaningStatusIds', param: 'status' },
  { field: 'clientIds', param: 'client' },
  { field: 'cleaningTypeIds', param: 'type' },
  { field: 'recurringTypeIds', param: 'recurring' },
]
```
     - Find (anchor line `    cleaningStatusIds: readList(params, 'status', isUuid),`):
```ts
    cleaningTypeIds: readList(params, 'type', isUuid),
    cleaningStatusIds: readList(params, 'status', isUuid),
```
       Replace with:
```ts
    cleaningTypeIds: readList(params, 'type', isUuid),
    cleaningStatusIds: readList(params, 'status', isUuid),
    recurringTypeIds: readList(params, 'recurring', isUuid),
```
   - In `cleaningJobUrlQuery.test.ts`:
     - Find (anchor line `  it('reads the cleaner, company, client and type id lists', () => {`):
```ts
  it('reads the cleaner, company, client and type id lists', () => {
    const { filters } = parse(`cleaner=${DONE}&company=${BOOKED}&client=${DONE}&type=${BOOKED}`)
    expect(filters.cleanerIds).toEqual([DONE])
    expect(filters.companyIds).toEqual([BOOKED])
    expect(filters.clientIds).toEqual([DONE])
    expect(filters.cleaningTypeIds).toEqual([BOOKED])
  })
```
       Replace with:
```ts
  it('reads the cleaner, company, client, type and recurring id lists', () => {
    const { filters } = parse(
      `cleaner=${DONE}&company=${BOOKED}&client=${DONE}&type=${BOOKED}&recurring=${DONE}`,
    )
    expect(filters.cleanerIds).toEqual([DONE])
    expect(filters.companyIds).toEqual([BOOKED])
    expect(filters.clientIds).toEqual([DONE])
    expect(filters.cleaningTypeIds).toEqual([BOOKED])
    expect(filters.recurringTypeIds).toEqual([DONE])
  })
```
     - Find (anchor line `        cleanerIds: [DONE, BOOKED],`):
```ts
        cleanerIds: [DONE, BOOKED],
        clientIds: [BOOKED],
```
       Replace with:
```ts
        cleanerIds: [DONE, BOOKED],
        clientIds: [BOOKED],
        recurringTypeIds: [DONE],
```

5. **Update `src/features/cleaning-jobs/utils/filterChips.ts` and `.test.ts`.**
   - In `filterChips.ts`:
     - Find (anchor line `  cleaningTypes: ReadonlyMap<string, string>`):
```ts
  cleaningStatuses: ReadonlyMap<string, string>
  cleaningTypes: ReadonlyMap<string, string>
}

type IdFilterKey =
  'cleanerIds' | 'companyIds' | 'cleaningStatusIds' | 'clientIds' | 'cleaningTypeIds'

const ID_FILTERS: { field: IdFilterKey; title: string; lookup: keyof FilterLookups }[] = [
  { field: 'cleanerIds', title: 'Cleaner', lookup: 'cleaners' },
  { field: 'companyIds', title: 'Company', lookup: 'companies' },
  { field: 'cleaningStatusIds', title: 'Status', lookup: 'cleaningStatuses' },
  { field: 'clientIds', title: 'Client', lookup: 'clients' },
  { field: 'cleaningTypeIds', title: 'Cleaning type', lookup: 'cleaningTypes' },
]
```
       Replace with:
```ts
  cleaningStatuses: ReadonlyMap<string, string>
  cleaningTypes: ReadonlyMap<string, string>
  recurringTypes: ReadonlyMap<string, string>
}

type IdFilterKey =
  | 'cleanerIds'
  | 'companyIds'
  | 'cleaningStatusIds'
  | 'clientIds'
  | 'cleaningTypeIds'
  | 'recurringTypeIds'

const ID_FILTERS: { field: IdFilterKey; title: string; lookup: keyof FilterLookups }[] = [
  { field: 'cleanerIds', title: 'Cleaner', lookup: 'cleaners' },
  { field: 'companyIds', title: 'Company', lookup: 'companies' },
  { field: 'cleaningStatusIds', title: 'Status', lookup: 'cleaningStatuses' },
  { field: 'clientIds', title: 'Client', lookup: 'clients' },
  { field: 'cleaningTypeIds', title: 'Cleaning type', lookup: 'cleaningTypes' },
  { field: 'recurringTypeIds', title: 'Recurring', lookup: 'recurringTypes' },
]
```
     - Find (anchor line `      filters.cleaningTypeIds,`):
```ts
      filters.cleaningTypeIds,
      filters.ratings,
```
       Replace with:
```ts
      filters.cleaningTypeIds,
      filters.recurringTypeIds,
      filters.ratings,
```
   - In `filterChips.test.ts`:
     - Find (anchor line `  cleaningTypes: new Map([['t-1', 'Deep clean']]),`):
```ts
  cleaningTypes: new Map([['t-1', 'Deep clean']]),
}
```
       Replace with:
```ts
  cleaningTypes: new Map([['t-1', 'Deep clean']]),
  recurringTypes: new Map([['r-1', 'Weekly']]),
}
```
     - Find (anchor line `        cleaningTypeIds: ['t-1'],`):
```ts
        cleaningTypeIds: ['t-1'],
        ratings: [4, 1],
```
       Replace with:
```ts
        cleaningTypeIds: ['t-1'],
        recurringTypeIds: ['r-1'],
        ratings: [4, 1],
```
     - Find (anchor line `      'Cleaning type: Deep clean',`):
```ts
      'Cleaning type: Deep clean',
      'Rating: 4 stars',
```
       Replace with:
```ts
      'Cleaning type: Deep clean',
      'Recurring: Weekly',
      'Rating: 4 stars',
```

6. **Update `src/features/cleaning-jobs/api/fetchCleaningJobs.ts` and `.test.ts`.**
   - In `fetchCleaningJobs.ts`:
     - Find (anchor line `    ...(filters.uninvoicedOnly ? { p_uninvoiced_only: true } : {}),`):
```ts
    ...(filters.uninvoicedOnly ? { p_uninvoiced_only: true } : {}),
  })
```
       Replace with:
```ts
    ...(filters.uninvoicedOnly ? { p_uninvoiced_only: true } : {}),
    ...(filters.recurringTypeIds.length > 0
      ? { p_recurring_type_ids: filters.recurringTypeIds }
      : {}),
  })
```
   - In `fetchCleaningJobs.test.ts`, add a test verifying `p_recurring_type_ids` is forwarded when non-empty:
     - Find (anchor line `  it('throws the database message when the call fails', async () => {`):
```ts
  it('throws the database message when the call fails', async () => {
```
       Replace with:
```ts
  it('sends p_recurring_type_ids when recurringTypeIds is non-empty', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) }
    await fetchCleaningJobs(
      client as unknown as AppSupabaseClient,
      {
        ...DEFAULT_QUERY,
        filters: { ...EMPTY_FILTERS, recurringTypeIds: ['rt-1'] },
      },
      'UTC',
    )
    expect(client.rpc).toHaveBeenCalledWith(
      'get_cleaning_jobs',
      expect.objectContaining({ p_recurring_type_ids: ['rt-1'] }),
    )
  })

  it('throws the database message when the call fails', async () => {
```

---

### Phase 2: `CleaningJobFilterBar` and `CleaningJobList` column + tests

7. **Update `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx` and `.test.tsx`.**
   - In `CleaningJobFilterBar.tsx`:
     - Find (anchor line `import type { Cleaner, CleaningStatus, CleaningType, Client, Company } from '@/types/db'`):
```tsx
import type { Cleaner, CleaningStatus, CleaningType, Client, Company } from '@/types/db'
```
       Replace with:
```tsx
import type {
  Cleaner,
  CleaningStatus,
  CleaningType,
  Client,
  Company,
  RecurringType,
} from '@/types/db'
```
     - Find (anchor line `  field: 'cleanerIds' | 'companyIds' | 'cleaningStatusIds' | 'clientIds' | 'cleaningTypeIds'`):
```tsx
  field: 'cleanerIds' | 'companyIds' | 'cleaningStatusIds' | 'clientIds' | 'cleaningTypeIds'
```
       Replace with:
```tsx
  field:
    | 'cleanerIds'
    | 'companyIds'
    | 'cleaningStatusIds'
    | 'clientIds'
    | 'cleaningTypeIds'
    | 'recurringTypeIds'
```
     - Find (anchor line `  const { result: statusRows } = useList<CleaningStatus>({`):
```tsx
  const { result: statusRows } = useList<CleaningStatus>({
    resource: 'cleaning_statuses',
    pagination: { mode: 'off' },
  })
```
       Replace with:
```tsx
  const { result: statusRows } = useList<CleaningStatus>({
    resource: 'cleaning_statuses',
    pagination: { mode: 'off' },
  })
  const { result: recurringRows } = useList<RecurringType>({
    resource: 'recurring_types',
    pagination: { mode: 'off' },
  })
```
     - Find (anchor line `  const cleaningTypes = toOptions(typeRows.data, (c) => c.name)`):
```tsx
  const cleaningTypes = toOptions(typeRows.data, (c) => c.name)

  const chips = buildFilterChips(value, {
    cleaners: toLookup(cleaners),
    companies: toLookup(companies),
    cleaningStatuses: toLookup(cleaningStatuses),
    clients: toLookup(clients),
    cleaningTypes: toLookup(cleaningTypes),
  })
```
       Replace with:
```tsx
  const cleaningTypes = toOptions(typeRows.data, (c) => c.name)
  const recurringTypes = toOptions(recurringRows.data, (r) => r.name, true)

  const chips = buildFilterChips(value, {
    cleaners: toLookup(cleaners),
    companies: toLookup(companies),
    cleaningStatuses: toLookup(cleaningStatuses),
    clients: toLookup(clients),
    cleaningTypes: toLookup(cleaningTypes),
    recurringTypes: toLookup(recurringTypes),
  })
```
     - Find (anchor line `      key: 'cleaning-type',`):
```tsx
    {
      key: 'cleaning-type',
      field: 'cleaningTypeIds',
      label: 'Cleaning type',
      placeholder: 'Any cleaning type',
      options: cleaningTypes,
    },
  ]
```
       Replace with:
```tsx
    {
      key: 'cleaning-type',
      field: 'cleaningTypeIds',
      label: 'Cleaning type',
      placeholder: 'Any cleaning type',
      options: cleaningTypes,
    },
    {
      key: 'recurring-type',
      field: 'recurringTypeIds',
      label: 'Recurring',
      placeholder: 'Any recurring type',
      options: recurringTypes,
    },
  ]
```
   - In `CleaningJobFilterBar.test.tsx`:
     - Add `recurring_types` rows to `rowsByResource` and add a test verifying the `Recurring` filter dropdown lists the recurring types sorted by `sort_order` and updates `recurringTypeIds`.

8. **Update `src/features/cleaning-jobs/pages/CleaningJobList.tsx` and `.test.tsx`.**
   - In `CleaningJobList.tsx`:
     - Find (anchor line `      cleaning_type: (`):
```tsx
      pets: (
        <Table.Column<CleaningJobListRow>
          key="pets"
```
       Replace with:
```tsx
      recurring_type: (
        <Table.Column<CleaningJobListRow>
          key="recurring_type"
          title="Recurring"
          {...headerCell('recurring_type')}
          render={(_, record) =>
            record.recurring_type_name ? (
              <ColorMotifTag motif={record.recurring_type_color}>
                {record.recurring_type_name}
              </ColorMotifTag>
            ) : (
              '-'
            )
          }
        />
      ),
      pets: (
        <Table.Column<CleaningJobListRow>
          key="pets"
```
   - In `CleaningJobList.test.tsx`:
     - Update `job(...)` helper to include the 3 nullable recurring fields (`recurring_type_id: null, recurring_type_name: null, recurring_type_color: null`) before `...overrides`.
       Find (anchor line `    avg_rating: null,`):
```ts
    avg_rating: null,
    total_count: 1,
    ...overrides,
```
       Replace with:
```ts
    avg_rating: null,
    recurring_type_id: null,
    recurring_type_name: null,
    recurring_type_color: null,
    total_count: 1,
    ...overrides,
```
     - Add a test verifying the `Recurring` column renders `<ColorMotifTag>` when `recurring_type_name` is set (e.g. `'Weekly'`) and `'-'` when null.

9. **Update `docs/architecture/0025-Recurring-Cleaning-Jobs.md`** status to `implemented` once `T3C-B111`, `T3C-F112`, and `T3C-F113` are all merged.

**Gate (Full for F113):** `pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`
**Expect:** Zero lint errors, zero type errors, Prettier check passes, and all Vitest tests pass without `.env.local`.

---

## Rollback

- Revert edits to `src/types/db.ts`, `columnOrder.*`, `cleaningJobQuery.*`, `cleaningJobUrlQuery.*`, `filterChips.*`, `fetchCleaningJobs.*`, `CleaningJobFilterBar.*`, `CleaningJobList.*`, and `docs/architecture/0025-Recurring-Cleaning-Jobs.md`.

## Conventional commits

Branch: `feat/T3C-B111-F112-F113-Recurring-Cleaning-Jobs` from `main` (continuing after `T3C-B111`).

1. `feat(web): add recurring type filter state, URL params and API param` (`src/types/db.ts`, `cleaningJobQuery.*`, `cleaningJobUrlQuery.*`, `filterChips.*`, `columnOrder.*`, `fetchCleaningJobs.*`) — `Refs: T3C-F113`
2. `feat(web): display recurring type tag column and filter in cleaning jobs list` (`CleaningJobFilterBar.*`, `CleaningJobList.*`) — `Refs: T3C-F113`
3. `docs(agents): note recurring list column and filter` (`docs/architecture/0025-Recurring-Cleaning-Jobs.md`) — `Refs: T3C-F113`

PR title: `feat(web): show recurring type tag and filter in cleaning jobs`
