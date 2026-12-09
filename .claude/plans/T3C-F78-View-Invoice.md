# T3C-F78 View invoice: the saved invoice as issued, with print and its status actions

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Every file below is given in full and every edit as an exact find and replace: copy them byte for byte. The code was run when this plan was written (lint, typecheck, vitest and prettier, see Facts); it was not run against a database or in a browser, so the manual check in the last step is its first real run. This plan needs T3C-B73 and T3C-F74 to T3C-F77 merged.

> **Later changes (2026-12-09).** The page shows **Terms and conditions** under Total, using the
> invoice's own text or `DEFAULT_INVOICE_TERMS` when it has none; the printed page uses
> `{{invoice_title}}` (the number, or `Invoice #` for a draft). The Done-job **Invoice** action and its
> `invoiceCreateUrl` prefill are described in `docs/architecture/0022-Invoices.md`. Current source:
> `src/features/invoices/`; the code below is the original plan.

## User story

As anyone on the team, I want to open an invoice and see it exactly as it was issued, print it or save it as a PDF, and (as an Admin) change its status from there, so that one page answers "what did we bill and is it paid".

## Acceptance criteria (QA)

1. `/invoices/show/<id>` (View in the list; the page Save opens after T3C-F75 and F76) opens for every role, a User included. Viewing never changes the invoice.
2. The header shows the number (title "Invoice <number>"), the status tag, the bill-to name with its Client or Company tag, the issuer, the invoice and due dates and the total in CAD.
3. Below it the saved invoice is shown as `render-invoice { invoice_id }` makes it, in the same sandboxed frame as the preview; while it loads a spinner shows; a refusal shows the function's message.
4. "Print / Save as PDF" is there in every status (disabled until the page has loaded) and opens the browser's print dialog for that page; a failure shows its message.
5. A Paid invoice also shows a Payment block: Paid on, Method, Reference (`-` when empty). A Void invoice shows "Voided: <reason>" (or "Voided.") and its page shows the template's VOID mark (T3C-F79).
6. The status buttons are those of the list, with their text: Draft Edit and Void, Sent Mark paid and Void, Paid Unmark paid, Void none. A User sees none of them. After a change the page shows the new status and the re-rendered page.
7. An id that does not exist shows "Invoice not found" with "Back to invoices".

## Why

Save (T3C-F75) ends on this page and the list's View points to it, but it does not exist yet. The decided print is the browser's own dialog on the page `render-invoice` returns, so the View page is where an invoice is printed again.

## Facts (verified 2026-12-09)

1. Branch `main`, HEAD `1fde931`; T3C-B73 to T3C-F77 are not merged yet and this plan assumes them (step 0 checks).
2. After T3C-F76, `src/features/invoices/routes.tsx` has the lines `import { InvoiceList } from '@/features/invoices/pages/InvoiceList'` and `      <Route index element={<InvoiceList />} />`; its resource already declares `show: '/invoices/show/:id'`. `routes.test.tsx` mocks `@/features/invoices/pages/InvoiceEdit` (block ending `}))`) and has the test `it('opens the list to everyone', () => {`.
3. Reused as they are: `hooks/useInvoice.ts` and `components/InvoiceNotFound.tsx` (T3C-F76), `hooks/useRenderedInvoice.ts`, `components/InvoiceFrame.tsx` and `utils/printInvoiceHtml.ts` (T3C-F75), `components/InvoiceActions.tsx` with `withLabels` and `hideView` (T3C-F74, Void added by T3C-F77), `components/InvoiceStatusTag.tsx`, `components/BillToName.tsx`, `utils/invoiceFormat.ts` (T3C-F74).
4. The pattern of a read-only page with its own header buttons is `src/features/cleaning-jobs/pages/CleaningJobShow.tsx` (Refine `Show`, `canDelete={false}`, `headerButtons`).
5. On `main`, `pnpm lint` reports 0 errors and 1 warning (`CleaningJobFilterBar.tsx:106`), not part of this plan.
6. How this plan was checked: as for the earlier plans (an isolated copy with the T3C-B73 types applied by hand, then F74 to F77 and this plan). Lint, typecheck, the whole vitest suite and prettier passed with exactly this code. Not run against a database or in a browser.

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
- The page is Refine `Show` with `canDelete={false}`, `canEdit={false}` and its own header buttons: "Print / Save as PDF" and `InvoiceActions` with `withLabels` and `hideView`. No Delete, no Refine Edit button (Edit comes from `InvoiceActions` for a Draft only).
- The invoice is rendered with `{ invoice_id }` (as issued, the stored template and totals), in `InvoiceFrame`; print hands the same HTML to `printInvoiceHtml` (T3C-F75: hidden frame with `allow-modals allow-same-origin`, no scripts).
- A status change reloads every invoice query (`useInvoiceMutation`), which re-renders the page, so a Paid invoice shows its PAID block and a Void one its VOID mark at once.
- The route is open to every signed-in role (no `CanAccess`), like the cleaning job Show page.

## Out of scope

- Emailing the invoice, a server-side PDF, a list of payments (one payment per invoice, T3C-B73).
- Showing the invoice lines outside the rendered page (the page has them).
- A Playwright journey (0012).

## Steps

### Step 0. Branch and baseline

```bash
git switch main && git pull --ff-only && git switch -c feat/T3C-F78-View-Invoice
test -f src/features/invoices/components/VoidInvoiceModal.tsx && echo F77-merged
grep -c "InvoiceEdit: () =>" src/features/invoices/routes.test.tsx
```

**Expect:** the branch is created; `F77-merged`; `1`. **Otherwise stop and report.**

### Step 1. The View page and its route

Create `src/features/invoices/pages/InvoiceShow.tsx` with exactly this content:

```tsx
import { PrinterOutlined } from '@ant-design/icons'
import { Show } from '@refinedev/antd'
import { App, Button, Descriptions, Space, Typography } from 'antd'
import { useState } from 'react'
import { useParams } from 'react-router'
import { BillToName } from '@/features/invoices/components/BillToName'
import { InvoiceActions } from '@/features/invoices/components/InvoiceActions'
import { InvoiceFrame } from '@/features/invoices/components/InvoiceFrame'
import { InvoiceNotFound } from '@/features/invoices/components/InvoiceNotFound'
import { InvoiceStatusTag } from '@/features/invoices/components/InvoiceStatusTag'
import { useInvoice } from '@/features/invoices/hooks/useInvoice'
import { useRenderedInvoice } from '@/features/invoices/hooks/useRenderedInvoice'
import { formatCad, formatInvoiceDate } from '@/features/invoices/utils/invoiceFormat'
import { PAID_STATUS_ID, VOID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { printInvoiceHtml } from '@/features/invoices/utils/printInvoiceHtml'
import { errorMessage } from '@/features/invoices/utils/rpcError'

/**
 * One invoice, read-only, for every role: its number, status, who is billed, who issued it and
 * its total, the payment for a Paid one, and the page as issued (render-invoice `{ invoice_id }`).
 * "Print / Save as PDF" works in every status. The status buttons are the list's (hidden for a
 * User). Viewing never changes the invoice.
 */
export function InvoiceShow() {
  const { id } = useParams()
  const { message } = App.useApp()
  const { data: invoice, isLoading, error } = useInvoice(id)
  const rendered = useRenderedInvoice(id ? { invoice_id: id } : null)
  const [printing, setPrinting] = useState(false)

  if (!isLoading && (error || !invoice)) return <InvoiceNotFound error={error} />

  const html = rendered.data
  const print = async () => {
    if (html === undefined) return
    setPrinting(true)
    try {
      await printInvoiceHtml(html)
    } catch (printError) {
      void message.error(errorMessage(printError, 'The invoice could not be printed'))
    } finally {
      setPrinting(false)
    }
  }

  return (
    <Show
      title={invoice ? `Invoice ${invoice.invoice_number}` : 'Invoice'}
      isLoading={isLoading}
      canDelete={false}
      canEdit={false}
      headerButtons={() =>
        invoice ? (
          <Space wrap>
            <Button
              icon={<PrinterOutlined />}
              disabled={html === undefined}
              loading={printing}
              onClick={() => void print()}
            >
              Print / Save as PDF
            </Button>
            <InvoiceActions
              invoice={{
                id: invoice.id,
                invoice_number: invoice.invoice_number,
                status_id: invoice.invoice_status_id,
              }}
              withLabels
              hideView
            />
          </Space>
        ) : null
      }
    >
      {invoice ? (
        <>
          <Descriptions bordered size="small" column={{ xs: 1, md: 2 }}>
            <Descriptions.Item label="Number">{invoice.invoice_number}</Descriptions.Item>
            <Descriptions.Item label="Status">
              <InvoiceStatusTag statusId={invoice.invoice_status_id} />
            </Descriptions.Item>
            <Descriptions.Item label="Bill to">
              <BillToName
                name={invoice.clients?.name ?? invoice.bill_to_company?.name}
                kind={invoice.client_id ? 'client' : 'company'}
              />
            </Descriptions.Item>
            <Descriptions.Item label="Issued by">{invoice.issuer?.name ?? '-'}</Descriptions.Item>
            <Descriptions.Item label="Invoice date">
              {formatInvoiceDate(invoice.invoice_date)}
            </Descriptions.Item>
            <Descriptions.Item label="Due date">
              {formatInvoiceDate(invoice.due_date)}
            </Descriptions.Item>
            <Descriptions.Item label="Total">{formatCad(invoice.total)}</Descriptions.Item>
          </Descriptions>
          {invoice.invoice_status_id === PAID_STATUS_ID ? (
            <>
              <Typography.Title level={5} style={{ marginTop: 24 }}>
                Payment
              </Typography.Title>
              <Descriptions bordered size="small" column={{ xs: 1, md: 3 }}>
                <Descriptions.Item label="Paid on">
                  {formatInvoiceDate(invoice.paid_on)}
                </Descriptions.Item>
                <Descriptions.Item label="Method">
                  {invoice.payment_method ?? '-'}
                </Descriptions.Item>
                <Descriptions.Item label="Reference">
                  {invoice.payment_reference ?? '-'}
                </Descriptions.Item>
              </Descriptions>
            </>
          ) : null}
          {invoice.invoice_status_id === VOID_STATUS_ID ? (
            <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
              Voided{invoice.void_reason ? `: ${invoice.void_reason}` : '.'}
            </Typography.Paragraph>
          ) : null}
        </>
      ) : null}
      <div style={{ marginTop: 24 }}>
        <InvoiceFrame
          title="Invoice"
          html={html}
          loading={rendered.isFetching}
          error={rendered.error}
          emptyText="The invoice page is loading."
        />
      </div>
    </Show>
  )
}
```

Create `src/features/invoices/pages/InvoiceShow.test.tsx` with exactly this content:

```tsx
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvoiceDetail } from '@/features/invoices/api/fetchInvoice'
import { InvoiceShow } from '@/features/invoices/pages/InvoiceShow'
import {
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'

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
vi.mock('@/features/invoices/utils/printInvoiceHtml', () => ({ printInvoiceHtml }))
vi.mock('@/features/invoices/components/InvoiceActions', () => ({
  InvoiceActions: (props: unknown) => {
    actionsProps(props)
    return <span>status actions</span>
  },
}))
vi.mock('@refinedev/antd', () => ({
  Show: ({
    title,
    headerButtons,
    children,
  }: {
    title: string
    headerButtons: () => ReactNode
    children: ReactNode
  }) => (
    <div>
      <h1>{title}</h1>
      {headerButtons()}
      {children}
    </div>
  ),
}))
// The toasts come from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) } }
})

const SENT: InvoiceDetail = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: '2026-12-15',
  issued_by_company_id: 'co1',
  client_id: null,
  bill_to_company_id: 'co2',
  cleaning_job_id: null,
  invoice_template_id: 't1',
  invoice_status_id: SENT_STATUS_ID,
  description: null,
  data: {},
  notes: null,
  void_reason: null,
  gst_percent: 5,
  subtotal: 200,
  gst_amount: 10,
  total: 210,
  paid_on: null,
  payment_method: null,
  payment_reference: null,
  updated_at: '2026-12-01T10:00:00.123456+00:00',
  invoice_lines: [{ position: 1, description: 'Deep clean', quantity: 2, unit_price: 100 }],
  invoice_templates: { variant: 'classic' },
  issuer: { name: 'The Tidy Team' },
  bill_to_company: { name: 'Total Home Care' },
  clients: null,
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/invoices/show/:id" element={<InvoiceShow />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  useInvoice.mockReturnValue({ data: SENT, isLoading: false, error: null })
  useRenderedInvoice.mockReturnValue({
    data: '<p>Invoice page</p>',
    isFetching: false,
    error: null,
  })
  printInvoiceHtml.mockResolvedValue(undefined)
})

describe('InvoiceShow', () => {
  it('shows the number, status, bill-to, issuer, dates and total', () => {
    renderAt('/invoices/show/i1')
    expect(useInvoice).toHaveBeenCalledWith('i1')
    expect(screen.getByRole('heading', { name: 'Invoice TT-20261201-01' })).toBeInTheDocument()
    expect(screen.getByText('Sent')).toBeInTheDocument()
    expect(screen.getByText('Total Home Care')).toBeInTheDocument()
    expect(screen.getByText('Company')).toBeInTheDocument()
    expect(screen.getByText('The Tidy Team')).toBeInTheDocument()
    expect(screen.getByText('Dec 1, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 15, 2026')).toBeInTheDocument()
    expect(screen.getByText('$210.00')).toBeInTheDocument()
    expect(screen.queryByText('Payment')).toBeNull()
  })

  it('renders the saved invoice in the sandboxed frame', () => {
    renderAt('/invoices/show/i1')
    expect(useRenderedInvoice).toHaveBeenCalledWith({ invoice_id: 'i1' })
    expect(screen.getByTitle('Invoice')).toHaveAttribute('srcdoc', '<p>Invoice page</p>')
  })

  it('prints the page it shows', async () => {
    renderAt('/invoices/show/i1')
    await userEvent.click(screen.getByRole('button', { name: /Print \/ Save as PDF/ }))
    expect(printInvoiceHtml).toHaveBeenCalledWith('<p>Invoice page</p>')
  })

  it('shows why printing failed', async () => {
    printInvoiceHtml.mockRejectedValue(new Error('Printing is blocked'))
    renderAt('/invoices/show/i1')
    await userEvent.click(screen.getByRole('button', { name: /Print \/ Save as PDF/ }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('Printing is blocked')
    })
  })

  it('cannot print before the page has loaded', () => {
    useRenderedInvoice.mockReturnValue({ data: undefined, isFetching: true, error: null })
    renderAt('/invoices/show/i1')
    expect(screen.getByRole('button', { name: /Print \/ Save as PDF/ })).toBeDisabled()
  })

  it('offers the status buttons of the list, labelled and without View', () => {
    renderAt('/invoices/show/i1')
    expect(actionsProps).toHaveBeenLastCalledWith({
      invoice: { id: 'i1', invoice_number: 'TT-20261201-01', status_id: SENT_STATUS_ID },
      withLabels: true,
      hideView: true,
    })
  })

  it('shows the payment of a paid invoice', () => {
    useInvoice.mockReturnValue({
      data: {
        ...SENT,
        invoice_status_id: PAID_STATUS_ID,
        paid_on: '2026-12-05',
        payment_method: 'Cheque',
        payment_reference: '1042',
      },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText('Payment')).toBeInTheDocument()
    const paidOn = screen.getByText('Paid on').closest('tr')
    expect(paidOn).not.toBeNull()
    expect(within(paidOn as HTMLElement).getByText('Dec 5, 2026')).toBeInTheDocument()
    expect(screen.getByText('Cheque')).toBeInTheDocument()
    expect(screen.getByText('1042')).toBeInTheDocument()
  })

  it('shows a voided invoice with its reason', () => {
    useInvoice.mockReturnValue({
      data: { ...SENT, invoice_status_id: VOID_STATUS_ID, void_reason: 'Billed twice' },
      isLoading: false,
      error: null,
    })
    renderAt('/invoices/show/i1')
    expect(screen.getByText('Void')).toBeInTheDocument()
    expect(screen.getByText('Voided: Billed twice')).toBeInTheDocument()
  })

  it('says when the invoice does not exist', () => {
    useInvoice.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/invoices/show/nope')
    expect(screen.getByText('Invoice not found')).toBeInTheDocument()
  })
})
```

In `src/features/invoices/routes.tsx`, find:

```text
import { InvoiceList } from '@/features/invoices/pages/InvoiceList'
```

Replace with:

```text
import { InvoiceList } from '@/features/invoices/pages/InvoiceList'
import { InvoiceShow } from '@/features/invoices/pages/InvoiceShow'
```

In `src/features/invoices/routes.tsx`, find:

```text
      <Route index element={<InvoiceList />} />
```

Replace with:

```text
      <Route index element={<InvoiceList />} />
      {/* Any signed-in role may read an invoice; the status buttons are hidden for a User. */}
      <Route path="show/:id" element={<InvoiceShow />} />
```

In `src/features/invoices/routes.test.tsx`, find:

```text
vi.mock('@/features/invoices/pages/InvoiceEdit', () => ({
  InvoiceEdit: () => <h1>Edit invoice form</h1>,
}))
```

Replace with:

```text
vi.mock('@/features/invoices/pages/InvoiceEdit', () => ({
  InvoiceEdit: () => <h1>Edit invoice form</h1>,
}))
vi.mock('@/features/invoices/pages/InvoiceShow', () => ({
  InvoiceShow: () => <h1>Invoice page</h1>,
}))
```

In `src/features/invoices/routes.test.tsx`, find:

```text
  it('opens the list to everyone', () => {
```

Replace with:

```text
  it('shows one invoice to anyone, a User included', () => {
    access.allowed = false
    renderAt('/invoices/show/i1')
    expect(screen.getByRole('heading', { name: 'Invoice page' })).toBeInTheDocument()
  })

  it('opens the list to everyone', () => {
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/pages src/features/invoices/routes.test.tsx
pnpm typecheck
```

**Expect:** `Test Files  5 passed (5)` and `Tests  29 passed (29)`, nothing failed. typecheck prints no error.

### Step 2. Final gates and a look in the browser

**Gate:**

```bash
pnpm lint
pnpm typecheck
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm exec prettier --check src/features/invoices
```

**Expect:** lint: `0 errors` and only the 1 warning of Facts 5; typecheck: no output after `tsc -b`; vitest (the whole suite): `Test Files  186 passed (186)` and `Tests  846 passed (846)`, nothing failed. prettier: `All matched files use Prettier code style!`.

With the local stack running (`pnpm db:start`, the edge functions served as in T3C-B73), also run the full gate once, now that the whole invoices feature is in:

```bash
pnpm test:all
```

**Expect:** lint, typecheck, vitest, pgTAP, Deno and Playwright all pass. If only an invoices file fails, stop and report.

Then with `pnpm dev`, signed in as `admin@example.com`:

- View on each of the four seeded invoices: the header matches the row; the page shows inside the frame; the Paid one shows its Payment block; the Void one "Voided" and the VOID mark.
- "Print / Save as PDF" on the Sent one: the print dialog shows only the invoice; "Save as PDF" proposes its number as the file name (note the browser in the PR).
- Mark paid from this page: the status and the page change to Paid without leaving. Unmark paid: back to Sent. Void a Draft: it shows Void.
- Create, "Save": the print dialog, then this page for the new invoice.
- Signed in as `user@example.com`: View works, Print works, no status buttons.

**Expect:** all of the above. Any other difference: stop and report.

## Rollback

No database or data change. Before merging: `git switch main && git branch -D feat/T3C-F78-View-Invoice`. After merging: `git revert -m 1 <merge commit>`.

## Conventional commits

Branch `feat/T3C-F78-View-Invoice`. PR title: `feat(web): view an invoice as issued and print it to PDF`. Stage the files named, never `git add -A`. Each commit ends with the footer `Refs: T3C-F78` and the `Co-Authored-By` line.

1. `feat(web): add the invoice View page with print and status actions`: `pages/InvoiceShow.tsx`, `routes.tsx`.
2. `test(web): cover the invoice View page and its route`: `pages/InvoiceShow.test.tsx`, `routes.test.tsx`.
3. `docs(plans): add the T3C-F78 view invoice plan`: `.claude/plans/T3C-F78-View-Invoice.md`.
