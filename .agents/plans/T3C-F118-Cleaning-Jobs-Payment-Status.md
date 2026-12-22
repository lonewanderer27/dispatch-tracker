# T3C-F118 Cleaning Jobs Payment Status column

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Depends on **T3C-B116** (`get_cleaning_jobs` returning `payment_status`, `payment_percent`, `payment_invoice_id`, `payment_invoice_number`, `payment_invoice_total`, `payment_paid_amount` and supporting `p_sort_by = 'payment_status'`).
- Dispatchers viewing the Cleaning Jobs list need a `"Payment Status"` column showing at a glance whether each job has `"No Invoice"`, `"Draft Invoice"`, `"Awaiting Payment"`, `"<NN>% Downpayment"`, or `"Fully Paid"`, with direct navigation to the linked invoice when one exists.

## Facts (verified 2026-12-22)

1. Prerequisite `T3C-B116` has been implemented: `src/types/database.types.ts` includes `payment_status`, `payment_percent`, `payment_invoice_id`, `payment_invoice_number`, `payment_invoice_total`, and `payment_paid_amount` on `get_cleaning_jobs['Returns'][number]`, and `src/types/db.ts` currently omits those 6 columns on `CleaningJobListRow`.
2. `src/features/cleaning-jobs/utils/columnOrder.ts` lines 2-17 define `DEFAULT_COLUMN_ORDER` ending with `'rating', 'rate'`. `parseColumnOrder` appends any new column missing from localStorage.
3. `src/features/cleaning-jobs/utils/cleaningJobQuery.ts` line 2 defines `CleaningJobSortKey`.
4. `src/features/cleaning-jobs/utils/cleaningJobUrlQuery.ts` lines 16-24 define `SORT_KEYS`.
5. `src/features/cleaning-jobs/pages/CleaningJobList.tsx` lines 91-99 define `SORT_KEYS`, and lines 398-776 define `columns`.
6. `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx` lines 180-212 and `src/features/cleaning-jobs/utils/invoiceCreateUrl.test.ts` lines 9-41 define `job(overrides)` helpers returning `CleaningJobListRow`.
7. `e2e/cleaning-jobs.spec.ts` lines 17-21 check the Cleaning Jobs list as `AUTH.user` and lines 33 and 77 index `td:nth-child(3)` (`Status`). Adding `'payment_status'` after `'rate'` does not shift earlier column indices.

## Decisions already made (do not reopen)

- **Column key & placement:** `'payment_status'` added to `DEFAULT_COLUMN_ORDER` directly after `'rate'` (so `Rate (CAD)` and `Payment Status` sit together right before `Actions`). Title: `'Payment Status'`. Supports server-side sorting via `sortBy: 'payment_status'`.
- **Exact display labels & motif colors:**
  - `no_invoice` → `"No Invoice"` (`'default'`)
  - `draft` → `"Draft Invoice"` (`'gold'`)
  - `awaiting_payment` → `"Awaiting Payment"` (`'blue'`)
  - `partial` → `"<NN>% Downpayment"` (`'orange'`, using `payment_percent`)
  - `paid` → `"Fully Paid"` (`'green'`)
- **Invoice navigation & tooltip:** When `payment_invoice_id` is non-null, the pill links to `/invoices/show/${record.payment_invoice_id}` and shows a tooltip with the invoice number and paid/total amounts (e.g. `TT-20261115-01 · $80.00 / $200.00 paid` or `TT-20261115-01 · $187.00`).

### Open questions (do not block)

- Filtering Cleaning Jobs by payment status is not requested in `T3C-F118` (covered in `T3C-F119`).

## Out of scope

- Invoice payment recording modal and View Invoice payments list (`T3C-F117`).
- Filtering Cleaning Jobs by payment status (`T3C-F119`).

---

## Steps

### Phase 1: Types, helpers, column order, and URL sort support

0. **Baseline.** Verify `src/types/database.types.ts` includes `payment_status`, `payment_percent`, `payment_invoice_id`, `payment_invoice_number`, `payment_invoice_total`, and `payment_paid_amount` on `get_cleaning_jobs['Returns'][number]`. If not, **stop and report**.

1. **Expose the `payment_*` fields on `CleaningJobListRow` in `src/types/db.ts`.**
   - Find (anchor line `  | 'recurring_type_color'`):
```ts
  | 'recurring_type_color'
  | 'payment_status'
  | 'payment_percent'
  | 'payment_invoice_id'
  | 'payment_invoice_number'
  | 'payment_invoice_total'
  | 'payment_paid_amount'
> & {
  avg_rating: number | null
  // The job's contact (0065_get_cleaning_jobs_contact.sql). Null when the job has no contact, or
  // the value is missing or blank.
  contact_no: string | null
  whatsapp: string | null
  messenger_link: string | null
  recurring_type_id: string | null
  recurring_type_name: string | null
  recurring_type_color: string | null
```
   - Replace with:
```ts
  | 'recurring_type_color'
  | 'payment_status'
  | 'payment_percent'
  | 'payment_invoice_id'
  | 'payment_invoice_number'
  | 'payment_invoice_total'
  | 'payment_paid_amount'
> & {
  avg_rating: number | null
  // The job's contact (0065_get_cleaning_jobs_contact.sql). Null when the job has no contact, or
  // the value is missing or blank.
  contact_no: string | null
  whatsapp: string | null
  messenger_link: string | null
  recurring_type_id: string | null
  recurring_type_name: string | null
  recurring_type_color: string | null
  payment_status: 'no_invoice' | 'draft' | 'awaiting_payment' | 'partial' | 'paid'
  payment_percent: number | null
  payment_invoice_id: string | null
  payment_invoice_number: string | null
  payment_invoice_total: number | null
  payment_paid_amount: number | null
```

2. **Create `src/features/cleaning-jobs/utils/paymentStatus.ts` and `.test.ts`.**
   - `src/features/cleaning-jobs/utils/paymentStatus.ts`:
```ts
import type { ColorMotif } from '@/shared/color-motif/colorMotif'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import type { CleaningJobListRow } from '@/types/db'

export interface PaymentStatusBadge {
  label: string
  motif: ColorMotif
  tooltip: string | null
}

type PaymentStatusInput = Pick<
  CleaningJobListRow,
  | 'payment_status'
  | 'payment_percent'
  | 'payment_invoice_number'
  | 'payment_invoice_total'
  | 'payment_paid_amount'
>

/** Maps a cleaning job's database payment status into its display label, pill colour, and tooltip. */
export function formatJobPaymentStatus(row: PaymentStatusInput): PaymentStatusBadge {
  const invoiceNo = row.payment_invoice_number
  const total = row.payment_invoice_total
  const paid = row.payment_paid_amount ?? 0
  const invoiceTooltip =
    invoiceNo && total !== null
      ? paid > 0 && paid < total
        ? `${invoiceNo} · ${formatCad(paid)} / ${formatCad(total)} paid`
        : `${invoiceNo} · ${formatCad(total)}`
      : null

  switch (row.payment_status) {
    case 'draft':
      return { label: 'Draft Invoice', motif: 'gold', tooltip: invoiceTooltip }
    case 'awaiting_payment':
      return { label: 'Awaiting Payment', motif: 'blue', tooltip: invoiceTooltip }
    case 'partial':
      return {
        label: `${String(row.payment_percent ?? 0)}% Downpayment`,
        motif: 'orange',
        tooltip: invoiceTooltip,
      }
    case 'paid':
      return { label: 'Fully Paid', motif: 'green', tooltip: invoiceTooltip }
    case 'no_invoice':
    default:
      return { label: 'No Invoice', motif: 'default', tooltip: null }
  }
}
```
   - `src/features/cleaning-jobs/utils/paymentStatus.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { formatJobPaymentStatus } from '@/features/cleaning-jobs/utils/paymentStatus'

const base = {
  payment_percent: null,
  payment_invoice_number: null,
  payment_invoice_total: null,
  payment_paid_amount: null,
}

describe('formatJobPaymentStatus', () => {
  it('formats no_invoice', () => {
    expect(formatJobPaymentStatus({ ...base, payment_status: 'no_invoice' })).toEqual({
      label: 'No Invoice',
      motif: 'default',
      tooltip: null,
    })
  })

  it('formats draft with invoice tooltip', () => {
    expect(
      formatJobPaymentStatus({
        ...base,
        payment_status: 'draft',
        payment_invoice_number: 'TT-20261201-01',
        payment_invoice_total: 200,
        payment_paid_amount: 0,
      }),
    ).toEqual({
      label: 'Draft Invoice',
      motif: 'gold',
      tooltip: 'TT-20261201-01 · $200.00',
    })
  })

  it('formats awaiting_payment', () => {
    expect(
      formatJobPaymentStatus({
        ...base,
        payment_status: 'awaiting_payment',
        payment_percent: 0,
        payment_invoice_number: 'TT-20261201-02',
        payment_invoice_total: 150,
        payment_paid_amount: 0,
      }),
    ).toEqual({
      label: 'Awaiting Payment',
      motif: 'blue',
      tooltip: 'TT-20261201-02 · $150.00',
    })
  })

  it('formats partial downpayment with paid/total tooltip', () => {
    expect(
      formatJobPaymentStatus({
        ...base,
        payment_status: 'partial',
        payment_percent: 40,
        payment_invoice_number: 'TT-20261201-03',
        payment_invoice_total: 200,
        payment_paid_amount: 80,
      }),
    ).toEqual({
      label: '40% Downpayment',
      motif: 'orange',
      tooltip: 'TT-20261201-03 · $80.00 / $200.00 paid',
    })
  })

  it('formats paid', () => {
    expect(
      formatJobPaymentStatus({
        ...base,
        payment_status: 'paid',
        payment_percent: 100,
        payment_invoice_number: 'TT-20261201-04',
        payment_invoice_total: 200,
        payment_paid_amount: 200,
      }),
    ).toEqual({
      label: 'Fully Paid',
      motif: 'green',
      tooltip: 'TT-20261201-04 · $200.00',
    })
  })
})
```

3. **Update `src/features/cleaning-jobs/utils/columnOrder.ts` and `.test.ts`.**
   - In `columnOrder.ts`, find (anchor line `  'rate',`):
```ts
  'rating',
  'rate',
] as const
```
     Replace with:
```ts
  'rating',
  'rate',
  'payment_status',
] as const
```
   - In `columnOrder.test.ts`, find (anchor line `    expect(DEFAULT_COLUMN_ORDER).toContain('recurring_type')`):
```ts
    expect(DEFAULT_COLUMN_ORDER).toContain('recurring_type')
    expect(parseColumnOrder(null)).toEqual([...DEFAULT_COLUMN_ORDER])
```
     Replace with:
```ts
    expect(DEFAULT_COLUMN_ORDER).toContain('recurring_type')
    expect(DEFAULT_COLUMN_ORDER).toContain('payment_status')
    expect(parseColumnOrder(null)).toEqual([...DEFAULT_COLUMN_ORDER])
```

4. **Update `src/features/cleaning-jobs/utils/cleaningJobQuery.ts`, `cleaningJobUrlQuery.ts`, and `cleaningJobUrlQuery.test.ts`.**
   - In `cleaningJobQuery.ts`, find (anchor line `export type CleaningJobSortKey =`):
```ts
export type CleaningJobSortKey =
  'schedule' | 'client' | 'status' | 'cleaning_type' | 'recurring_type' | 'rating' | 'rate'
```
     Replace with:
```ts
export type CleaningJobSortKey =
  | 'schedule'
  | 'client'
  | 'status'
  | 'cleaning_type'
  | 'recurring_type'
  | 'payment_status'
  | 'rating'
  | 'rate'
```
   - In `cleaningJobUrlQuery.ts`, find (anchor line `  'recurring_type',`):
```ts
  'cleaning_type',
  'recurring_type',
  'rating',
  'rate',
]
```
     Replace with:
```ts
  'cleaning_type',
  'recurring_type',
  'payment_status',
  'rating',
  'rate',
]
```
   - In `cleaningJobUrlQuery.test.ts`, find (anchor line `    expect(serializeQuery(recurring).toString()).toBe('sort=recurring_type')`):
```ts
    const recurring = parse('sort=recurring_type&dir=desc')
    expect(recurring.sortBy).toBe('recurring_type')
    expect(recurring.sortDir).toBe('desc')
    expect(serializeQuery(recurring).toString()).toBe('sort=recurring_type')
  })
```
     Replace with:
```ts
    const recurring = parse('sort=recurring_type&dir=desc')
    expect(recurring.sortBy).toBe('recurring_type')
    expect(recurring.sortDir).toBe('desc')
    expect(serializeQuery(recurring).toString()).toBe('sort=recurring_type')

    const paymentStatus = parse('sort=payment_status&dir=asc')
    expect(paymentStatus.sortBy).toBe('payment_status')
    expect(paymentStatus.sortDir).toBe('asc')
    expect(serializeQuery(paymentStatus).toString()).toBe('sort=payment_status&dir=asc')
  })
```

5. **Update `src/features/cleaning-jobs/utils/invoiceCreateUrl.test.ts`.**
   - Find (anchor line `    recurring_type_color: null,`):
```ts
    recurring_type_id: null,
    recurring_type_name: null,
    recurring_type_color: null,
    total_count: 1,
```
     Replace with:
```ts
    recurring_type_id: null,
    recurring_type_name: null,
    recurring_type_color: null,
    payment_status: 'no_invoice',
    payment_percent: null,
    payment_invoice_id: null,
    payment_invoice_number: null,
    payment_invoice_total: null,
    payment_paid_amount: null,
    total_count: 1,
```

   - **Gate (Phase 1):** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/cleaning-jobs/utils/`
   - **Expect:** Zero lint/type errors (excluding `CleaningJobList.tsx` / `CleaningJobList.test.tsx` until Phase 2, or run `vitest run src/features/cleaning-jobs/utils/` first) and all utils tests pass.

---

### Phase 2: `CleaningJobList` column, tests, E2E, and architecture status

6. **Update `src/features/cleaning-jobs/pages/CleaningJobList.tsx`.**
   - Find (anchor line `import { notesPreview } from '@/features/cleaning-jobs/utils/notesPreview'`):
```ts
import { notesPreview } from '@/features/cleaning-jobs/utils/notesPreview'
import { invoiceCreateUrl } from '@/features/cleaning-jobs/utils/invoiceCreateUrl'
```
     Replace with:
```ts
import { notesPreview } from '@/features/cleaning-jobs/utils/notesPreview'
import { formatJobPaymentStatus } from '@/features/cleaning-jobs/utils/paymentStatus'
import { invoiceCreateUrl } from '@/features/cleaning-jobs/utils/invoiceCreateUrl'
```
   - Find (anchor line `  'recurring_type',` inside `SORT_KEYS`):
```ts
  'cleaning_type',
  'recurring_type',
  'rating',
  'rate',
]
```
     Replace with:
```ts
  'cleaning_type',
  'recurring_type',
  'payment_status',
  'rating',
  'rate',
]
```
   - Find (anchor line `      actions: (`):
```tsx
      rate: (
        <Table.Column<CleaningJobListRow>
          key="rate"
          title="Rate (CAD)"
          dataIndex="rate"
          sorter
          sortOrder={sortOrderFor('rate')}
          {...headerCell('rate')}
          render={(value: number) => CAD.format(value)}
        />
      ),
      actions: (
```
     Replace with:
```tsx
      rate: (
        <Table.Column<CleaningJobListRow>
          key="rate"
          title="Rate (CAD)"
          dataIndex="rate"
          sorter
          sortOrder={sortOrderFor('rate')}
          {...headerCell('rate')}
          render={(value: number) => CAD.format(value)}
        />
      ),
      payment_status: (
        <Table.Column<CleaningJobListRow>
          key="payment_status"
          title="Payment Status"
          sorter
          sortOrder={sortOrderFor('payment_status')}
          {...headerCell('payment_status')}
          render={(_, record) => {
            const { label, motif, tooltip } = formatJobPaymentStatus(record)
            const tag = <ColorMotifTag motif={motif}>{label}</ColorMotifTag>
            const linked = record.payment_invoice_id ? (
              <Link to={`/invoices/show/${record.payment_invoice_id}`}>{tag}</Link>
            ) : (
              tag
            )
            return tooltip ? <Tooltip title={tooltip}>{linked}</Tooltip> : linked
          }}
        />
      ),
      actions: (
```

7. **Update `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`.**
   - Find (anchor line `    recurring_type_color: null,` inside `function job(`):
```ts
    recurring_type_id: null,
    recurring_type_name: null,
    recurring_type_color: null,
    total_count: 1,
    ...overrides,
```
     Replace with:
```ts
    recurring_type_id: null,
    recurring_type_name: null,
    recurring_type_color: null,
    payment_status: 'no_invoice',
    payment_percent: null,
    payment_invoice_id: null,
    payment_invoice_number: null,
    payment_invoice_total: null,
    payment_paid_amount: null,
    total_count: 1,
    ...overrides,
```
   - Find (anchor line `    expect(screen.getByTestId('search')).toHaveTextContent('sort=recurring_type&dir=asc')`):
```tsx
    expect(screen.getByTestId('search')).toHaveTextContent('sort=recurring_type&dir=asc')
  })
})
```
     Replace with:
```tsx
    expect(screen.getByTestId('search')).toHaveTextContent('sort=recurring_type&dir=asc')
  })

  it('renders all five Payment Status labels and links invoiced jobs to View Invoice', () => {
    useCleaningJobs.mockReturnValue({
      data: {
        rows: [
          job({ id: 'j1', client_name: 'Client One', payment_status: 'no_invoice' }),
          job({
            id: 'j2',
            client_name: 'Client Two',
            payment_status: 'draft',
            payment_invoice_id: 'inv-2',
            payment_invoice_number: 'TT-20261201-02',
            payment_invoice_total: 150,
            payment_paid_amount: 0,
          }),
          job({
            id: 'j3',
            client_name: 'Client Three',
            payment_status: 'awaiting_payment',
            payment_percent: 0,
            payment_invoice_id: 'inv-3',
            payment_invoice_number: 'TT-20261201-03',
            payment_invoice_total: 150,
            payment_paid_amount: 0,
          }),
          job({
            id: 'j4',
            client_name: 'Client Four',
            payment_status: 'partial',
            payment_percent: 40,
            payment_invoice_id: 'inv-4',
            payment_invoice_number: 'TT-20261201-04',
            payment_invoice_total: 200,
            payment_paid_amount: 80,
          }),
          job({
            id: 'j5',
            client_name: 'Client Five',
            payment_status: 'paid',
            payment_percent: 100,
            payment_invoice_id: 'inv-5',
            payment_invoice_number: 'TT-20261201-05',
            payment_invoice_total: 200,
            payment_paid_amount: 200,
          }),
        ],
        total: 5,
      },
      isFetching: false,
      error: null,
    })

    renderList()

    expect(screen.getByRole('columnheader', { name: /Payment Status/ })).toBeInTheDocument()
    expect(screen.getByText('No Invoice')).toHaveClass('ant-tag-default')
    expect(screen.getByText('Draft Invoice')).toHaveClass('ant-tag-gold')
    expect(screen.getByText('Awaiting Payment')).toHaveClass('ant-tag-blue')
    expect(screen.getByText('40% Downpayment')).toHaveClass('ant-tag-orange')
    expect(screen.getByText('Fully Paid')).toHaveClass('ant-tag-green')
    expect(screen.getByText('40% Downpayment').closest('a')).toHaveAttribute(
      'href',
      '/invoices/show/inv-4',
    )
  })

  it('writes payment_status sort to the URL when the Payment Status header is clicked', async () => {
    renderList()
    await user.click(screen.getByRole('columnheader', { name: /Payment Status/ }))
    expect(screen.getByTestId('search')).toHaveTextContent('sort=payment_status&dir=asc')
  })
})
```

8. **Update `e2e/cleaning-jobs.spec.ts` to verify the Payment Status column renders on the real stack.**
   - Find (anchor line `  test('lists the jobs with every column, newest first, ten to a page', async ({ page }) => {`):
```ts
  test('lists the jobs with every column, newest first, ten to a page', async ({ page }) => {
    await page.goto('/cleaning-jobs')
    const rows = page.locator('tbody tr.ant-table-row')
    await expect(rows).toHaveCount(10)
  })
```
     Replace with:
```ts
  test('lists the jobs with every column, newest first, ten to a page', async ({ page }) => {
    await page.goto('/cleaning-jobs')
    const rows = page.locator('tbody tr.ant-table-row')
    await expect(rows).toHaveCount(10)
    await expect(page.getByRole('columnheader', { name: /Payment Status/ })).toBeVisible()
  })
```

9. **Update `docs/architecture/0026-Invoice-Payments.md`** status line to `- Status: in progress (T3C-B116, T3C-F117, T3C-F118 implemented)` (set to `implemented` in `T3C-F119`).

- **Gate (Full for F118):** `pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm exec playwright test e2e/cleaning-jobs.spec.ts`
- **Expect:** Zero lint/format/type errors, all Vitest suites pass without `.env.local`, and `e2e/cleaning-jobs.spec.ts` passes.

---

## Rollback

- Revert edits to `src/types/db.ts`, `columnOrder.*`, `cleaningJobQuery.*`, `cleaningJobUrlQuery.*`, `invoiceCreateUrl.test.ts`, `CleaningJobList.*`, `e2e/cleaning-jobs.spec.ts`, and `docs/architecture/0026-Invoice-Payments.md`.
- Delete `src/features/cleaning-jobs/utils/paymentStatus.ts` and `src/features/cleaning-jobs/utils/paymentStatus.test.ts`.

## Conventional commits

Branch: `feat/T3C-B116-F117-F118-F119-Invoice-Payments` (continuing after `T3C-F117`).

1. `feat(web): add cleaning job payment status types, helpers and URL sort` (`src/types/db.ts`, `src/features/cleaning-jobs/utils/paymentStatus.*`, `columnOrder.*`, `cleaningJobQuery.ts`, `cleaningJobUrlQuery.*`, `invoiceCreateUrl.test.ts`) — `Refs: T3C-F118`
2. `feat(web): display Payment Status column in Cleaning Jobs list` (`src/features/cleaning-jobs/pages/CleaningJobList.*`) — `Refs: T3C-F118`
3. `test(e2e): verify Payment Status column on Cleaning Jobs` (`e2e/cleaning-jobs.spec.ts`, `docs/architecture/0026-Invoice-Payments.md`) — `Refs: T3C-F118`

PR title: `feat(web): add Payment Status column to Cleaning Jobs list`
