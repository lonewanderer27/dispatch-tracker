# T3C-F119 Filter Cleaning Jobs by Payment Status

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Depends on **T3C-B116** (`get_cleaning_jobs` accepting `p_payment_statuses text[] default null` with allowed values `'no_invoice'`, `'draft'`, `'awaiting_payment'`, `'partial'`, `'paid'`) and **T3C-F118** (Payment Status column and `paymentStatus.ts` helpers).
- Dispatchers need to filter the Cleaning Jobs list by one or more payment statuses (e.g., all jobs with `"Awaiting Payment"` or `"Downpayment"`), with URL query persistence ([0014](../../docs/architecture/0014-List-State-In-URL.md)) and removable active filter chips.

## Facts (verified 2026-12-22)

1. Prerequisite `T3C-B116` has been implemented: `src/types/database.types.ts` includes `p_payment_statuses?: string[]` in `get_cleaning_jobs['Args']`.
2. `src/features/cleaning-jobs/utils/cleaningJobQuery.ts` defines `CleaningJobFilters`, `EMPTY_FILTERS`, and `hasActiveFilters`.
3. `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.ts` defines `ID_PARAMS`, `parseQuery`, and `serializeQuery`.
4. `src/features/cleaning-jobs/utils/filterChips.ts` defines `buildFilterChips` (lines 58-100) and `countPanelFilters` (lines 103-116).
5. `src/features/cleaning-jobs/api/fetchCleaningJobs.ts` calls `client.rpc('get_cleaning_jobs', ...)` (using conditional spreads for optional trailing parameters like `p_uninvoiced_only` and `p_recurring_type_ids`).
6. `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx` lines 290-338 render the multi-select filters and `Rating` select inside the Filters card.
7. `src/features/cleaning-jobs/components/CleaningJobFilterBar.test.tsx` tests the filter panel selects, chips, and counts.

## Decisions already made (do not reopen)

- **Filter values & display labels:**
  - `'no_invoice'` → `'No Invoice'`
  - `'draft'` → `'Draft Invoice'`
  - `'awaiting_payment'` → `'Awaiting Payment'`
  - `'partial'` → `'Downpayment'` (matches `<NN>% Downpayment` in the table)
  - `'paid'` → `'Fully Paid'`
- **Filter field & URL param:**
  - `paymentStatuses: PaymentStatusFilter[]` in `CleaningJobFilters` (default `[]` in `EMPTY_FILTERS`).
  - URL param `'payment'` (`?payment=awaiting_payment,partial`); invalid/unknown values are silently ignored by `parseQuery`, preserving clean URLs ([0014](../../docs/architecture/0014-List-State-In-URL.md)).
  - Active filter chip label: `'Payment: <Label>'` (e.g. `'Payment: Awaiting Payment'`, `'Payment: Downpayment'`).
  - `countPanelFilters` counts `paymentStatuses.length > 0` as 1 active panel filter (for the filter button badge).
- **RPC forwarding:** `fetchCleaningJobs` forwards `...(filters.paymentStatuses.length > 0 ? { p_payment_statuses: filters.paymentStatuses } : {})` so empty-filter queries stay identical to existing snapshots.

### Open questions (do not block)

- None.

## Out of scope

- Replacing or removing the existing `Uninvoiced only` checkbox (kept as-is for backwards compatibility with existing filter links).

---

## Steps

### Phase 1: Query model, URL persistence, chips, and `fetchCleaningJobs`

0. **Baseline.** Verify `src/types/database.types.ts` includes `p_payment_statuses` on `get_cleaning_jobs['Args']`. If not, **stop and report**.

1. **Update `src/features/cleaning-jobs/utils/cleaningJobQuery.ts` and `.test.ts`.**
   - In `cleaningJobQuery.ts`:
     - Find (anchor line `export type DateRangeKey =`):
```ts
export type DateRangeKey =
  | 'all'
```
       Replace with:
```ts
export type PaymentStatusFilter =
  | 'no_invoice'
  | 'draft'
  | 'awaiting_payment'
  | 'partial'
  | 'paid'

export const PAYMENT_STATUS_FILTER_OPTIONS: readonly {
  value: PaymentStatusFilter
  label: string
}[] = [
  { value: 'no_invoice', label: 'No Invoice' },
  { value: 'draft', label: 'Draft Invoice' },
  { value: 'awaiting_payment', label: 'Awaiting Payment' },
  { value: 'partial', label: 'Downpayment' },
  { value: 'paid', label: 'Fully Paid' },
]

export const PAYMENT_STATUS_FILTER_LABELS: Record<PaymentStatusFilter, string> = {
  no_invoice: 'No Invoice',
  draft: 'Draft Invoice',
  awaiting_payment: 'Awaiting Payment',
  partial: 'Downpayment',
  paid: 'Fully Paid',
}

export type DateRangeKey =
  | 'all'
```
     - Find (anchor line `  recurringTypeIds: string[]`):
```ts
  cleaningStatusIds: string[]
  recurringTypeIds: string[]
  search: string
```
       Replace with:
```ts
  cleaningStatusIds: string[]
  recurringTypeIds: string[]
  paymentStatuses: PaymentStatusFilter[]
  search: string
```
     - Find (anchor line `  recurringTypeIds: [],`):
```ts
  cleaningStatusIds: [],
  recurringTypeIds: [],
  search: '',
```
       Replace with:
```ts
  cleaningStatusIds: [],
  recurringTypeIds: [],
  paymentStatuses: [],
  search: '',
```
     - Find (anchor line `    filters.recurringTypeIds.length > 0 ||`):
```ts
    filters.cleaningStatusIds.length > 0 ||
    filters.recurringTypeIds.length > 0 ||
    filters.search.trim() !== '' ||
```
       Replace with:
```ts
    filters.cleaningStatusIds.length > 0 ||
    filters.recurringTypeIds.length > 0 ||
    filters.paymentStatuses.length > 0 ||
    filters.search.trim() !== '' ||
```
   - In `cleaningJobQuery.test.ts`:
     - Find (anchor line `    expect(hasActiveFilters({ ...EMPTY_FILTERS, recurringTypeIds: ['rt1'] })).toBe(true)`):
```ts
    expect(hasActiveFilters({ ...EMPTY_FILTERS, recurringTypeIds: ['rt1'] })).toBe(true)
```
       Replace with:
```ts
    expect(hasActiveFilters({ ...EMPTY_FILTERS, recurringTypeIds: ['rt1'] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, paymentStatuses: ['partial'] })).toBe(true)
```

2. **Update `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.ts` and `.test.ts`.**
   - In `cleaningJobUrlQuery.ts`:
     - Find (anchor line `  type DateRangeKey,`):
```ts
  type CleaningJobQuery,
  type CleaningJobSortKey,
  type DateRangeKey,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
```
       Replace with:
```ts
  PAYMENT_STATUS_FILTER_OPTIONS,
  type CleaningJobQuery,
  type CleaningJobSortKey,
  type DateRangeKey,
  type PaymentStatusFilter,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
```
     - Find (anchor line `const isRating = (value: string) => /^[0-5]$/.test(value)`):
```ts
const isRating = (value: string) => /^[0-5]$/.test(value)
```
       Replace with:
```ts
const isRating = (value: string) => /^[0-5]$/.test(value)
const VALID_PAYMENT_STATUSES = new Set<string>(
  PAYMENT_STATUS_FILTER_OPTIONS.map((option) => option.value),
)
const isPaymentStatus = (value: string): value is PaymentStatusFilter =>
  VALID_PAYMENT_STATUSES.has(value)
```
     - Find (anchor line `    recurringTypeIds: readList(params, 'recurring', isUuid),`):
```ts
    recurringTypeIds: readList(params, 'recurring', isUuid),
    search: params.get('q') ?? '',
```
       Replace with:
```ts
    recurringTypeIds: readList(params, 'recurring', isUuid),
    paymentStatuses: readList(params, 'payment', isPaymentStatus) as PaymentStatusFilter[],
    search: params.get('q') ?? '',
```
     - Find (anchor line `  writeList(params, 'rating', filters.ratings.map(String))`):
```ts
  for (const { field, param } of ID_PARAMS) writeList(params, param, filters[field])
  writeList(params, 'rating', filters.ratings.map(String))
```
       Replace with:
```ts
  for (const { field, param } of ID_PARAMS) writeList(params, param, filters[field])
  writeList(params, 'payment', filters.paymentStatuses)
  writeList(params, 'rating', filters.ratings.map(String))
```
   - In `cleaningJobUrlQuery.test.ts`:
     - Find (anchor line `  it('keeps only whole ratings from 0 to 5', () => {`):
```ts
  it('keeps only whole ratings from 0 to 5', () => {
    expect(parse('rating=0,3,6,x,2.5,3').filters.ratings).toEqual([0, 3])
  })
```
       Replace with:
```ts
  it('keeps only whole ratings from 0 to 5', () => {
    expect(parse('rating=0,3,6,x,2.5,3').filters.ratings).toEqual([0, 3])
  })

  it('reads and writes valid paymentStatuses and drops unknown values', () => {
    const query = parse('payment=awaiting_payment,bogus,partial,awaiting_payment')
    expect(query.filters.paymentStatuses).toEqual(['awaiting_payment', 'partial'])
    expect(serializeQuery(query).toString()).toBe('payment=awaiting_payment%2Cpartial')
  })
```

3. **Update `src/features/cleaning-jobs/utils/filterChips.ts` and `.test.ts`.**
   - In `filterChips.ts`:
     - Find (anchor line `  DATE_RANGE_LABELS,`):
```ts
import {
  DATE_RANGE_LABELS,
  isDateFilterActive,
  type CleaningJobFilters,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
```
       Replace with:
```ts
import {
  DATE_RANGE_LABELS,
  PAYMENT_STATUS_FILTER_LABELS,
  isDateFilterActive,
  type CleaningJobFilters,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
```
     - Find (anchor line `  for (const rating of filters.ratings) {`):
```ts
  for (const rating of filters.ratings) {
```
       Replace with:
```ts
  for (const status of filters.paymentStatuses) {
    chips.push({
      key: `paymentStatuses:${status}`,
      label: `Payment: ${PAYMENT_STATUS_FILTER_LABELS[status]}`,
      next: {
        ...filters,
        paymentStatuses: filters.paymentStatuses.filter((other) => other !== status),
      },
    })
  }
  for (const rating of filters.ratings) {
```
     - Find (anchor line `      filters.ratings,`):
```ts
      filters.recurringTypeIds,
      filters.ratings,
    ].filter((values) => values.length > 0).length + (filters.uninvoicedOnly ? 1 : 0)
```
       Replace with:
```ts
      filters.recurringTypeIds,
      filters.paymentStatuses,
      filters.ratings,
    ].filter((values) => values.length > 0).length + (filters.uninvoicedOnly ? 1 : 0)
```
   - In `filterChips.test.ts`:
     - Find (anchor line `        recurringTypeIds: ['r-1'],`):
```ts
        recurringTypeIds: ['r-1'],
        ratings: [4, 1],
      },
      LOOKUPS,
    )
    expect(chips.map((chip) => chip.label)).toEqual([
      'Scheduled: Last 3 months',
      'Search: "late"',
      'Cleaner: Ana Cruz',
      'Company: Acme',
      'Status: Booked',
      'Client: Xavier',
      'Client: Yara',
      'Cleaning type: Deep clean',
      'Recurring: Weekly',
      'Rating: 4 stars',
      'Rating: 1 star',
    ])
```
       Replace with:
```ts
        recurringTypeIds: ['r-1'],
        paymentStatuses: ['awaiting_payment', 'partial'],
        ratings: [4, 1],
      },
      LOOKUPS,
    )
    expect(chips.map((chip) => chip.label)).toEqual([
      'Scheduled: Last 3 months',
      'Search: "late"',
      'Cleaner: Ana Cruz',
      'Company: Acme',
      'Status: Booked',
      'Client: Xavier',
      'Client: Yara',
      'Cleaning type: Deep clean',
      'Recurring: Weekly',
      'Payment: Awaiting Payment',
      'Payment: Downpayment',
      'Rating: 4 stars',
      'Rating: 1 star',
    ])
```
     - Find (anchor line `    expect(zero?.next).toEqual({ ...filters, ratings: [5] })`):
```ts
    expect(zero?.next).toEqual({ ...filters, ratings: [5] })
  })
```
       Replace with:
```ts
    expect(zero?.next).toEqual({ ...filters, ratings: [5] })
  })

  it('removes only its own payment status value', () => {
    const filters = {
      ...EMPTY_FILTERS,
      paymentStatuses: ['draft', 'paid'] as ('draft' | 'paid')[],
    }
    const [first] = buildFilterChips(filters, LOOKUPS)
    expect(first?.label).toBe('Payment: Draft Invoice')
    expect(first?.next).toEqual({ ...filters, paymentStatuses: ['paid'] })
  })
```
     - Find (anchor line `        ratings: [3],`):
```ts
        cleaningStatusIds: ['s-1', 's-2'],
        ratings: [3],
        dateRange: 'current_week',
        search: 'late',
      }),
    ).toBe(3)
```
       Replace with:
```ts
        cleaningStatusIds: ['s-1', 's-2'],
        paymentStatuses: ['partial', 'paid'],
        ratings: [3],
        dateRange: 'current_week',
        search: 'late',
      }),
    ).toBe(4)
```

4. **Update `src/features/cleaning-jobs/api/fetchCleaningJobs.ts` and `.test.ts`.**
   - In `fetchCleaningJobs.ts`:
     - Find (anchor line `      ? { p_recurring_type_ids: filters.recurringTypeIds }`):
```ts
    ...(filters.recurringTypeIds.length > 0
      ? { p_recurring_type_ids: filters.recurringTypeIds }
      : {}),
  })
```
       Replace with:
```ts
    ...(filters.recurringTypeIds.length > 0
      ? { p_recurring_type_ids: filters.recurringTypeIds }
      : {}),
    ...(filters.paymentStatuses.length > 0
      ? { p_payment_statuses: filters.paymentStatuses }
      : {}),
  })
```
   - In `fetchCleaningJobs.test.ts`:
     - Find (anchor line `          recurringTypeIds: [],`):
```ts
          cleaningStatusIds: ['s1'],
          recurringTypeIds: [],
          search: ' oven ',
```
       Replace with:
```ts
          cleaningStatusIds: ['s1'],
          recurringTypeIds: [],
          paymentStatuses: [],
          search: ' oven ',
```
     - Find (anchor line `    expect(client.rpc).toHaveBeenCalledWith(` after `p_recurring_type_ids`):
```ts
    expect(client.rpc).toHaveBeenCalledWith(
      'get_cleaning_jobs',
      expect.objectContaining({ p_recurring_type_ids: ['rt-1'] }),
    )
  })
```
       Replace with:
```ts
    expect(client.rpc).toHaveBeenCalledWith(
      'get_cleaning_jobs',
      expect.objectContaining({ p_recurring_type_ids: ['rt-1'] }),
    )
  })

  it('sends p_payment_statuses when paymentStatuses is non-empty', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) }
    await fetchCleaningJobs(
      client as unknown as AppSupabaseClient,
      {
        ...DEFAULT_QUERY,
        filters: { ...EMPTY_FILTERS, paymentStatuses: ['awaiting_payment', 'partial'] },
      },
      'UTC',
    )
    expect(client.rpc).toHaveBeenCalledWith(
      'get_cleaning_jobs',
      expect.objectContaining({ p_payment_statuses: ['awaiting_payment', 'partial'] }),
    )
  })
```

   - **Gate (Phase 1):** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaning-jobs/utils/ src/features/cleaning-jobs/api/`
   - **Expect:** Zero lint/type errors and all targeted Vitest tests pass.

---

### Phase 2: `CleaningJobFilterBar` Payment Status select, E2E, and architecture status

5. **Update `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx` and `.test.tsx`.**
   - In `CleaningJobFilterBar.tsx`:
     - Find (anchor line `  DATE_RANGE_LABELS,`):
```ts
import {
  DATE_RANGE_LABELS,
  EMPTY_FILTERS,
  type CleaningJobFilters,
  type DateRangeKey,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
```
       Replace with:
```ts
import {
  DATE_RANGE_LABELS,
  EMPTY_FILTERS,
  PAYMENT_STATUS_FILTER_OPTIONS,
  type CleaningJobFilters,
  type DateRangeKey,
  type PaymentStatusFilter,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
```
     - Find (anchor line `            <Select` above `id={`${ids}-rating`}`):
```tsx
            <Select
              id={`${ids}-rating`}
```
       Replace with:
```tsx
            <Select
              id={`${ids}-payment-status`}
              aria-label="Payment status"
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              maxTagCount="responsive"
              placeholder="Any payment status"
              style={PANEL_SELECT_STYLE}
              options={[...PAYMENT_STATUS_FILTER_OPTIONS]}
              value={value.paymentStatuses}
              onChange={(paymentStatuses: PaymentStatusFilter[]) => {
                onChange({ ...value, paymentStatuses })
              }}
            />
            <Select
              id={`${ids}-rating`}
```
   - In `CleaningJobFilterBar.test.tsx`:
     - Find (anchor line `    expect(screen.getByText('Any recurring type')).toBeInTheDocument()`):
```tsx
    expect(screen.getByText('Any recurring type')).toBeInTheDocument()
    expect(screen.getByText('Any status')).toBeInTheDocument()
    expect(screen.getByText('Any rating')).toBeInTheDocument()
```
       Replace with:
```tsx
    expect(screen.getByText('Any recurring type')).toBeInTheDocument()
    expect(screen.getByText('Any status')).toBeInTheDocument()
    expect(screen.getByText('Any payment status')).toBeInTheDocument()
    expect(screen.getByText('Any rating')).toBeInTheDocument()
```
     - Find (anchor line `    await userEvent.click(screen.getByText('Weekly'))`):
```tsx
    await userEvent.click(screen.getByText('Weekly'))
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, recurringTypeIds: ['rt2'] })
  })
})
```
       Replace with:
```tsx
    await userEvent.click(screen.getByText('Weekly'))
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, recurringTypeIds: ['rt2'] })
  })

  it('lists payment status options and updates paymentStatuses', async () => {
    const onChange = setup()
    await userEvent.click(screen.getByRole('button', { name: /filters/i }))
    await userEvent.click(screen.getByRole('combobox', { name: 'Payment status' }))

    const labels = [
      'No Invoice',
      'Draft Invoice',
      'Awaiting Payment',
      'Downpayment',
      'Fully Paid',
    ]
    const elements = labels.map((label) => screen.getByText(label))
    expect(elements.map((el) => el.textContent)).toEqual(labels)

    await userEvent.click(screen.getByText('Awaiting Payment'))
    expect(onChange).toHaveBeenCalledWith({
      ...EMPTY_FILTERS,
      paymentStatuses: ['awaiting_payment'],
    })
  })
})
```

6. **Update `e2e/cleaning-jobs.spec.ts` to verify URL-backed payment status filtering on the real stack.**
   - Find (anchor line `    // Clear all empties the filters; the sort stays.`):
```ts
    // Clear all empties the filters; the sort stays.
    await chips.getByRole('button', { name: 'Clear all' }).click()
    await expect(page).not.toHaveURL(/status=/)
    await expect(page).toHaveURL(/sort=client/)
  })
```
     Replace with:
```ts
    // Clear all empties the filters; the sort stays.
    await chips.getByRole('button', { name: 'Clear all' }).click()
    await expect(page).not.toHaveURL(/status=/)
    await expect(page).toHaveURL(/sort=client/)
  })

  test('filters by Payment Status from the URL and shows the active filter chip', async ({
    page,
  }) => {
    await page.goto('/cleaning-jobs?payment=awaiting_payment')
    const chips = page.getByRole('group', { name: 'Active filters' })
    await expect(chips.getByText('Payment: Awaiting Payment')).toBeVisible({ timeout: 15_000 })
    await expect(dataRows(page)).not.toHaveCount(0)
    await expect(dataRows(page).first().getByText('Awaiting Payment')).toBeVisible()
  })
```

7. **Update `docs/architecture/0026-Invoice-Payments.md`** status line to `- Status: implemented` once `T3C-B116`, `T3C-F117`, `T3C-F118`, and `T3C-F119` are all implemented.

- **Gate (Full for F119):** `pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm exec playwright test e2e/cleaning-jobs.spec.ts`
- **Expect:** Zero lint/format/type errors, all Vitest suites pass without `.env.local`, and `e2e/cleaning-jobs.spec.ts` passes.

---

## Rollback

- Revert edits to `cleaningJobQuery.*`, `cleaningJobUrlQuery.*`, `filterChips.*`, `fetchCleaningJobs.*`, `CleaningJobFilterBar.*`, `e2e/cleaning-jobs.spec.ts`, and `docs/architecture/0026-Invoice-Payments.md`.

## Conventional commits

Branch: `feat/T3C-B116-F117-F118-F119-Invoice-Payments` (continuing after `T3C-F118`).

1. `feat(web): add payment status filter state, URL params and API param` (`src/features/cleaning-jobs/utils/cleaningJobQuery.*`, `cleaningJobUrlQuery.*`, `filterChips.*`, `src/features/cleaning-jobs/api/fetchCleaningJobs.*`) — `Refs: T3C-F119`
2. `feat(web): add Payment Status filter to CleaningJobFilterBar` (`src/features/cleaning-jobs/components/CleaningJobFilterBar.*`) — `Refs: T3C-F119`
3. `test(e2e): verify filtering Cleaning Jobs by Payment Status` (`e2e/cleaning-jobs.spec.ts`, `docs/architecture/0026-Invoice-Payments.md`) — `Refs: T3C-F119`

PR title: `feat(web): filter Cleaning Jobs list by Payment Status`
