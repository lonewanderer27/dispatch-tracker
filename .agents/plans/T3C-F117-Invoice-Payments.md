# T3C-F117 Invoice partial/full payment modal and View Invoice payments list

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Depends on **T3C-B116** (`payments` table, `get_invoice_payments`, `record_invoice_payment`, `delete_invoice_payment`, updated `mark_invoice_paid` / `unmark_invoice_paid`, and `paid_amount` on `get_invoices` / `get_invoices_for_cleaning_jobs`).
- Users marking a Sent invoice paid need a clean, mistake-proof way to either mark the invoice as **fully paid** (paying the full remaining balance) or file a **partial payment**, and anyone viewing an invoice needs to see its payment history, progress toward total, remaining balance, and (for Admins) add or remove payments.

## Facts (verified 2026-12-22)

1. Prerequisite `T3C-B116` has been implemented: `src/types/database.types.ts` includes `get_invoice_payments`, `record_invoice_payment`, `delete_invoice_payment`, and `paid_amount` on `get_invoices['Returns'][number]` and `get_invoices_for_cleaning_jobs['Returns'][number]`.
2. `src/shared/invoice-check/invoiceStatus.ts` lines 13-17 define `InvoiceRef` (`id`, `invoice_number`, `status_id`), re-exported by `src/features/invoices/utils/invoiceStatus.ts`.
3. `src/features/invoices/utils/invoiceKeys.ts` defines `invoiceKeys` (all keys begin with `invoiceKeys.all = ['invoices']`).
4. `src/features/invoices/hooks/useInvoiceMutation.ts` invalidates `invoiceKeys.all` on success and on `40001` conflict.
5. `src/features/invoices/api/fetchInvoices.ts` lines 14-26 define `InvoiceListRow` (currently omitting `paid_amount` per `T3C-B116`) and map `get_invoices` rows. `fetchInvoices.test.ts` and `InvoiceList.test.tsx` construct `InvoiceListRow` objects.
6. `src/shared/invoice-check/fetchInvoicesForCleaningJobs.ts` defines `ExistingJobInvoice` and maps `get_invoices_for_cleaning_jobs` rows.
7. `src/features/invoices/components/MarkPaidModal.tsx` currently renders a modal with `paid_on`, `method`, and `reference` calling `markInvoicePaid`.
8. `src/features/invoices/components/InvoiceActions.tsx` lines 37-143 render action buttons (`View`, `Edit`, `Mark paid`, `Unmark paid`, `Void`) and mount `<MarkPaidModal>` when `markingPaid` is true.
9. `src/features/invoices/pages/InvoiceList.tsx` lines 305-324 render Status and Actions columns.
10. `src/features/invoices/pages/InvoiceShow.tsx` lines 176-195 render a `Payment` `<Descriptions>` block only when `invoice.invoice_status_id === PAID_STATUS_ID`.
11. `e2e/invoices.spec.ts` has 1 test (`an Admin previews client and Maids in Pink templates, saves a Maids in Pink draft, and voids it`).

## Decisions already made (do not reopen)

- **Modal UX (`MarkPaidModal`):**
  - Displays a theme-adaptive balance summary header (`Invoice total`, `Paid so far`, `Remaining balance`, plus a thin `<Progress>` bar whenever `paid_amount > 0`).
  - Offers a two-option `<Segmented block>` selector:
    1. **Mark as fully paid** (`'full'`, default): explains it records the full remaining balance (`$X`) and marks the invoice **Paid**; calls `markInvoicePaid`.
    2. **Partial payment** (`'partial'`): shows an `Amount (CAD)` `InputNumber` (`0.01` to `remainingBalance`), quick-fill percentage chips (`25%`, `50%`, `75%` of total, shown when `<= remainingBalance`), and live feedback (`"<NN>% downpayment of total · $Y remaining (invoice stays Sent)"`, or `"Covers the remaining balance — this invoice will be marked Paid."` when exact); calls `recordInvoicePayment`.
  - Disabled `'partial'` option when `remainingBalance <= 0` (e.g. a `$0.00` invoice).
  - Zero-extra-fetch fast path: when `invoice.total` and `invoice.paid_amount` are supplied (from `InvoiceList` or `InvoiceShow`), renders immediately with zero extra queries; only falls back to `useInvoicePayments` / `useInvoice` if either prop is omitted.
- **View Invoice Payments UX (`InvoicePaymentsSection` on `InvoiceShow`):**
  - Shown below the invoice `<Descriptions>` whenever `invoice.invoice_status_id !== DRAFT_STATUS_ID`.
  - Header shows `Payments`, a status pill (`Awaiting Payment` blue, `<NN>% Downpayment` orange, or `Fully Paid` green), and a `+ Record payment` button when `canEdit && status === SENT_STATUS_ID`.
  - Summary bar shows `Paid`, `Total`, `Remaining`, and a `<Progress>` bar.
  - Chronological `<Table>` (`Paid on`, `Method`, `Reference`, `Amount`, and a `Remove` icon button with confirmation for users with `invoices:edit` when status is not `Void`; removing a payment on a `Paid` invoice warns that the invoice will return to `Sent`).
- **Invoices List & Actions:**
  - `InvoiceList` passes `total` and `paid_amount` to `InvoiceActions`, and displays a subtle secondary progress note below `Sent` pills when partial payments exist (`<NN>% paid ($X)`).
  - `InvoiceActions` updates the `Unmark paid` confirmation message to state that all recorded payments for the invoice will be cleared.
  - `useInvoiceMutation` invalidates both `invoiceKeys.all` and `['cleaning-jobs']` so Cleaning Jobs payment statuses refresh immediately after any payment change.

### Open questions (do not block)

- None.

## Out of scope

- Cleaning Jobs "Payment Status" column (`T3C-F118`) and "Filter by Payment Status" (`T3C-F119`).
- Editing an existing payment row in-place (users can remove a mistyped payment and record the corrected one).

---

## Steps

### Phase 1: Payment API functions, hooks, query keys, and types

0. **Baseline.** Verify `src/types/database.types.ts` defines `get_invoice_payments`, `record_invoice_payment`, and `delete_invoice_payment`. If not, **stop and report**.

1. **Update `src/features/invoices/utils/invoiceKeys.ts`.**
   - Find (anchor line `  detail: (id: string) => [...invoiceKeys.all, 'detail', id] as const,`):
```ts
  detail: (id: string) => [...invoiceKeys.all, 'detail', id] as const,
  render: (body: unknown) => [...invoiceKeys.all, 'render', body] as const,
```
   - Replace with:
```ts
  detail: (id: string) => [...invoiceKeys.all, 'detail', id] as const,
  payments: (id: string) => [...invoiceKeys.all, 'payments', id] as const,
  render: (body: unknown) => [...invoiceKeys.all, 'render', body] as const,
```

2. **Update `src/features/invoices/hooks/useInvoiceMutation.ts`.**
   - Find (anchor line `    onSuccess: () => queryClient.invalidateQueries({ queryKey: invoiceKeys.all }),`):
```ts
    onSuccess: () => queryClient.invalidateQueries({ queryKey: invoiceKeys.all }),
    onError: async (error) => {
      if (isConflict(error)) await queryClient.invalidateQueries({ queryKey: invoiceKeys.all })
    },
```
   - Replace with:
```ts
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: invoiceKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['cleaning-jobs'] }),
      ])
    },
    onError: async (error) => {
      if (isConflict(error)) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: invoiceKeys.all }),
          queryClient.invalidateQueries({ queryKey: ['cleaning-jobs'] }),
        ])
      }
    },
```

3. **Create `src/features/invoices/api/fetchInvoicePayments.ts` and `.test.ts`.**
   - `src/features/invoices/api/fetchInvoicePayments.ts`:
```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'
import { throwIfError } from '@/features/invoices/utils/rpcError'

type PaymentRow = Database['public']['Functions']['get_invoice_payments']['Returns'][number]

/** One recorded payment against an invoice, ordered chronologically. */
export type InvoicePayment = Omit<PaymentRow, 'payment_method' | 'payment_reference' | 'note'> & {
  payment_method: string | null
  payment_reference: string | null
  note: string | null
}

/** Calls get_invoice_payments: returns all payments recorded for one invoice. */
export async function fetchInvoicePayments(
  client: AppSupabaseClient,
  invoiceId: string,
): Promise<InvoicePayment[]> {
  const { data, error } = await client.rpc('get_invoice_payments', {
    p_invoice_id: invoiceId,
  })
  throwIfError(error)
  return (data ?? []).map((row) => ({
    id: row.id,
    invoice_id: row.invoice_id,
    amount: row.amount,
    paid_on: row.paid_on,
    payment_method: row.payment_method,
    payment_reference: row.payment_reference,
    note: row.note,
    created_at: row.created_at,
  }))
}
```
   - `src/features/invoices/api/fetchInvoicePayments.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchInvoicePayments } from '@/features/invoices/api/fetchInvoicePayments'
import { RpcError } from '@/features/invoices/utils/rpcError'

describe('fetchInvoicePayments', () => {
  it('calls get_invoice_payments and returns mapped payments', async () => {
    const row = {
      id: 'p1',
      invoice_id: 'i1',
      amount: 100,
      paid_on: '2026-12-05',
      payment_method: 'Cash',
      payment_reference: null,
      note: 'Initial deposit',
      created_at: '2026-12-05T10:00:00+00:00',
    }
    const client = { rpc: vi.fn().mockResolvedValue({ data: [row], error: null }) }
    const result = await fetchInvoicePayments(client as unknown as AppSupabaseClient, 'i1')
    expect(client.rpc).toHaveBeenCalledWith('get_invoice_payments', { p_invoice_id: 'i1' })
    expect(result).toEqual([row])
  })

  it('throws RpcError when the call fails', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'denied', code: '42501' } }),
    }
    await expect(
      fetchInvoicePayments(client as unknown as AppSupabaseClient, 'i1'),
    ).rejects.toEqual(new RpcError('denied', '42501'))
  })
})
```

4. **Create `src/features/invoices/api/recordInvoicePayment.ts` and `.test.ts`, and update `markInvoicePaid.ts` and `.test.ts` to forward `note`.**
   - `src/features/invoices/api/recordInvoicePayment.ts`:
```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

export interface RecordInvoicePaymentInput {
  invoiceId: string
  /** The status the screen showed; refused (40001) if it changed. */
  expectedStatusId: string
  amount: number
  /** `YYYY-MM-DD`, not in the future. */
  paidOn: string
  method: string | null
  reference: string | null
  note: string | null
}

/**
 * Calls record_invoice_payment for a partial or settling payment against a Sent invoice.
 * Throws RpcError with the database message and code.
 */
export async function recordInvoicePayment(
  client: AppSupabaseClient,
  input: RecordInvoicePaymentInput,
): Promise<void> {
  const { error } = await client.rpc('record_invoice_payment', {
    p_invoice_id: input.invoiceId,
    p_expected_status_id: input.expectedStatusId,
    p_amount: input.amount,
    p_paid_on: input.paidOn,
    p_payment_method: input.method ?? undefined,
    p_payment_reference: input.reference ?? undefined,
    p_note: input.note ?? undefined,
  })
  throwIfError(error)
}
```
   - `src/features/invoices/api/recordInvoicePayment.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { recordInvoicePayment } from '@/features/invoices/api/recordInvoicePayment'
import { RpcError } from '@/features/invoices/utils/rpcError'

const input = {
  invoiceId: 'i1',
  expectedStatusId: 's2',
  amount: 75.5,
  paidOn: '2026-12-09',
  method: 'Cash',
  reference: null,
  note: 'Deposit',
}

describe('recordInvoicePayment', () => {
  it('calls record_invoice_payment with amount and payment details', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'p1', error: null }) }
    await recordInvoicePayment(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('record_invoice_payment', {
      p_invoice_id: 'i1',
      p_expected_status_id: 's2',
      p_amount: 75.5,
      p_paid_on: '2026-12-09',
      p_payment_method: 'Cash',
      p_payment_reference: undefined,
      p_note: 'Deposit',
    })
  })

  it('throws RpcError when refused by the database', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'exceeds balance', code: '22023' },
      }),
    }
    await expect(
      recordInvoicePayment(client as unknown as AppSupabaseClient, input),
    ).rejects.toEqual(new RpcError('exceeds balance', '22023'))
  })
})
```
   - In `src/features/invoices/api/markInvoicePaid.ts`:
     - Find (anchor line `  reference: string | null`):
```ts
  method: string | null
  reference: string | null
}

/** Calls mark_invoice_paid (Sent to Paid). Throws an RpcError with the database message and code. */
export async function markInvoicePaid(
  client: AppSupabaseClient,
  input: MarkInvoicePaidInput,
): Promise<void> {
  const { error } = await client.rpc('mark_invoice_paid', {
    p_invoice_id: input.invoiceId,
    p_expected_status_id: input.expectedStatusId,
    p_paid_on: input.paidOn,
    p_payment_method: input.method ?? undefined,
    p_payment_reference: input.reference ?? undefined,
  })
```
       Replace with:
```ts
  method: string | null
  reference: string | null
  note?: string | null
}

/** Calls mark_invoice_paid (Sent to Paid). Throws an RpcError with the database message and code. */
export async function markInvoicePaid(
  client: AppSupabaseClient,
  input: MarkInvoicePaidInput,
): Promise<void> {
  const { error } = await client.rpc('mark_invoice_paid', {
    p_invoice_id: input.invoiceId,
    p_expected_status_id: input.expectedStatusId,
    p_paid_on: input.paidOn,
    p_payment_method: input.method ?? undefined,
    p_payment_reference: input.reference ?? undefined,
    p_note: input.note ?? undefined,
  })
```
   - In `src/features/invoices/api/markInvoicePaid.test.ts`:
     - Find (anchor line `      p_payment_reference: undefined,`):
```ts
      p_payment_method: 'Cheque',
      p_payment_reference: undefined,
    })
```
       Replace with:
```ts
      p_payment_method: 'Cheque',
      p_payment_reference: undefined,
      p_note: undefined,
    })
```

5. **Create `src/features/invoices/api/deleteInvoicePayment.ts` and `.test.ts`.**
   - `src/features/invoices/api/deleteInvoicePayment.ts`:
```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

export interface DeleteInvoicePaymentInput {
  paymentId: string
}

/** Removes one payment row via delete_invoice_payment. Throws RpcError on failure. */
export async function deleteInvoicePayment(
  client: AppSupabaseClient,
  input: DeleteInvoicePaymentInput,
): Promise<void> {
  const { error } = await client.rpc('delete_invoice_payment', {
    p_payment_id: input.paymentId,
  })
  throwIfError(error)
}
```
   - `src/features/invoices/api/deleteInvoicePayment.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { deleteInvoicePayment } from '@/features/invoices/api/deleteInvoicePayment'
import { RpcError } from '@/features/invoices/utils/rpcError'

describe('deleteInvoicePayment', () => {
  it('calls delete_invoice_payment with the payment id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await deleteInvoicePayment(client as unknown as AppSupabaseClient, { paymentId: 'p1' })
    expect(client.rpc).toHaveBeenCalledWith('delete_invoice_payment', { p_payment_id: 'p1' })
  })

  it('throws RpcError on failure', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'stale', code: '40001' } }),
    }
    await expect(
      deleteInvoicePayment(client as unknown as AppSupabaseClient, { paymentId: 'p1' }),
    ).rejects.toEqual(new RpcError('stale', '40001'))
  })
})
```

6. **Create `src/features/invoices/hooks/useInvoicePayments.ts` and `.test.tsx`.**
   - `src/features/invoices/hooks/useInvoicePayments.ts`:
```ts
import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchInvoicePayments } from '@/features/invoices/api/fetchInvoicePayments'
import { INVOICE_LIST_STALE_TIME_MS, invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/** Recorded payments for one invoice, ordered chronologically. */
export function useInvoicePayments(invoiceId: string | undefined) {
  return useQuery({
    queryKey: invoiceKeys.payments(invoiceId ?? ''),
    queryFn: invoiceId ? () => fetchInvoicePayments(supabase, invoiceId) : skipToken,
    staleTime: INVOICE_LIST_STALE_TIME_MS,
  })
}
```
   - `src/features/invoices/hooks/useInvoicePayments.test.tsx`:
```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useInvoicePayments } from '@/features/invoices/hooks/useInvoicePayments'

const { fetchInvoicePayments } = vi.hoisted(() => ({
  fetchInvoicePayments: vi.fn(),
}))

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/invoices/api/fetchInvoicePayments', () => ({ fetchInvoicePayments }))

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {children}
    </QueryClientProvider>
  )
}

describe('useInvoicePayments', () => {
  it('fetches payments when an invoiceId is given', async () => {
    const rows = [{ id: 'p1', invoice_id: 'i1', amount: 100 }]
    fetchInvoicePayments.mockResolvedValue(rows)
    const { result } = renderHook(() => useInvoicePayments('i1'), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toEqual(rows)
    })
    expect(fetchInvoicePayments).toHaveBeenCalledWith({}, 'i1')
  })

  it('skips fetching when invoiceId is undefined', () => {
    fetchInvoicePayments.mockReset()
    const { result } = renderHook(() => useInvoicePayments(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchInvoicePayments).not.toHaveBeenCalled()
  })
})
```

7. **Expose `paid_amount` in `InvoiceRef`, `fetchInvoices`, and `fetchInvoicesForCleaningJobs`, and update their tests.**
   - In `src/shared/invoice-check/invoiceStatus.ts`, find (anchor line `export interface InvoiceRef {`):
```ts
export interface InvoiceRef {
  id: string
  invoice_number: string
  status_id: string
}
```
     Replace with:
```ts
export interface InvoiceRef {
  id: string
  invoice_number: string
  status_id: string
  total?: number
  paid_amount?: number
}
```
   - In `src/features/invoices/api/fetchInvoices.ts`:
     - Find (anchor line `export type InvoiceListRow = Omit<`):
```ts
export type InvoiceListRow = Omit<
  InvoicePageRow,
  'total_count' | 'due_date' | 'paid_on' | 'bill_to_color' | 'linked_jobs' | 'paid_amount'
> & {
```
       Replace with:
```ts
export type InvoiceListRow = Omit<
  InvoicePageRow,
  'total_count' | 'due_date' | 'paid_on' | 'bill_to_color' | 'linked_jobs'
> & {
```
     - Find (anchor line `    linked_jobs: row.linked_jobs as unknown as InvoiceListJob[],`):
```ts
    bill_to_color: row.bill_to_color,
    linked_jobs: row.linked_jobs as unknown as InvoiceListJob[],
  }))
```
       Replace with:
```ts
    bill_to_color: row.bill_to_color,
    linked_jobs: row.linked_jobs as unknown as InvoiceListJob[],
    paid_amount: row.paid_amount,
  }))
```
   - In `src/features/invoices/api/fetchInvoices.test.ts`:
     - Find (anchor line `  total_count: 42,`):
```ts
  linked_jobs: [{ id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Wren Whitcombe' }],
  total_count: 42,
```
       Replace with:
```ts
  linked_jobs: [{ id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Wren Whitcombe' }],
  paid_amount: 0,
  total_count: 42,
```
     - Find (anchor line `        linked_jobs: [`):
```ts
        linked_jobs: [
          { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Wren Whitcombe' },
        ],
      },
```
       Replace with:
```ts
        linked_jobs: [
          { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Wren Whitcombe' },
        ],
        paid_amount: 0,
      },
```
   - In `src/shared/invoice-check/fetchInvoicesForCleaningJobs.ts`:
     - Find (anchor line `  /** Total cleaning jobs linked to this invoice`):
```ts
  total_job_count: number
}
```
       Replace with:
```ts
  total_job_count: number
  /** Accumulated payments recorded against this invoice. */
  paid_amount?: number
}
```
     - Find (anchor line `    total_job_count: row.total_job_count,`):
```ts
    cleaning_job_ids: row.cleaning_job_ids,
    total_job_count: row.total_job_count,
  }))
```
       Replace with:
```ts
    cleaning_job_ids: row.cleaning_job_ids,
    total_job_count: row.total_job_count,
    paid_amount: row.paid_amount,
  }))
```
   - In `src/shared/invoice-check/fetchInvoicesForCleaningJobs.test.ts`:
     - Find (anchor line `      total_job_count: 2,`):
```ts
      cleaning_job_ids: ['j1', 'j2'],
      total_job_count: 2,
    }
```
       Replace with:
```ts
      cleaning_job_ids: ['j1', 'j2'],
      total_job_count: 2,
      paid_amount: 0,
    }
```

   - **Gate (Phase 1):** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/api/ src/features/invoices/hooks/ src/shared/invoice-check/`
   - **Expect:** Zero lint/type errors and all targeted Vitest tests pass without `.env.local` (note `InvoiceList.test.tsx` will be updated in Phase 2).

---

### Phase 2: Enhanced `MarkPaidModal` (full vs partial payment), `InvoiceActions`, and `InvoiceList`

8. **Replace `src/features/invoices/components/MarkPaidModal.tsx` with full & partial payment support.**

```tsx
import {
  Alert,
  App,
  Button,
  DatePicker,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Segmented,
  Select,
  Space,
  Typography,
  theme,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useState } from 'react'
import { markInvoicePaid } from '@/features/invoices/api/markInvoicePaid'
import { recordInvoicePayment } from '@/features/invoices/api/recordInvoicePayment'
import { useInvoice } from '@/features/invoices/hooks/useInvoice'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import { useInvoicePayments } from '@/features/invoices/hooks/useInvoicePayments'
import { formatCad, isAfterToday, toIsoDate } from '@/features/invoices/utils/invoiceFormat'
import { SENT_STATUS_ID, type InvoiceRef } from '@/features/invoices/utils/invoiceStatus'
import { errorMessage, isConflict } from '@/features/invoices/utils/rpcError'

const PAYMENT_METHODS = ['Bank transfer', 'Cheque', 'Cash', 'Card', 'Other'].map((method) => ({
  value: method,
  label: method,
}))

const QUICK_PERCENTS = [25, 50, 75] as const

type PaymentMode = 'full' | 'partial'

interface Values {
  amount?: number | null
  paid_on: Dayjs
  method?: string
  reference?: string
  note?: string
}

interface Props {
  invoice: InvoiceRef
  onClose: () => void
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Records either full settlement or a partial payment against a Sent invoice. Shows the invoice
 * total, paid so far, and remaining balance so the user sees exact impact before submitting.
 * Mounted only while open.
 */
export function MarkPaidModal({ invoice, onClose }: Props) {
  const { message } = App.useApp()
  const { token } = theme.useToken()
  const [form] = Form.useForm<Values>()
  const [mode, setMode] = useState<PaymentMode>('full')
  const needsPaymentsFallback = invoice.paid_amount === undefined
  const { data: payments } = useInvoicePayments(needsPaymentsFallback ? invoice.id : undefined)
  const { data: detail } = useInvoice(invoice.total === undefined ? invoice.id : undefined)

  const markPaid = useInvoiceMutation(markInvoicePaid)
  const recordPartial = useInvoiceMutation(recordInvoicePayment)
  const isPending = markPaid.isPending || recordPartial.isPending

  const invoiceTotal = invoice.total ?? detail?.total ?? 0
  const paidSoFar =
    invoice.paid_amount !== undefined
      ? roundCents(invoice.paid_amount)
      : payments
        ? roundCents(payments.reduce((sum, item) => sum + Number(item.amount), 0))
        : roundCents(detail?.paid_amount ?? 0)
  const remainingBalance = Math.max(0, roundCents(invoiceTotal - paidSoFar))
  const paidPercent =
    invoiceTotal > 0 ? Math.min(100, Math.round((paidSoFar / invoiceTotal) * 100)) : 0
  const isAlreadySettled =
    invoice.status_id !== SENT_STATUS_ID || (invoiceTotal > 0 && remainingBalance <= 0)
  const canPartial = !isAlreadySettled && remainingBalance > 0

  const enteredAmount = Form.useWatch('amount', form)
  const parsedAmount =
    typeof enteredAmount === 'number' && Number.isFinite(enteredAmount)
      ? roundCents(enteredAmount)
      : null

  const onModeChange = (next: PaymentMode) => {
    setMode(next)
    if (next === 'full') form.setFieldValue('amount', undefined)
  }

  const onFinish = async (values: Values) => {
    if (isAlreadySettled) return
    const paidOn = toIsoDate(values.paid_on)
    const method = values.method ?? null
    const reference = values.reference?.trim() ? values.reference.trim() : null
    const note = values.note?.trim() ? values.note.trim() : null

    try {
      if (mode === 'full') {
        await markPaid.mutateAsync({
          invoiceId: invoice.id,
          expectedStatusId: invoice.status_id,
          paidOn,
          method,
          reference,
          note,
        })
        void message.success(`Invoice ${invoice.invoice_number} marked paid`)
      } else {
        const amount = roundCents(Number(values.amount ?? 0))
        await recordPartial.mutateAsync({
          invoiceId: invoice.id,
          expectedStatusId: invoice.status_id,
          amount,
          paidOn,
          method,
          reference,
          note,
        })
        if (invoiceTotal > 0 && paidSoFar + amount >= invoiceTotal) {
          void message.success(`Invoice ${invoice.invoice_number} marked paid`)
        } else {
          void message.success(
            `Recorded ${formatCad(amount)} payment for ${invoice.invoice_number}`,
          )
        }
      }
      onClose()
    } catch (error) {
      void message.error(errorMessage(error, 'Could not record payment'))
      if (isConflict(error)) onClose()
    }
  }

  const partialImpactMessage = () => {
    if (parsedAmount === null || parsedAmount <= 0 || parsedAmount > remainingBalance) return null
    const nextPaid = roundCents(paidSoFar + parsedAmount)
    const nextRemaining = Math.max(0, roundCents(invoiceTotal - nextPaid))
    if (nextRemaining === 0) {
      return 'Covers the remaining balance — this invoice will be marked Paid.'
    }
    const nextPercent =
      invoiceTotal > 0
        ? Math.max(1, Math.min(99, Math.round((nextPaid / invoiceTotal) * 100)))
        : 0
    return `${String(nextPercent)}% paid of total · ${formatCad(nextRemaining)} remaining (invoice stays Sent)`
  }

  const impact = partialImpactMessage()

  return (
    <Modal
      open
      title={`Record payment — ${invoice.invoice_number}`}
      okText={mode === 'full' ? 'Mark as fully paid' : 'Record partial payment'}
      okButtonProps={{ disabled: isAlreadySettled }}
      confirmLoading={isPending}
      onOk={() => {
        form.submit()
      }}
      onCancel={onClose}
    >
      <div
        style={{
          padding: '12px 14px',
          marginBottom: 16,
          borderRadius: token.borderRadiusLG,
          backgroundColor: token.colorFillAlter,
          border: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <Flex justify="space-between" align="center" wrap gap={12}>
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
              Invoice total
            </Typography.Text>
            <Typography.Text strong>{formatCad(invoiceTotal)}</Typography.Text>
          </div>
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
              Paid so far
            </Typography.Text>
            <Typography.Text>{formatCad(paidSoFar)}</Typography.Text>
          </div>
          <div style={{ textAlign: 'right' }}>
            <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
              Remaining balance
            </Typography.Text>
            <Typography.Text strong style={{ fontSize: 15 }}>
              {formatCad(remainingBalance)}
            </Typography.Text>
          </div>
        </Flex>
        {paidSoFar > 0 ? (
          <Progress
            percent={paidPercent}
            size="small"
            showInfo={false}
            style={{ marginTop: 8, marginBottom: 0 }}
          />
        ) : null}
      </div>

      <Segmented<PaymentMode>
        block
        aria-label="Payment type"
        value={mode}
        onChange={onModeChange}
        style={{ marginBottom: 16 }}
        options={[
          { label: 'Mark as fully paid', value: 'full', disabled: isAlreadySettled },
          { label: 'Partial payment', value: 'partial', disabled: !canPartial },
        ]}
      />

      {isAlreadySettled ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="This invoice is already fully paid and cannot receive additional payments."
        />
      ) : mode === 'full' ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            remainingBalance > 0
              ? `Records the full remaining balance of ${formatCad(remainingBalance)} and marks this invoice Paid.`
              : 'Marks this $0.00 invoice Paid.'
          }
        />
      ) : null}

      <Form<Values>
        form={form}
        layout="vertical"
        initialValues={{ paid_on: dayjs() }}
        onFinish={(values) => void onFinish(values)}
      >
        {mode === 'partial' ? (
          <Form.Item
            name="amount"
            label="Payment amount (CAD)"
            extra={
              <Flex vertical gap={6} style={{ marginTop: 6 }}>
                <Space size={6} wrap>
                  {QUICK_PERCENTS.map((pct) => {
                    const quickAmount = roundCents((invoiceTotal * pct) / 100)
                    if (quickAmount <= 0 || quickAmount > remainingBalance) return null
                    return (
                      <Button
                        key={pct}
                        size="small"
                        onClick={() => {
                          form.setFieldValue('amount', quickAmount)
                        }}
                      >
                        {`${String(pct)}% (${formatCad(quickAmount)})`}
                      </Button>
                    )
                  })}
                </Space>
                {impact ? <Typography.Text type="secondary">{impact}</Typography.Text> : null}
              </Flex>
            }
            rules={[
              { required: true, message: 'Enter the payment amount' },
              {
                validator: (_, value: number | null | undefined) => {
                  if (value === null || value === undefined) return Promise.resolve()
                  if (value <= 0) return Promise.reject(new Error('Amount must be greater than $0.00'))
                  if (roundCents(value) > remainingBalance) {
                    return Promise.reject(
                      new Error(`Amount cannot exceed remaining balance (${formatCad(remainingBalance)})`),
                    )
                  }
                  return Promise.resolve()
                },
              },
            ]}
          >
            <InputNumber
              min={0.01}
              max={remainingBalance}
              precision={2}
              step={10}
              prefix="$"
              placeholder={`Up to ${formatCad(remainingBalance)}`}
              style={{ width: '100%' }}
            />
          </Form.Item>
        ) : null}

        <Form.Item
          name="paid_on"
          label="Paid on"
          rules={[{ required: true, message: 'Pick the day it was paid' }]}
        >
          <DatePicker allowClear={false} disabledDate={isAfterToday} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="method" label="Method">
          <Select allowClear placeholder="How it was paid" options={PAYMENT_METHODS} />
        </Form.Item>
        <Form.Item name="reference" label="Reference">
          <Input placeholder="Cheque number, transfer reference (optional)" maxLength={200} />
        </Form.Item>
        <Form.Item name="note" label="Note">
          <Input.TextArea
            rows={2}
            placeholder="Optional payment note (e.g. deposit, e-transfer sender)"
            maxLength={500}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}
```

9. **Replace `src/features/invoices/components/MarkPaidModal.test.tsx`.**

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { markInvoicePaid } from '@/features/invoices/api/markInvoicePaid'
import { recordInvoicePayment } from '@/features/invoices/api/recordInvoicePayment'
import { MarkPaidModal } from '@/features/invoices/components/MarkPaidModal'
import { SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { RpcError } from '@/features/invoices/utils/rpcError'

const {
  markMutateAsync,
  partialMutateAsync,
  useInvoicePayments,
  useInvoice,
  messageSuccess,
  messageError,
} = vi.hoisted(() => ({
  markMutateAsync: vi.fn(),
  partialMutateAsync: vi.fn(),
  useInvoicePayments: vi.fn(),
  useInvoice: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@/features/invoices/hooks/useInvoiceMutation', () => ({
  useInvoiceMutation: (fn: unknown) =>
    fn === recordInvoicePayment
      ? { mutateAsync: partialMutateAsync, isPending: false }
      : { mutateAsync: markMutateAsync, isPending: false },
}))
vi.mock('@/features/invoices/hooks/useInvoicePayments', () => ({
  useInvoicePayments: (id: unknown) => useInvoicePayments(id) as unknown,
}))
vi.mock('@/features/invoices/hooks/useInvoice', () => ({
  useInvoice: (id: unknown) => useInvoice(id) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    App: {
      ...antd.App,
      useApp: () => ({ message: { success: messageSuccess, error: messageError } }),
    },
  }
})

const invoice = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  status_id: SENT_STATUS_ID,
  total: 200,
  paid_amount: 0,
}

beforeEach(() => {
  markMutateAsync.mockReset().mockResolvedValue(undefined)
  partialMutateAsync.mockReset().mockResolvedValue(undefined)
  useInvoicePayments.mockReturnValue({ data: [] })
  useInvoice.mockReturnValue({ data: null })
  messageSuccess.mockReset()
  messageError.mockReset()
  expect(markInvoicePaid).toBeDefined()
})

describe('MarkPaidModal', () => {
  it('marks the invoice fully paid by default with method and reference, then closes', async () => {
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    expect(useInvoicePayments).toHaveBeenCalledWith(undefined)
    expect(useInvoice).toHaveBeenCalledWith(undefined)
    expect(screen.getByText('Record payment — TT-20261201-01')).toBeInTheDocument()
    expect(screen.getByText(/full remaining balance of \$200\.00/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByTitle('Cheque'))
    await userEvent.type(screen.getByLabelText('Reference'), ' 1042 ')
    await userEvent.type(screen.getByLabelText('Note'), ' Paid in full ')
    await userEvent.click(screen.getByRole('button', { name: 'Mark as fully paid' }))

    await waitFor(() => {
      expect(markMutateAsync).toHaveBeenCalledWith({
        invoiceId: 'i1',
        expectedStatusId: SENT_STATUS_ID,
        paidOn: dayjs().format('YYYY-MM-DD'),
        method: 'Cheque',
        reference: '1042',
        note: 'Paid in full',
      })
    })
    expect(partialMutateAsync).not.toHaveBeenCalled()
    expect(messageSuccess).toHaveBeenCalledWith('Invoice TT-20261201-01 marked paid')
    expect(onClose).toHaveBeenCalled()
  })

  it('switches to Partial payment, supports quick percentage fill, and records partial payment', async () => {
    useInvoicePayments.mockReturnValue({ data: [{ id: 'p1', amount: 50 }] })
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={{ ...invoice, paid_amount: 50 }} onClose={onClose} />)

    expect(screen.getByText('$50.00')).toBeInTheDocument()
    expect(screen.getByText('$150.00')).toBeInTheDocument()

    await userEvent.click(screen.getByText('Partial payment'))
    await userEvent.click(screen.getByRole('button', { name: '50% ($100.00)' }))

    expect(screen.getByText(/75% paid of total · \$50\.00 remaining/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Record partial payment' }))

    await waitFor(() => {
      expect(partialMutateAsync).toHaveBeenCalledWith({
        invoiceId: 'i1',
        expectedStatusId: SENT_STATUS_ID,
        amount: 100,
        paidOn: dayjs().format('YYYY-MM-DD'),
        method: null,
        reference: null,
        note: null,
      })
    })
    expect(markMutateAsync).not.toHaveBeenCalled()
    expect(messageSuccess).toHaveBeenCalledWith('Recorded $100.00 payment for TT-20261201-01')
    expect(onClose).toHaveBeenCalled()
  })

  it('rejects partial amount exceeding remaining balance', async () => {
    useInvoicePayments.mockReturnValue({ data: [{ id: 'p1', amount: 120 }] })
    render(<MarkPaidModal invoice={{ ...invoice, paid_amount: 120 }} onClose={vi.fn()} />)

    await userEvent.click(screen.getByText('Partial payment'))
    await userEvent.type(screen.getByLabelText('Payment amount (CAD)'), '90')
    await userEvent.click(screen.getByRole('button', { name: 'Record partial payment' }))

    expect(await screen.findByText(/cannot exceed remaining balance \(\$80\.00\)/)).toBeInTheDocument()
    expect(partialMutateAsync).not.toHaveBeenCalled()
  })

  it('blocks payment submission when the invoice is already settled', () => {
    render(<MarkPaidModal invoice={{ ...invoice, paid_amount: 200 }} onClose={vi.fn()} />)
    expect(
      screen.getByText('This invoice is already fully paid and cannot receive additional payments.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark as fully paid' })).toBeDisabled()
  })

  it('shows the database message and closes on a conflict', async () => {
    markMutateAsync.mockRejectedValue(
      new RpcError('That invoice was changed by someone else', '40001'),
    )
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark as fully paid' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('That invoice was changed by someone else')
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('shows the database message and stays open on another refusal', async () => {
    markMutateAsync.mockRejectedValue(new RpcError('The paid date cannot be in the future', '22023'))
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark as fully paid' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('The paid date cannot be in the future')
    })
    expect(onClose).not.toHaveBeenCalled()
  })
})
```

10. **Update `src/features/invoices/components/InvoiceActions.tsx`.**
    - Find (anchor line `      content: 'It goes back to Sent and its payment details are cleared.',`):
```ts
      title: `Unmark ${invoice.invoice_number} as paid?`,
      content: 'It goes back to Sent and its payment details are cleared.',
      okText: 'Unmark paid',
```
    - Replace with:
```ts
      title: `Unmark ${invoice.invoice_number} as paid?`,
      content: 'It goes back to Sent and all recorded payments for this invoice will be cleared.',
      okText: 'Unmark paid',
```

11. **Update `src/features/invoices/pages/InvoiceList.tsx` and `.test.tsx`.**
    - In `src/features/invoices/pages/InvoiceList.tsx`:
      - Find (anchor line `import { Alert, Button, Empty, Flex, Input, Select, Switch, Table, type TableProps } from 'antd'`):
```tsx
import { Alert, Button, Empty, Flex, Input, Select, Switch, Table, type TableProps } from 'antd'
```
        Replace with:
```tsx
import {
  Alert,
  Button,
  Empty,
  Flex,
  Input,
  Select,
  Switch,
  Table,
  Typography,
  type TableProps,
} from 'antd'
```
      - Find (anchor line `import { INVOICE_STATUSES, VOID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'`):
```tsx
import { INVOICE_STATUSES, VOID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
```
        Replace with:
```tsx
import {
  INVOICE_STATUSES,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'
```
      - Find (anchor line `          render={(_, record) => <InvoiceStatusTag statusId={record.status_id} />}`):
```tsx
        <Table.Column<InvoiceListRow>
          key="status"
          title="Status"
          sorter
          sortOrder={sortOrderFor('status')}
          render={(_, record) => <InvoiceStatusTag statusId={record.status_id} />}
        />
        <Table.Column<InvoiceListRow>
          key="actions"
          title="Actions"
          render={(_, record) => (
            <InvoiceActions
              invoice={{
                id: record.id,
                invoice_number: record.invoice_number,
                status_id: record.status_id,
              }}
            />
          )}
        />
```
        Replace with:
```tsx
        <Table.Column<InvoiceListRow>
          key="status"
          title="Status"
          sorter
          sortOrder={sortOrderFor('status')}
          render={(_, record) => {
            const hasPartial =
              record.status_id === SENT_STATUS_ID &&
              record.paid_amount > 0 &&
              record.paid_amount < record.total &&
              record.total > 0
            const percent = hasPartial
              ? Math.max(1, Math.min(99, Math.round((record.paid_amount / record.total) * 100)))
              : 0
            return (
              <Flex vertical gap={2} align="start">
                <InvoiceStatusTag statusId={record.status_id} />
                {hasPartial ? (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {`${String(percent)}% paid (${formatCad(record.paid_amount)})`}
                  </Typography.Text>
                ) : null}
              </Flex>
            )
          }}
        />
        <Table.Column<InvoiceListRow>
          key="actions"
          title="Actions"
          render={(_, record) => (
            <InvoiceActions
              invoice={{
                id: record.id,
                invoice_number: record.invoice_number,
                status_id: record.status_id,
                total: record.total,
                paid_amount: record.paid_amount,
              }}
            />
          )}
        />
```
    - In `src/features/invoices/pages/InvoiceList.test.tsx`:
      - Find (anchor line `    linked_jobs: [],`):
```ts
    bill_to_color: 'magenta',
    linked_jobs: [],
    ...overrides,
```
        Replace with:
```ts
    bill_to_color: 'magenta',
    linked_jobs: [],
    paid_amount: 0,
    ...overrides,
```
      - Find (anchor line `  it('shows a load error', () => {`):
```ts
  it('shows a load error', () => {
```
        Replace with:
```ts
  it('shows partial payment progress on a Sent invoice when paid_amount > 0', () => {
    useInvoices.mockReturnValue({
      data: {
        rows: [row({ id: 'i2', status_id: SENT_STATUS_ID, total: 200, paid_amount: 80 })],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderAt('/invoices')
    expect(screen.getByText('40% paid ($80.00)')).toBeInTheDocument()
  })

  it('shows a load error', () => {
```

   - **Gate (Phase 2):** `pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/`
   - **Expect:** Zero lint/type errors and all tests in `src/features/invoices/` pass without `.env.local`.

---

### Phase 3: View Invoice (`InvoiceShow`) payments list & management UX

12. **Create `src/features/invoices/components/InvoicePaymentsSection.tsx` and `.test.tsx`.**
    - `src/features/invoices/components/InvoicePaymentsSection.tsx`:
```tsx
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import { useCan } from '@refinedev/core'
import {
  App,
  Button,
  Card,
  Empty,
  Flex,
  Progress,
  Table,
  Typography,
  theme,
} from 'antd'
import { useState } from 'react'
import { deleteInvoicePayment } from '@/features/invoices/api/deleteInvoicePayment'
import type { InvoicePayment } from '@/features/invoices/api/fetchInvoicePayments'
import { MarkPaidModal } from '@/features/invoices/components/MarkPaidModal'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import { formatCad, formatInvoiceDate } from '@/features/invoices/utils/invoiceFormat'
import {
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'
import { errorMessage } from '@/features/invoices/utils/rpcError'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'

interface Props {
  invoice: {
    id: string
    invoice_number: string
    invoice_status_id: string
    total: number
  }
  payments: InvoicePayment[]
  isLoading: boolean
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Payment history and balance summary for a non-Draft invoice on View Invoice. Lists every
 * recorded payment chronologically, shows progress toward the invoice total, and lets an Admin
 * record another payment (while Sent) or remove an individual payment (while Sent or Paid).
 */
export function InvoicePaymentsSection({ invoice, payments, isLoading }: Props) {
  const { message, modal } = App.useApp()
  const { token } = theme.useToken()
  const { data: access } = useCan({ resource: 'invoices', action: 'edit' })
  const canChange = access?.can === true
  const [recording, setRecording] = useState(false)
  const removePayment = useInvoiceMutation(deleteInvoicePayment)

  const paidTotal = roundCents(payments.reduce((sum, item) => sum + Number(item.amount), 0))
  const remaining = Math.max(0, roundCents(invoice.total - paidTotal))
  const isPaid =
    invoice.invoice_status_id === PAID_STATUS_ID ||
    (invoice.total > 0 && paidTotal >= invoice.total)
  const isPartial = !isPaid && paidTotal > 0 && invoice.total > 0
  const percent = isPaid
    ? 100
    : isPartial
      ? Math.max(1, Math.min(99, Math.round((paidTotal / invoice.total) * 100)))
      : 0

  const statusPill = isPaid ? (
    <ColorMotifTag motif="green">Fully Paid</ColorMotifTag>
  ) : isPartial ? (
    <ColorMotifTag motif="orange">{`${String(percent)}% Downpayment`}</ColorMotifTag>
  ) : (
    <ColorMotifTag motif="blue">Awaiting Payment</ColorMotifTag>
  )

  const confirmRemove = (payment: InvoicePayment) => {
    const returningToSent = invoice.invoice_status_id === PAID_STATUS_ID
    modal.confirm({
      title: `Remove ${formatCad(payment.amount)} payment?`,
      content: returningToSent
        ? `Removing this payment from ${formatInvoiceDate(payment.paid_on)} will return invoice ${invoice.invoice_number} to Sent.`
        : `This removes the payment recorded on ${formatInvoiceDate(payment.paid_on)}.`,
      okText: 'Remove payment',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await removePayment.mutateAsync({ paymentId: payment.id })
          void message.success('Payment removed')
        } catch (error) {
          void message.error(errorMessage(error, 'Could not remove payment'))
        }
      },
    })
  }

  return (
    <>
      <Card
        size="small"
        style={{ marginTop: 24 }}
        title={
          <Flex align="center" gap={8} wrap>
            <span>Payments</span>
            {statusPill}
          </Flex>
        }
        extra={
          canChange && invoice.invoice_status_id === SENT_STATUS_ID && remaining > 0 ? (
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={() => {
                setRecording(true)
              }}
            >
              Record payment
            </Button>
          ) : null
        }
      >
        <div
          style={{
            padding: '10px 12px',
            marginBottom: 12,
            borderRadius: token.borderRadius,
            backgroundColor: token.colorFillAlter,
            border: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <Flex justify="space-between" wrap gap={12}>
            <div>
              <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Paid
              </Typography.Text>
              <Typography.Text strong>{formatCad(paidTotal)}</Typography.Text>
            </div>
            <div>
              <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Invoice total
              </Typography.Text>
              <Typography.Text>{formatCad(invoice.total)}</Typography.Text>
            </div>
            <div style={{ textAlign: 'right' }}>
              <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Remaining
              </Typography.Text>
              <Typography.Text strong>{formatCad(remaining)}</Typography.Text>
            </div>
          </Flex>
          <Progress
            percent={percent}
            size="small"
            showInfo={false}
            status={isPaid ? 'success' : 'active'}
            style={{ marginTop: 8, marginBottom: 0 }}
          />
        </div>

        <Table<InvoicePayment>
          size="small"
          rowKey="id"
          loading={isLoading}
          pagination={false}
          dataSource={payments}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="No payments recorded yet"
              />
            ),
          }}
        >
          <Table.Column<InvoicePayment>
            key="paid_on"
            title="Paid on"
            render={(_, record) => formatInvoiceDate(record.paid_on)}
          />
          <Table.Column<InvoicePayment>
            key="payment_method"
            title="Method"
            render={(_, record) => record.payment_method ?? '-'}
          />
          <Table.Column<InvoicePayment>
            key="payment_reference"
            title="Reference"
            render={(_, record) => record.payment_reference ?? '-'}
          />
          <Table.Column<InvoicePayment>
            key="note"
            title="Note"
            render={(_, record) =>
              record.note ? (
                <span style={{ whiteSpace: 'pre-wrap' }}>{record.note}</span>
              ) : (
                '-'
              )
            }
          />
          <Table.Column<InvoicePayment>
            key="amount"
            title="Amount"
            align="right"
            render={(_, record) => (
              <Typography.Text strong>{formatCad(record.amount)}</Typography.Text>
            )}
          />
          {canChange && invoice.invoice_status_id !== VOID_STATUS_ID ? (
            <Table.Column<InvoicePayment>
              key="actions"
              title=""
              width={44}
              render={(_, record) => (
                <Button
                  size="small"
                  type="text"
                  danger
                  aria-label={`Remove ${formatCad(record.amount)} payment`}
                  icon={<DeleteOutlined />}
                  onClick={() => {
                    confirmRemove(record)
                  }}
                />
              )}
            />
          ) : null}
        </Table>
      </Card>

      {recording ? (
        <MarkPaidModal
          invoice={{
            id: invoice.id,
            invoice_number: invoice.invoice_number,
            status_id: invoice.invoice_status_id,
            total: invoice.total,
            paid_amount: paidTotal,
          }}
          onClose={() => {
            setRecording(false)
          }}
        />
      ) : null}
    </>
  )
}
```
    - `src/features/invoices/components/InvoicePaymentsSection.test.tsx`:
```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvoicePayment } from '@/features/invoices/api/fetchInvoicePayments'
import { InvoicePaymentsSection } from '@/features/invoices/components/InvoicePaymentsSection'
import { PAID_STATUS_ID, SENT_STATUS_ID, VOID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'

const { access, mutateAsync, confirm, messageSuccess, messageError } = vi.hoisted(() => ({
  access: { can: true },
  mutateAsync: vi.fn(),
  confirm: vi.fn<(opts: { title: string; content?: string; onOk?: () => Promise<void> }) => void>(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@refinedev/core', () => ({
  useCan: () => ({ data: { can: access.can } }),
}))
vi.mock('@/features/invoices/hooks/useInvoiceMutation', () => ({
  useInvoiceMutation: () => ({ mutateAsync, isPending: false }),
}))
vi.mock('@/features/invoices/components/MarkPaidModal', () => ({
  MarkPaidModal: ({ invoice }: { invoice: { invoice_number: string; paid_amount?: number } }) => (
    <div>
      Modal for {invoice.invoice_number} (paid {String(invoice.paid_amount ?? 0)})
    </div>
  ),
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    App: {
      ...antd.App,
      useApp: () => ({
        modal: { confirm },
        message: { success: messageSuccess, error: messageError },
      }),
    },
  }
})

const SENT_INVOICE = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  invoice_status_id: SENT_STATUS_ID,
  total: 200,
}

const PAYMENTS: InvoicePayment[] = [
  {
    id: 'p1',
    invoice_id: 'i1',
    amount: 80,
    paid_on: '2026-12-03',
    payment_method: 'Cash',
    payment_reference: 'DEP-1',
    note: 'First deposit',
    created_at: '2026-12-03T10:00:00+00:00',
  },
]

beforeEach(() => {
  access.can = true
  mutateAsync.mockReset().mockResolvedValue(undefined)
  confirm.mockReset()
  messageSuccess.mockReset()
  messageError.mockReset()
})

describe('InvoicePaymentsSection', () => {
  it('shows Awaiting Payment and empty state when a Sent invoice has no payments', () => {
    render(<InvoicePaymentsSection invoice={SENT_INVOICE} payments={[]} isLoading={false} />)
    expect(screen.getByText('Awaiting Payment')).toBeInTheDocument()
    expect(screen.getByText('No payments recorded yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Record payment' })).toBeInTheDocument()
  })

  it('shows partial payment progress, table rows, and opens MarkPaidModal from Record payment', async () => {
    render(
      <InvoicePaymentsSection invoice={SENT_INVOICE} payments={PAYMENTS} isLoading={false} />,
    )
    expect(screen.getByText('40% Downpayment')).toBeInTheDocument()
    expect(screen.getByText('$80.00')).toBeInTheDocument()
    expect(screen.getByText('$120.00')).toBeInTheDocument()
    expect(screen.getByText('Dec 3, 2026')).toBeInTheDocument()
    expect(screen.getByText('Cash')).toBeInTheDocument()
    expect(screen.getByText('DEP-1')).toBeInTheDocument()
    expect(screen.getByText('First deposit')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Record payment' }))
    expect(screen.getByText('Modal for TT-20261201-01 (paid 80)')).toBeInTheDocument()
  })

  it('hides Record payment and Remove buttons for read-only users', () => {
    access.can = false
    render(
      <InvoicePaymentsSection invoice={SENT_INVOICE} payments={PAYMENTS} isLoading={false} />,
    )
    expect(screen.queryByRole('button', { name: 'Record payment' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull()
  })

  it('confirms and deletes a payment on a Paid invoice, warning it returns to Sent', async () => {
    render(
      <InvoicePaymentsSection
        invoice={{ ...SENT_INVOICE, invoice_status_id: PAID_STATUS_ID }}
        payments={[{ ...PAYMENTS[0], amount: 200 }]}
        isLoading={false}
      />,
    )
    expect(screen.getByText('Fully Paid')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record payment' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Remove $200.00 payment' }))
    const opts = confirm.mock.calls[0]?.[0]
    expect(opts?.title).toBe('Remove $200.00 payment?')
    expect(opts?.content).toContain('return invoice TT-20261201-01 to Sent')
    await opts?.onOk?.()

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({ paymentId: 'p1' })
    })
    expect(messageSuccess).toHaveBeenCalledWith('Payment removed')
  })

  it('hides edit controls on a Void invoice', () => {
    render(
      <InvoicePaymentsSection
        invoice={{ ...SENT_INVOICE, invoice_status_id: VOID_STATUS_ID }}
        payments={[]}
        isLoading={false}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Record payment' })).toBeNull()
  })
})
```

13. **Update `src/features/invoices/pages/InvoiceShow.tsx` and `.test.tsx`.**
    - In `src/features/invoices/pages/InvoiceShow.tsx`:
      - Find (anchor line `import { InvoiceNotFound } from '@/features/invoices/components/InvoiceNotFound'`):
```tsx
import { InvoiceNotFound } from '@/features/invoices/components/InvoiceNotFound'
import { InvoiceStatusTag } from '@/features/invoices/components/InvoiceStatusTag'
import { useInvoice } from '@/features/invoices/hooks/useInvoice'
import { useRenderedInvoice } from '@/features/invoices/hooks/useRenderedInvoice'
import { formatCad, formatInvoiceDate } from '@/features/invoices/utils/invoiceFormat'
import { DEFAULT_INVOICE_NOTES, DEFAULT_INVOICE_TERMS } from '@/features/invoices/utils/invoiceForm'
import {
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'
```
        Replace with:
```tsx
import { InvoiceNotFound } from '@/features/invoices/components/InvoiceNotFound'
import { InvoicePaymentsSection } from '@/features/invoices/components/InvoicePaymentsSection'
import { InvoiceStatusTag } from '@/features/invoices/components/InvoiceStatusTag'
import { useInvoice } from '@/features/invoices/hooks/useInvoice'
import { useInvoicePayments } from '@/features/invoices/hooks/useInvoicePayments'
import { useRenderedInvoice } from '@/features/invoices/hooks/useRenderedInvoice'
import { formatCad, formatInvoiceDate } from '@/features/invoices/utils/invoiceFormat'
import { DEFAULT_INVOICE_NOTES, DEFAULT_INVOICE_TERMS } from '@/features/invoices/utils/invoiceForm'
import { DRAFT_STATUS_ID, VOID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
```
      - Find (anchor line `  const { data: invoice, isLoading, error } = useInvoice(id)`):
```tsx
  const { data: invoice, isLoading, error } = useInvoice(id)
  const rendered = useRenderedInvoice(id ? { invoice_id: id } : null)
```
        Replace with:
```tsx
  const { data: invoice, isLoading, error } = useInvoice(id)
  const paymentsQuery = useInvoicePayments(
    invoice && invoice.invoice_status_id !== DRAFT_STATUS_ID ? id : undefined,
  )
  const payments = paymentsQuery.data ?? []
  const paidAmount = invoice?.paid_amount ?? 0
  const rendered = useRenderedInvoice(id ? { invoice_id: id } : null)
```
      - Find (anchor line `              invoice={{`):
```tsx
            <InvoiceActions
              invoice={{
                id: invoice.id,
                invoice_number: invoice.invoice_number,
                status_id: invoice.invoice_status_id,
              }}
              withLabels
              hideView
            />
```
        Replace with:
```tsx
            <InvoiceActions
              invoice={{
                id: invoice.id,
                invoice_number: invoice.invoice_number,
                status_id: invoice.invoice_status_id,
                total: invoice.total,
                paid_amount: paidAmount,
              }}
              withLabels
              hideView
            />
```
      - Find (anchor line `              {invoice.invoice_status_id === PAID_STATUS_ID ? (`):
```tsx
              {invoice.invoice_status_id === PAID_STATUS_ID ? (
                <>
                  <Typography.Title level={5} style={{ marginTop: 24 }}>
                    Payment
                  </Typography.Title>
                  <Descriptions bordered size="small" column={1}>
                    <Descriptions.Item label="Paid on">
                      {formatInvoiceDate(invoice.paid_on)}
                    </Descriptions.Item>
                    <Descriptions.Item label="Paid amount">
                      {formatCad(invoice.paid_amount)}
                    </Descriptions.Item>
                  </Descriptions>
                </>
              ) : null}
```
        Replace with:
```tsx
              {invoice.invoice_status_id !== DRAFT_STATUS_ID ? (
                <InvoicePaymentsSection
                  invoice={{
                    id: invoice.id,
                    invoice_number: invoice.invoice_number,
                    invoice_status_id: invoice.invoice_status_id,
                    total: invoice.total,
                  }}
                  payments={payments}
                  isLoading={paymentsQuery.isLoading}
                />
              ) : null}
```
    - In `src/features/invoices/pages/InvoiceShow.test.tsx`:
      - Find (anchor line `const { useInvoice, useRenderedInvoice, printInvoiceHtml, actionsProps, messageError } = vi.hoisted(`):
```ts
const { useInvoice, useRenderedInvoice, printInvoiceHtml, actionsProps, messageError } = vi.hoisted(
  () => ({
    useInvoice: vi.fn(),
    useRenderedInvoice: vi.fn(),
    printInvoiceHtml: vi.fn(),
    actionsProps: vi.fn(),
    messageError: vi.fn(),
  }),
)

vi.mock('@/features/invoices/hooks/useInvoice', () => ({
  useInvoice: (id: unknown) => useInvoice(id) as unknown,
}))
vi.mock('@/features/invoices/hooks/useRenderedInvoice', () => ({
  useRenderedInvoice: (body: unknown) => useRenderedInvoice(body) as unknown,
}))
```
        Replace with:
```ts
const {
  useInvoice,
  useInvoicePayments,
  useRenderedInvoice,
  printInvoiceHtml,
  actionsProps,
  messageError,
} = vi.hoisted(() => ({
  useInvoice: vi.fn(),
  useInvoicePayments: vi.fn(),
  useRenderedInvoice: vi.fn(),
  printInvoiceHtml: vi.fn(),
  actionsProps: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@/features/invoices/hooks/useInvoice', () => ({
  useInvoice: (id: unknown) => useInvoice(id) as unknown,
}))
vi.mock('@/features/invoices/hooks/useInvoicePayments', () => ({
  useInvoicePayments: (id: unknown) => useInvoicePayments(id) as unknown,
}))
vi.mock('@/features/invoices/hooks/useRenderedInvoice', () => ({
  useRenderedInvoice: (body: unknown) => useRenderedInvoice(body) as unknown,
}))
vi.mock('@/features/invoices/components/InvoicePaymentsSection', () => ({
  InvoicePaymentsSection: ({
    invoice,
    payments,
  }: {
    invoice: { invoice_number: string }
    payments: { amount: number }[]
  }) => (
    <div>
      Payments section for {invoice.invoice_number} ({String(payments.length)} payments)
    </div>
  ),
}))
```
      - Find (anchor line `beforeEach(() => {`):
```ts
beforeEach(() => {
  useInvoice.mockReturnValue({ data: SENT, isLoading: false, error: null })
  useRenderedInvoice.mockReturnValue({
```
        Replace with:
```ts
beforeEach(() => {
  useInvoice.mockReturnValue({ data: SENT, isLoading: false, error: null })
  useInvoicePayments.mockReturnValue({ data: [], isLoading: false })
  useRenderedInvoice.mockReturnValue({
```
      - Find (anchor line `    expect(screen.queryByText('Payment')).toBeNull()`):
```ts
    expect(screen.queryByText('Payment')).toBeNull()
```
        Replace with:
```ts
    expect(screen.getByText('Payments section for TT-20261201-01 (0 payments)')).toBeInTheDocument()
```
      - Find (anchor line `    expect(actionsProps).toHaveBeenLastCalledWith({`):
```ts
    expect(actionsProps).toHaveBeenLastCalledWith({
      invoice: { id: 'i1', invoice_number: 'TT-20261201-01', status_id: SENT_STATUS_ID },
      withLabels: true,
      hideView: true,
    })
```
        Replace with:
```ts
    expect(actionsProps).toHaveBeenLastCalledWith({
      invoice: {
        id: 'i1',
        invoice_number: 'TT-20261201-01',
        status_id: SENT_STATUS_ID,
        total: 210,
        paid_amount: 0,
      },
      withLabels: true,
      hideView: true,
    })
```
      - Find (anchor line `  it('shows the payment of a paid invoice', () => {`):
```ts
  it('shows the payment of a paid invoice', () => {
    useInvoice.mockReturnValue({
      data: {
        ...SENT,
        invoice_status_id: PAID_STATUS_ID,
        paid_on: '2026-12-05',
        paid_amount: 210,
      },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText('Payment')).toBeInTheDocument()
    const paidOn = screen.getByText('Paid on').closest('tr')
    expect(paidOn).not.toBeNull()
    expect(within(paidOn as HTMLElement).getByText('Dec 5, 2026')).toBeInTheDocument()
    expect(screen.getByText('Paid amount')).toBeInTheDocument()
  })
```
        Replace with:
```ts
  it('shows the payments list on a paid invoice and omits it on a draft', () => {
    useInvoicePayments.mockReturnValue({
      data: [{ id: 'p1', amount: 210, paid_on: '2026-12-05' }],
      isLoading: false,
    })
    useInvoice.mockReturnValue({
      data: { ...SENT, invoice_status_id: PAID_STATUS_ID, paid_on: '2026-12-05', paid_amount: 210 },
      isLoading: false,
      error: null,
    })
    const { unmount } = renderAt('/invoices/show/i1')
    expect(screen.getByText('Payments section for TT-20261201-01 (1 payments)')).toBeInTheDocument()
    unmount()

    useInvoice.mockReturnValue({
      data: { ...SENT, invoice_status_id: DRAFT_STATUS_ID },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.queryByText(/Payments section for/)).toBeNull()
  })
```
      - Note: remove unused `within` import from `InvoiceShow.test.tsx` if lint flags it (find `import { render, screen, waitFor, within } from '@testing-library/react'` and replace with `import { render, screen, waitFor } from '@testing-library/react'`).

   - **Gate (Phase 3):** `pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`
   - **Expect:** Zero lint/format/type errors and all Vitest tests pass without `.env.local`.

---

### Phase 4: E2E journey and architecture status

14. **Add E2E coverage in `e2e/invoices.spec.ts`.**
    - Find (anchor line `  await page.getByRole('button', { name: 'Void' }).click()`):
```ts
  await page.getByRole('button', { name: 'Void' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Void invoice' }).click()
  await expect(page.getByText('Void', { exact: true })).toBeVisible()
})
```
    - Replace with:
```ts
  await page.getByRole('button', { name: 'Void' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Void invoice' }).click()
  await expect(page.getByText('Void', { exact: true })).toBeVisible()
})

test('an Admin records a partial payment and then settles an invoice in full', async ({ page }) => {
  test.setTimeout(60_000)

  await page.goto('/invoices/create')
  await pickClient(page, 'Sam Newbie')
  await page.getByLabel('Item 1 description').fill(`Partial Pay E2E ${Date.now()}`)
  await page.getByLabel('Item 1 unit price').fill('100')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page).toHaveURL(/\/invoices\/show\//)

  // 1. Record a partial payment ($52.50 of $105.00 = 50% downpayment).
  await page.getByRole('button', { name: 'Record payment' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Partial payment').click()
  await dialog.getByRole('button', { name: /50%/ }).click()
  await dialog.getByLabel('Reference').fill('DEP-E2E')
  await dialog.getByLabel('Note').fill('Deposit via e-transfer')
  await dialog.getByRole('button', { name: 'Record partial payment' }).click()

  await expect(page.getByText('50% Downpayment')).toBeVisible()
  await expect(page.getByText('DEP-E2E')).toBeVisible()
  await expect(page.getByText('Deposit via e-transfer')).toBeVisible()

  // 2. Settle remaining balance via Mark as fully paid.
  await page.getByRole('button', { name: 'Mark paid' }).click()
  await page.getByRole('dialog').getByLabel('Reference').fill('BAL-E2E')
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as fully paid' }).click()

  await expect(page.getByText('Fully Paid')).toBeVisible()
  await expect(page.getByText('BAL-E2E')).toBeVisible()

  // 3. Clean up: unmark paid and void so seeded data stays clean.
  await page.getByRole('button', { name: 'Unmark paid' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Unmark paid' }).click()
  await expect(page.getByText('No payments recorded yet')).toBeVisible()

  await page.getByRole('button', { name: 'Void' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Void invoice' }).click()
  await expect(page.getByText('Void', { exact: true })).toBeVisible()
})
```

15. **Update `docs/architecture/0026-Invoice-Payments.md`** status line to `- Status: in progress (T3C-B116, T3C-F117 implemented)`.

- **Gate (Full for F117):** `pnpm lint && pnpm typecheck && pnpm format:check && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run && pnpm exec playwright test e2e/invoices.spec.ts`
- **Expect:** All lint, typecheck, format, Vitest, and `e2e/invoices.spec.ts` tests pass.

---

## Rollback

- Revert edits to `invoiceKeys.ts`, `useInvoiceMutation.ts`, `invoiceStatus.ts`, `markInvoicePaid.*`, `fetchInvoices.*`, `fetchInvoicesForCleaningJobs.*`, `MarkPaidModal.*`, `InvoiceActions.tsx`, `InvoiceList.*`, `InvoiceShow.*`, `e2e/invoices.spec.ts`, and `docs/architecture/0026-Invoice-Payments.md`.
- Delete `fetchInvoicePayments.*`, `recordInvoicePayment.*`, `deleteInvoicePayment.*`, `useInvoicePayments.*`, and `InvoicePaymentsSection.*`.

## Conventional commits

Branch: `feat/T3C-B116-F117-F118-F119-Invoice-Payments` (continuing after `T3C-B116`).

1. `feat(web): add invoice payment API functions, hooks and keys` (`src/features/invoices/api/fetchInvoicePayments.*`, `recordInvoicePayment.*`, `markInvoicePaid.*`, `deleteInvoicePayment.*`, `src/features/invoices/hooks/useInvoicePayments.*`, `useInvoiceMutation.ts`, `invoiceKeys.ts`, `invoiceStatus.ts`, `fetchInvoices.*`, `fetchInvoicesForCleaningJobs.*`) — `Refs: T3C-F117`
2. `feat(web): add partial and full payment flow to MarkPaidModal and list` (`src/features/invoices/components/MarkPaidModal.*`, `InvoiceActions.tsx`, `src/features/invoices/pages/InvoiceList.*`) — `Refs: T3C-F117`
3. `feat(web): show payments list and management on View Invoice` (`src/features/invoices/components/InvoicePaymentsSection.*`, `src/features/invoices/pages/InvoiceShow.*`) — `Refs: T3C-F117`
4. `test(e2e): cover partial and full invoice payment flow` (`e2e/invoices.spec.ts`, `docs/architecture/0026-Invoice-Payments.md`) — `Refs: T3C-F117`

PR title: `feat(web): support partial payments and payment history on invoices`
