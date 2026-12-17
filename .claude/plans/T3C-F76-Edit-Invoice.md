# T3C-F76 Edit invoice: change a draft in the Create form, safely

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Every file below is given in full and every edit as an exact find and replace: copy them byte for byte. The code was run when this plan was written (lint, typecheck, vitest and prettier, see Facts); it was not run against a database or in a browser, so the manual check in the last step is its first real run. This plan needs T3C-B73, T3C-F74 and T3C-F75 merged.

> **Later changes (2026-12-09).** The form loads and saves `terms_and_conditions` as well as `notes`,
> and the draft preview reads `Invoice #` (the saved number still comes through `invoice_number`).
> Current source: `src/features/invoices/`; the code below is the original plan.

## User story

As an Admin, I want to correct a draft invoice in the same two-pane form I created it in, without overwriting someone else's newer change, so that a draft can be finished before it is sent.

## Acceptance criteria (QA)

1. `/invoices/edit/<id>` (Edit in the list on a Draft) shows the T3C-F75 form, prefilled: issuer, bill-to (client or company), style, dates, notes and the lines in their saved order. The title is "Edit invoice <number>". A User who opens the URL goes back to the list.
2. The style can be changed (to any style the issuer has an approved template for); the preview follows.
3. "Save as draft" and "Save" behave as on Create (T3C-F75): draft saved and the list opens, or saved, sent, printed and the View page opens.
4. Saving sends the `updated_at` loaded with the page. If someone saved the draft (or sent or voided it) in the meantime, the form shows the database message ("That invoice was changed by someone else, is no longer a draft, or no longer exists. Reload and try again.") and nothing is overwritten.
5. The invoice number does not change, whatever is edited (the database keeps it; there is no creation-date column, see Decisions).
6. A Sent, Paid or Void invoice cannot be edited: opening its edit URL shows "Only a draft invoice can be edited." and opens its View page.
7. An id that does not exist shows "Invoice not found" with "Back to invoices". A load error shows "The invoice could not be loaded" and its message.
8. Leaving with unsaved changes asks first, as on Create.

## Why

T3C-F75 creates drafts; a draft often needs a fix before it is sent. The database already refuses to edit anything but a draft and refuses a stale save (`save_invoice` compares `updated_at`, T3C-B73), so the page only has to load the draft into the same form and send the value it loaded.

## Facts (verified 2026-12-09)

1. Branch `main`, HEAD `1fde931`; T3C-B73, T3C-F74 and T3C-F75 are not merged yet and this plan assumes all three (step 0 checks). From T3C-B73: `invoices` has `invoice_number`, `invoice_date`, `due_date`, `issued_by_company_id`, `client_id`, `bill_to_company_id`, `invoice_template_id`, `invoice_status_id`, `notes`, `updated_at` and more, two foreign keys to `companies` (`invoices_issued_by_company_id_fkey`, `invoices_bill_to_company_id_fkey`), and `invoice_lines` (`position`, `description`, `quantity`, `unit_price`). `save_invoice` raises `40001` when `updated_at` is not the one sent. It has **no `created_at` column**.
2. After T3C-F75, `src/features/invoices/routes.tsx` imports `InvoiceCreate` on the line `import { InvoiceCreate } from '@/features/invoices/pages/InvoiceCreate'` and its create route ends with the four lines `            <InvoiceCreate />`, `          </CanAccess>`, `        }`, `      />`. `routes.test.tsx` mocks `@/features/invoices/pages/InvoiceCreate` and has the test `it('opens the list to everyone', () => {`.
3. `components/InvoiceForm.tsx` (T3C-F75) takes `invoiceId`, `expectedUpdatedAt` and `initialValues`, and after a save marks invoice queries stale without refetching them, so this page does not see the draft turn Sent before the form leaves.
4. PostgREST needs the foreign key name to embed one of two links to the same table (`companies!invoices_issued_by_company_id_fkey(name)`). The select is built by concatenating strings, so the result type is declared (`InvoiceDetail`) instead of inferred.
5. On `main`, `pnpm lint` reports 0 errors and 1 warning (`CleaningJobFilterBar.tsx:106`), not part of this plan.
6. How this plan was checked: as for T3C-F74 and T3C-F75 (an isolated copy with the T3C-B73 types applied by hand, then F74, F75 and this plan). Lint, typecheck, vitest and prettier passed with exactly this code. Not run against a database or in a browser.

## Files of the invoices feature (who creates what)

Every file of `src/features/invoices/` belongs to exactly one plan, which creates it. A later plan may only edit it (exact find and replace against the file as the earlier plan left it). The plans are implemented in this order: T3C-B73, T3C-F79, T3C-F74, T3C-F75, T3C-F76, T3C-F77, T3C-F78. Each `.ts` or `.tsx` file listed with "(+ test)" has its test next to it, created by the same plan.

| File (under `src/features/invoices/`)                                                                                                      | Created by | Edited by     |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------------- |
| `routes.tsx` (+ test)                                                                                                                      | F74        | F75, F76, F78 |
| `pages/InvoiceList.tsx` (+ test)                                                                                                           | F74        |               |
| `components/InvoiceActions.tsx` (+ test)                                                                                                   | F74        | F77           |
| `components/InvoiceStatusTag.tsx` (+ test), `components/BillToName.tsx`                                                                    | F74        |               |
| `components/MarkPaidModal.tsx` (+ test)                                                                                                    | F74        |               |
| `api/fetchInvoices.ts`, `api/markInvoicePaid.ts`, `api/unmarkInvoicePaid.ts` (+ tests)                                                     | F74        |               |
| `hooks/useInvoices.ts`, `hooks/useInvoiceUrlQuery.ts`, `hooks/useInvoiceMutation.ts` (+ tests)                                             | F74        |               |
| `utils/invoiceStatus.ts`, `utils/invoiceFormat.ts`, `utils/invoiceUrlQuery.ts`, `utils/rpcError.ts` (+ tests)                              | F74        |               |
| `utils/invoiceQuery.ts`, `utils/invoiceKeys.ts`                                                                                            | F74        |               |
| `pages/InvoiceCreate.tsx` (+ test)                                                                                                         | F75        |               |
| `components/InvoiceForm.tsx` (+ test), `components/InvoiceFrame.tsx` (+ test)                                                              | F75        |               |
| `api/renderInvoice.ts`, `api/saveInvoice.ts`, `api/issueInvoice.ts`, `api/fetchIssuerTemplates.ts`, `api/fetchBillingDetails.ts` (+ tests) | F75        |               |
| `hooks/useRenderedInvoice.ts`, `hooks/useIssuerTemplates.ts`, `hooks/useBillingDetails.ts`, `hooks/useDebouncedValue.ts` (+ tests)         | F75        |               |
| `utils/invoiceForm.ts`, `utils/invoiceVariants.ts`, `utils/printInvoiceHtml.ts` (+ tests)                                                  | F75        |               |
| `pages/InvoiceEdit.tsx` (+ test), `components/InvoiceNotFound.tsx` (+ test)                                                                | F76        |               |
| `api/fetchInvoice.ts`, `hooks/useInvoice.ts`, `utils/invoiceToFormValues.ts` (+ tests)                                                     | F76        |               |
| `api/voidInvoice.ts` (+ test), `components/VoidInvoiceModal.tsx` (+ test)                                                                  | F77        |               |
| `pages/InvoiceShow.tsx` (+ test)                                                                                                           | F78        |               |

Outside the feature: F74 edits `src/app/features.ts`, `src/app/providers/accessControlProvider.ts` (+ test) and `AGENTS.md`; F75 moves `src/features/companies/utils/billingAddress.ts` (+ test) to `src/shared/company/`, edits `src/features/companies/pages/CompanyList.tsx`, `AGENTS.md` and `docs/architecture/0018-Invoice-Templates.md`. Nothing else outside the feature changes.

## Decisions already made (do not reopen)

- The backend is T3C-B73 and its section "Interface the frontend plans (T3C-F74 to F78) rely on" is the contract: the RPCs `get_invoices`, `save_invoice`, `issue_invoice`, `void_invoice`, `mark_invoice_paid`, `unmark_invoice_paid`, the edge function `render-invoice` and the error codes `42501`, `40001`, `22023`. The browser never computes money or fills a template.
- The invoices feature lives in `src/features/invoices/` only (shared code moves to `src/shared/` only when a second feature uses it). The file table above is final.
- Statuses are the fixed ids of `20_invoice_statuses.sql` (Draft `...0001`, Sent `...0002`, Paid `...0003`, Void `...0004`), kept in `utils/invoiceStatus.ts`. Moves: Draft to Sent, Draft to Void, Sent to Paid, Sent to Void, Paid to Sent. Only a Draft is edited. Nothing is ever deleted: there is no Delete control anywhere.
- Admin and Super Admin change invoices; a User reads only. The UI asks Refine `useCan({ resource: 'invoices', action: 'edit' })` (or `create`), answered by `src/app/providers/accessControlProvider.ts`; the database enforces it.
- Every status change sends the status the screen showed (compare-and-set, 0019). A refusal shows the database message. On `40001` every invoice query is reloaded (`invoiceKeys.all`), so the screen shows the invoice as it is now.
- Money is shown in CAD with `Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })`; an invoice date is a plain `YYYY-MM-DD` date shown as for example `Dec 1, 2026` (no time zone).
- Toasts and confirm dialogs come from `App.useApp()` (static `Modal.confirm` has no antd context under React 19).
- The page reuses `InvoiceForm` (T3C-F75) unchanged; it only loads the invoice (`fetchInvoice` + `useInvoice`), turns it into form values (`invoiceToFormValues`) and passes `invoiceId` and `expectedUpdatedAt = invoice.updated_at`, the string exactly as PostgREST returned it.
- `fetchInvoice` and `useInvoice` serve the View page too (T3C-F78): the select already embeds the lines, the style, the issuer, the billed company and the client.
- A non-draft redirects with `<Navigate replace>` to `/invoices/show/<id>` and a `message.info` notice. A conflict (`40001`) shows the database message in the form (T3C-F75) and does not reload the form, so the user keeps what they typed and can copy it before reloading.
- "Creation date unchanged": there is no `created_at`; the invoice number (which carries the first save's date) never changes. The invoice date stays editable on a draft.
- The preview of a draft reads "Invoice #" as its number, because `render-invoice { draft }` takes no number (T3C-B73 contract); the page title shows the real number.
- `InvoiceNotFound` is a component (not a page) so the View page reuses it.

## Out of scope

- Editing a Sent, Paid or Void invoice (the database refuses it; void and re-create instead).
- Changing the invoice number, or keeping an older template version when the style is unchanged (save always uses the current template of the style).
- Merging a conflicting change; a Playwright journey (0012).

## Steps

### Step 0. Branch and baseline

```bash
git switch main && git pull --ff-only && git switch -c feat/T3C-F76-Edit-Invoice
test -f src/features/invoices/components/InvoiceForm.tsx && echo F75-merged
grep -c "InvoiceCreate />" src/features/invoices/routes.tsx
```

**Expect:** the branch is created; `F75-merged`; `1`. **Otherwise stop and report.**

### Step 1. Load one invoice and turn it into form values

Create `src/features/invoices/api/fetchInvoice.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Tables } from '@/types/db'
import { throwIfError } from '@/features/invoices/utils/rpcError'

/**
 * One invoice with its lines, its style, and the names of who issued it and who is billed. The
 * two company links need the foreign key name, because both point at `companies`.
 */
const INVOICE_SELECT =
  '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant), ' +
  'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
  'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name)'

export type InvoiceDetail = Tables<'invoices'> & {
  invoice_lines: Pick<
    Tables<'invoice_lines'>,
    'position' | 'description' | 'quantity' | 'unit_price'
  >[]
  invoice_templates: { variant: string } | null
  issuer: { name: string } | null
  bill_to_company: { name: string } | null
  clients: { name: string } | null
}

/** Reads one invoice for the Edit and View pages; null when it does not exist (or is hidden). */
export async function fetchInvoice(
  client: AppSupabaseClient,
  invoiceId: string,
): Promise<InvoiceDetail | null> {
  const { data, error } = await client
    .from('invoices')
    .select(INVOICE_SELECT)
    .eq('id', invoiceId)
    .order('position', { referencedTable: 'invoice_lines' })
    .maybeSingle()
  throwIfError(error)
  return data as InvoiceDetail | null
}
```

Create `src/features/invoices/api/fetchInvoice.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchInvoice } from '@/features/invoices/api/fetchInvoice'

function clientReturning(result: { data: unknown; error: unknown }) {
  const maybeSingle = vi.fn(() => Promise.resolve(result))
  const order = vi.fn(() => ({ maybeSingle }))
  const eq = vi.fn(() => ({ order }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return { client: { from } as unknown as AppSupabaseClient, from, select, eq, order }
}

describe('fetchInvoice', () => {
  it('reads the invoice with its lines in order, its style and the names on it', async () => {
    const row = { id: 'i1', invoice_number: 'TT-20261209-01' }
    const { client, from, select, eq, order } = clientReturning({ data: row, error: null })
    await expect(fetchInvoice(client, 'i1')).resolves.toEqual(row)
    expect(from).toHaveBeenCalledWith('invoices')
    expect(select).toHaveBeenCalledWith(
      '*, invoice_lines(position, description, quantity, unit_price), invoice_templates(variant), ' +
        'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
        'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name)',
    )
    expect(eq).toHaveBeenCalledWith('id', 'i1')
    expect(order).toHaveBeenCalledWith('position', { referencedTable: 'invoice_lines' })
  })

  it('gives null for an invoice that does not exist', async () => {
    const { client } = clientReturning({ data: null, error: null })
    await expect(fetchInvoice(client, 'nope')).resolves.toBeNull()
  })

  it('throws the database message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'invalid input syntax' } })
    await expect(fetchInvoice(client, 'x')).rejects.toThrow('invalid input syntax')
  })
})
```

Create `src/features/invoices/hooks/useInvoice.ts` with exactly this content:

```ts
import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchInvoice } from '@/features/invoices/api/fetchInvoice'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/** One invoice for the Edit and View pages. `data` is null when it does not exist. */
export function useInvoice(invoiceId: string | undefined) {
  return useQuery({
    queryKey: invoiceKeys.detail(invoiceId ?? ''),
    queryFn: invoiceId ? () => fetchInvoice(supabase, invoiceId) : skipToken,
  })
}
```

Create `src/features/invoices/hooks/useInvoice.test.tsx` with exactly this content:

```tsx
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useInvoice } from '@/features/invoices/hooks/useInvoice'

const fetchInvoice = vi.fn()

vi.mock('@/features/invoices/api/fetchInvoice', () => ({
  fetchInvoice: (...args: unknown[]) => fetchInvoice(...args) as unknown,
}))
// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useInvoice', () => {
  it('loads the invoice', async () => {
    fetchInvoice.mockResolvedValue({ id: 'i1' })
    const { result } = renderHook(() => useInvoice('i1'), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toEqual({ id: 'i1' })
    })
    expect(fetchInvoice).toHaveBeenCalledWith({}, 'i1')
  })

  it('asks nothing without an id', () => {
    const { result } = renderHook(() => useInvoice(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchInvoice).not.toHaveBeenCalled()
  })
})
```

Create `src/features/invoices/utils/invoiceToFormValues.ts` with exactly this content:

```ts
import dayjs from 'dayjs'
import type { InvoiceDetail } from '@/features/invoices/api/fetchInvoice'
import type { InvoiceFormValues } from '@/features/invoices/utils/invoiceForm'

/** A saved draft as the invoice form's values, its lines in their saved order. */
export function invoiceToFormValues(invoice: InvoiceDetail): InvoiceFormValues {
  return {
    issued_by_company_id: invoice.issued_by_company_id,
    bill_to_kind: invoice.client_id ? 'client' : 'company',
    client_id: invoice.client_id ?? undefined,
    bill_to_company_id: invoice.bill_to_company_id ?? undefined,
    variant: invoice.invoice_templates?.variant,
    invoice_date: dayjs(invoice.invoice_date),
    due_date: invoice.due_date ? dayjs(invoice.due_date) : null,
    notes: invoice.notes ?? '',
    lines: [...invoice.invoice_lines]
      .sort((a, b) => a.position - b.position)
      .map((line) => ({
        description: line.description,
        quantity: line.quantity,
        unit_price: line.unit_price,
      })),
  }
}
```

Create `src/features/invoices/utils/invoiceToFormValues.test.ts` with exactly this content:

```ts
import { describe, expect, it } from 'vitest'
import type { InvoiceDetail } from '@/features/invoices/api/fetchInvoice'
import { DRAFT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { invoiceToFormValues } from '@/features/invoices/utils/invoiceToFormValues'

const DRAFT: InvoiceDetail = {
  id: 'i1',
  invoice_number: 'TT-20261209-01',
  invoice_date: '2026-12-09',
  due_date: '2026-12-23',
  issued_by_company_id: 'co1',
  client_id: 'c1',
  bill_to_company_id: null,
  cleaning_job_id: null,
  invoice_template_id: 't1',
  invoice_status_id: DRAFT_STATUS_ID,
  description: null,
  data: {},
  notes: null,
  void_reason: null,
  gst_percent: 5,
  subtotal: 240,
  gst_amount: 12,
  total: 252,
  paid_on: null,
  payment_method: null,
  payment_reference: null,
  updated_at: '2026-12-09T10:00:00.123456+00:00',
  invoice_lines: [
    { position: 2, description: 'Windows', quantity: 1, unit_price: 40 },
    { position: 1, description: 'Deep clean', quantity: 2, unit_price: 100 },
  ],
  invoice_templates: { variant: 'modern' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: null,
  clients: { name: 'Ellen Park' },
}

describe('invoiceToFormValues', () => {
  it('fills the form from a saved draft, lines in order', () => {
    const values = invoiceToFormValues(DRAFT)
    expect(values).toMatchObject({
      issued_by_company_id: 'co1',
      bill_to_kind: 'client',
      client_id: 'c1',
      bill_to_company_id: undefined,
      variant: 'modern',
      notes: '',
      lines: [
        { description: 'Deep clean', quantity: 2, unit_price: 100 },
        { description: 'Windows', quantity: 1, unit_price: 40 },
      ],
    })
    expect(values.invoice_date?.format('YYYY-MM-DD')).toBe('2026-12-09')
    expect(values.due_date?.format('YYYY-MM-DD')).toBe('2026-12-23')
  })

  it('bills a company when the invoice has no client', () => {
    const values = invoiceToFormValues({
      ...DRAFT,
      client_id: null,
      bill_to_company_id: 'co2',
      due_date: null,
    })
    expect(values).toMatchObject({ bill_to_kind: 'company', bill_to_company_id: 'co2' })
    expect(values.due_date).toBeNull()
  })
})
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/api/fetchInvoice.test.ts src/features/invoices/hooks/useInvoice.test.tsx src/features/invoices/utils/invoiceToFormValues.test.ts
pnpm typecheck
```

**Expect:** `Test Files  3 passed (3)` and `Tests  7 passed (7)`, nothing failed. typecheck prints no error. **If typecheck fails on `invoice_lines` or the `invoices` columns, stop and report.**

### Step 2. Not-found state, the Edit page and its route

Create `src/features/invoices/components/InvoiceNotFound.tsx` with exactly this content:

```tsx
import { Button, Result } from 'antd'
import { useNavigate } from 'react-router'

interface Props {
  /** The load error, when the invoice could not be read; otherwise it does not exist. */
  error?: Error | null
}

/** Shown by the Edit and View pages when the invoice in the URL does not exist or cannot be read. */
export function InvoiceNotFound({ error }: Props) {
  const navigate = useNavigate()
  return (
    <Result
      status={error ? 'error' : '404'}
      title={error ? 'The invoice could not be loaded' : 'Invoice not found'}
      subTitle={error?.message ?? 'It may have been removed, or the link is wrong.'}
      extra={
        <Button
          type="primary"
          onClick={() => {
            void navigate('/invoices')
          }}
        >
          Back to invoices
        </Button>
      }
    />
  )
}
```

Create `src/features/invoices/components/InvoiceNotFound.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { InvoiceNotFound } from '@/features/invoices/components/InvoiceNotFound'

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>
}

describe('InvoiceNotFound', () => {
  it('says the invoice was not found and goes back to the list', async () => {
    render(
      <MemoryRouter initialEntries={['/invoices/show/nope']}>
        <InvoiceNotFound />
        <LocationProbe />
      </MemoryRouter>,
    )
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back to invoices' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/invoices')
  })

  it('shows the load error', () => {
    render(
      <MemoryRouter>
        <InvoiceNotFound error={new Error('permission denied')} />
      </MemoryRouter>,
    )
    expect(screen.getByText('The invoice could not be loaded')).toBeInTheDocument()
    expect(screen.getByText('permission denied')).toBeInTheDocument()
  })
})
```

Create `src/features/invoices/pages/InvoiceEdit.tsx` with exactly this content:

```tsx
import { Edit } from '@refinedev/antd'
import { App } from 'antd'
import { useEffect, useMemo } from 'react'
import { Navigate, useParams } from 'react-router'
import { InvoiceForm } from '@/features/invoices/components/InvoiceForm'
import { InvoiceNotFound } from '@/features/invoices/components/InvoiceNotFound'
import { useInvoice } from '@/features/invoices/hooks/useInvoice'
import { DRAFT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { invoiceToFormValues } from '@/features/invoices/utils/invoiceToFormValues'

/**
 * Edits a draft invoice in the same form as Create, prefilled. Saving sends the updated_at it
 * loaded, so a newer save by someone else is never overwritten (40001). A sent, paid or void
 * invoice cannot be edited: the page goes to its View page with a notice.
 */
export function InvoiceEdit() {
  const { id } = useParams()
  const { message } = App.useApp()
  const { data: invoice, isLoading, error } = useInvoice(id)
  const notDraft = invoice ? invoice.invoice_status_id !== DRAFT_STATUS_ID : false
  const initialValues = useMemo(() => (invoice ? invoiceToFormValues(invoice) : null), [invoice])

  useEffect(() => {
    if (notDraft) void message.info('Only a draft invoice can be edited.')
  }, [notDraft, message])

  if (invoice && notDraft) return <Navigate to={`/invoices/show/${invoice.id}`} replace />
  if (!isLoading && (error || !invoice)) return <InvoiceNotFound error={error} />

  return (
    <Edit
      title={invoice ? `Edit invoice ${invoice.invoice_number}` : 'Edit invoice'}
      isLoading={isLoading}
      canDelete={false}
      headerButtons={() => null}
      footerButtons={() => null}
    >
      {invoice && initialValues ? (
        <InvoiceForm
          key={invoice.id}
          invoiceId={invoice.id}
          expectedUpdatedAt={invoice.updated_at}
          initialValues={initialValues}
        />
      ) : null}
    </Edit>
  )
}
```

Create `src/features/invoices/pages/InvoiceEdit.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvoiceDetail } from '@/features/invoices/api/fetchInvoice'
import { InvoiceEdit } from '@/features/invoices/pages/InvoiceEdit'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'

const { useInvoice, formProps, messageInfo } = vi.hoisted(() => ({
  useInvoice: vi.fn(),
  formProps: vi.fn(),
  messageInfo: vi.fn(),
}))

vi.mock('@/features/invoices/hooks/useInvoice', () => ({
  useInvoice: (id: unknown) => useInvoice(id) as unknown,
}))
// The form reaches the Supabase client; this test only checks what the page gives it.
vi.mock('@/features/invoices/components/InvoiceForm', () => ({
  InvoiceForm: (props: unknown) => {
    formProps(props)
    return <div>invoice form</div>
  },
}))
vi.mock('@refinedev/antd', () => ({
  Edit: ({ title, children }: { title: string; children: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}))
// The notice comes from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ message: { info: messageInfo } }) } }
})

const DRAFT: InvoiceDetail = {
  id: 'i1',
  invoice_number: 'TT-20261209-01',
  invoice_date: '2026-12-09',
  due_date: null,
  issued_by_company_id: 'co1',
  client_id: 'c1',
  bill_to_company_id: null,
  cleaning_job_id: null,
  invoice_template_id: 't1',
  invoice_status_id: DRAFT_STATUS_ID,
  description: null,
  data: {},
  notes: 'Gate code 1234',
  void_reason: null,
  gst_percent: 5,
  subtotal: 200,
  gst_amount: 10,
  total: 210,
  paid_on: null,
  payment_method: null,
  payment_reference: null,
  updated_at: '2026-12-09T10:00:00.123456+00:00',
  invoice_lines: [{ position: 1, description: 'Deep clean', quantity: 2, unit_price: 100 }],
  invoice_templates: { variant: 'classic' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: null,
  clients: { name: 'Ellen Park' },
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/invoices/edit/:id" element={<InvoiceEdit />} />
        <Route path="/invoices/show/:id" element={<h1>Invoice page</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  useInvoice.mockReturnValue({ data: DRAFT, isLoading: false, error: null })
})

describe('InvoiceEdit', () => {
  it('opens the form prefilled, with the updated_at string exactly as loaded', () => {
    renderAt('/invoices/edit/i1')
    expect(useInvoice).toHaveBeenCalledWith('i1')
    expect(screen.getByRole('heading', { name: 'Edit invoice TT-20261209-01' })).toBeInTheDocument()
    const props = formProps.mock.lastCall?.[0] as {
      invoiceId: string
      expectedUpdatedAt: string
      initialValues: { client_id?: string; notes?: string; variant?: string }
    }
    expect(props.invoiceId).toBe('i1')
    expect(props.expectedUpdatedAt).toBe('2026-12-09T10:00:00.123456+00:00')
    expect(props.initialValues).toMatchObject({
      client_id: 'c1',
      notes: 'Gate code 1234',
      variant: 'classic',
    })
  })

  it('sends a sent invoice to its View page with a notice', () => {
    useInvoice.mockReturnValue({
      data: { ...DRAFT, invoice_status_id: SENT_STATUS_ID },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/edit/i1')
    expect(screen.getByRole('heading', { name: 'Invoice page' })).toBeInTheDocument()
    expect(messageInfo).toHaveBeenCalledWith('Only a draft invoice can be edited.')
    expect(formProps).not.toHaveBeenCalled()
  })

  it('says when the invoice does not exist', () => {
    useInvoice.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/invoices/edit/nope')
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
  })

  it('shows no form while it loads', () => {
    useInvoice.mockReturnValue({ data: undefined, isLoading: true, error: null })
    renderAt('/invoices/edit/i1')
    expect(screen.getByRole('heading', { name: 'Edit invoice' })).toBeInTheDocument()
    expect(formProps).not.toHaveBeenCalled()
  })
})
```

In `src/features/invoices/routes.tsx`, find:

```text
import { InvoiceCreate } from '@/features/invoices/pages/InvoiceCreate'
```

Replace with:

```text
import { InvoiceCreate } from '@/features/invoices/pages/InvoiceCreate'
import { InvoiceEdit } from '@/features/invoices/pages/InvoiceEdit'
```

In `src/features/invoices/routes.tsx`, find:

```text
            <InvoiceCreate />
          </CanAccess>
        }
      />
```

Replace with:

```text
            <InvoiceCreate />
          </CanAccess>
        }
      />
      {/* Only an Admin or Super Admin may edit a draft; anyone else goes back to the list. */}
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="invoices"
            action="edit"
            fallback={<Navigate to="/invoices" replace />}
          >
            <InvoiceEdit />
          </CanAccess>
        }
      />
```

In `src/features/invoices/routes.test.tsx`, find:

```text
vi.mock('@/features/invoices/pages/InvoiceCreate', () => ({
  InvoiceCreate: () => <h1>Create invoice form</h1>,
}))
```

Replace with:

```text
vi.mock('@/features/invoices/pages/InvoiceCreate', () => ({
  InvoiceCreate: () => <h1>Create invoice form</h1>,
}))
vi.mock('@/features/invoices/pages/InvoiceEdit', () => ({
  InvoiceEdit: () => <h1>Edit invoice form</h1>,
}))
```

In `src/features/invoices/routes.test.tsx`, find:

```text
  it('opens the list to everyone', () => {
```

Replace with:

```text
  it('shows the edit form to someone who may edit invoices, and the list to anyone else', () => {
    access.allowed = true
    const { unmount } = renderAt('/invoices/edit/i1')
    expect(access.calls).toContainEqual({ resource: 'invoices', action: 'edit' })
    expect(screen.getByRole('heading', { name: 'Edit invoice form' })).toBeInTheDocument()
    unmount()
    access.allowed = false
    renderAt('/invoices/edit/i1')
    expect(screen.getByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
  })

  it('opens the list to everyone', () => {
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/components/InvoiceNotFound.test.tsx src/features/invoices/pages src/features/invoices/routes.test.tsx
```

**Expect:** `Test Files  5 passed (5)` and `Tests  21 passed (21)`, nothing failed.

### Step 3. Final gates and a look in the browser

**Gate:**

```bash
pnpm lint
pnpm typecheck
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm exec prettier --check src/features/invoices
```

**Expect:** lint: `0 errors` and only the 1 warning of Facts 5; typecheck: no output after `tsc -b`; vitest: `Test Files  183 passed (183)` and `Tests  827 passed (827)`, nothing failed. prettier: `All matched files use Prettier code style!`.

Then with the local stack and `pnpm dev`, signed in as `admin@example.com`:

- On the seeded Draft (or a new one), Edit: every field is filled as saved, the lines in order, the preview shows it. Change a line and the style, "Save as draft": the list shows the same number.
- Open the same draft's Edit in two tabs. Save in the first, then save in the second: the second shows the "changed by someone else" message and keeps its fields; reloading it shows the first tab's change.
- Open `/invoices/edit/<id>` of a Sent invoice: "Only a draft invoice can be edited." and its View page opens.
- Open `/invoices/edit/00000000-0000-0000-0000-000000000000`: "Invoice not found".
- Signed in as `user@example.com`, an edit URL opens the list.

**Expect:** all of the above. Any other difference: stop and report.

## Rollback

No database or data change. Before merging: `git switch main && git branch -D feat/T3C-F76-Edit-Invoice`. After merging: `git revert -m 1 <merge commit>`.

## Conventional commits

Branch `feat/T3C-F76-Edit-Invoice`. PR title: `feat(web): edit draft invoices with compare-and-set saves`. Stage the files named, never `git add -A`. Each commit ends with the footer `Refs: T3C-F76` and the `Co-Authored-By` line.

1. `feat(web): load one invoice for the edit and view pages`: `api/fetchInvoice.ts`, `hooks/useInvoice.ts`, `utils/invoiceToFormValues.ts`.
2. `test(web): cover loading an invoice into the form`: their three tests.
3. `feat(web): add the Edit invoice page for drafts`: `components/InvoiceNotFound.tsx`, `pages/InvoiceEdit.tsx`, `routes.tsx`.
4. `test(web): cover the Edit invoice page and its route`: `components/InvoiceNotFound.test.tsx`, `pages/InvoiceEdit.test.tsx`, `routes.test.tsx`.
5. `docs(plans): add the T3C-F76 edit invoice plan`: `.claude/plans/T3C-F76-Edit-Invoice.md`.
