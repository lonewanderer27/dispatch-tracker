# T3C-F77 Void invoice: a confirmed, final void instead of a delete

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Every file below is given in full and every edit as an exact find and replace: copy them byte for byte. The code was run when this plan was written (lint, typecheck, vitest and prettier, see Facts); it was not run against a database or in a browser, so the manual check in the last step is its first real run. This plan needs T3C-B73, T3C-F74, T3C-F75 and T3C-F76 merged.

## User story

As an Admin, I want to void a draft or sent invoice that should not be paid, with a reason, so that the mistake is recorded and the number is never reused, instead of deleting it.

## Acceptance criteria (QA)

1. There is no Delete control for an invoice anywhere (list, Edit, View).
2. A Void action (ban icon, tooltip "Void", red) shows for a Draft or Sent invoice only, and only for an Admin or Super Admin: in the list row and (with T3C-F78) on the View page. Paid and Void invoices show no Void (a Paid invoice is unmarked first).
3. Void opens "Void <number>?" explaining that voiding cannot be undone, that the invoice is kept with a VOID status and its number is not reused, and that it is hidden from the list until "Show voided" is on. An optional Reason (text area) can be typed.
4. "Void invoice" calls `void_invoice` with the status the screen showed and the reason. On success: "Invoice <number> voided. Turn on "Show voided" in the invoices list to see it." The row disappears from the default list and shows, muted with a red Void tag, when "Show voided" is on.
5. If the invoice changed meanwhile, the database message shows, the dialog closes and the list reloads. Any other refusal shows its message and the dialog stays open.
6. A voided invoice stays viewable (T3C-F78) with its Void status; the template shows its own VOID mark (`{{#voided}}`, T3C-F79).

## Why

An invoice is never deleted (T3C-B73 blocks deletes for every role). A wrong invoice is voided: `void_invoice` moves a Draft or Sent invoice to Void, final, with an optional reason. The list (T3C-F74) has no way to call it yet.

## Facts (verified 2026-12-09)

1. Branch `main`, HEAD `1fde931`; T3C-B73 to T3C-F76 are not merged yet and this plan assumes them (step 0 checks). From T3C-B73: `void_invoice({ p_invoice_id, p_expected_status_id, p_reason })`, `p_reason` optional; it raises `22023` for a status other than Draft or Sent and `40001` when the status moved on.
2. After T3C-F74, `src/features/invoices/components/InvoiceActions.tsx` starts with `import { DollarOutlined, EditOutlined, EyeOutlined, UndoOutlined } from '@ant-design/icons'`, imports `MarkPaidModal` on `import { MarkPaidModal } from '@/features/invoices/components/MarkPaidModal'`, has `  const [markingPaid, setMarkingPaid] = useState(false)`, pushes the Unmark paid button with `    buttons.push(action('Unmark paid', <UndoOutlined />, confirmUnmark))`, and its helper `action(label, icon, onClick, extra)` already takes `{ danger }`. Its test mocks `MarkPaidModal` and lists the actions per status in an `it.each`.
3. The list page (`pages/InvoiceList.tsx`, T3C-F74) renders `InvoiceActions` for each row and already hides voided rows by default and mutes them when shown, so it needs no change here. The View page (T3C-F78) reuses `InvoiceActions`, so it gets Void without a change.
4. `hooks/useInvoiceMutation.ts` (T3C-F74) runs a status change and reloads every invoice query on success and on `40001`.
5. On `main`, `pnpm lint` reports 0 errors and 1 warning (`CleaningJobFilterBar.tsx:106`), not part of this plan.
6. How this plan was checked: as for the earlier plans (an isolated copy with the T3C-B73 types applied by hand, then F74, F75, F76 and this plan). Lint, typecheck, vitest and prettier passed with exactly this code. Not run against a database or in a browser.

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
- Void is one more button in `InvoiceActions` (Draft and Sent, `canChange` only), after the other actions, `danger`, icon `StopOutlined` (the ban icon). The list page is not edited (Facts 3).
- The confirmation is its own dialog, `VoidInvoiceModal`, mounted only while open (like `MarkPaidModal`), not a `modal.confirm`, because it holds a reason field.
- The reason is trimmed; a blank reason is sent as no reason (`p_reason` left out).
- On `40001` the dialog closes (the list reloads under it); on any other refusal it stays open with the message.
- A test asserts that no action is named Delete in any status.

## Out of scope

- Un-voiding (Void is final), voiding a Paid invoice in one step, credit notes.
- The VOID mark on the page (T3C-F79's templates) and the View page (T3C-F78).
- A Playwright journey (0012).

## Steps

### Step 0. Branch and baseline

```bash
git switch main && git pull --ff-only && git switch -c feat/T3C-F77-Void-Invoice
test -f src/features/invoices/pages/InvoiceEdit.tsx && echo F76-merged
grep -c "buttons.push(action('Unmark paid'" src/features/invoices/components/InvoiceActions.tsx
```

**Expect:** the branch is created; `F76-merged`; `1`. **Otherwise stop and report.**

### Step 1. Void data access and the confirmation dialog

Create `src/features/invoices/api/voidInvoice.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

export interface VoidInvoiceInput {
  invoiceId: string
  /** The status the screen showed (Draft or Sent); refused (40001) if it has moved on. */
  expectedStatusId: string
  reason: string | null
}

/** Calls void_invoice (Draft or Sent to Void, final). Throws an RpcError with the message and code. */
export async function voidInvoice(
  client: AppSupabaseClient,
  input: VoidInvoiceInput,
): Promise<void> {
  const { error } = await client.rpc('void_invoice', {
    p_invoice_id: input.invoiceId,
    p_expected_status_id: input.expectedStatusId,
    p_reason: input.reason ?? undefined,
  })
  throwIfError(error)
}
```

Create `src/features/invoices/api/voidInvoice.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { voidInvoice } from '@/features/invoices/api/voidInvoice'
import { RpcError } from '@/features/invoices/utils/rpcError'

describe('voidInvoice', () => {
  it('calls void_invoice with the status seen and the reason', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await voidInvoice(client as unknown as AppSupabaseClient, {
      invoiceId: 'i1',
      expectedStatusId: 's2',
      reason: 'Billed twice',
    })
    expect(client.rpc).toHaveBeenCalledWith('void_invoice', {
      p_invoice_id: 'i1',
      p_expected_status_id: 's2',
      p_reason: 'Billed twice',
    })
  })

  it('sends no reason when there is none', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await voidInvoice(client as unknown as AppSupabaseClient, {
      invoiceId: 'i1',
      expectedStatusId: 's1',
      reason: null,
    })
    expect(client.rpc).toHaveBeenCalledWith('void_invoice', {
      p_invoice_id: 'i1',
      p_expected_status_id: 's1',
      p_reason: undefined,
    })
  })

  it('throws the database message with its code', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Only a draft or sent invoice can be voided', code: '22023' },
      }),
    }
    await expect(
      voidInvoice(client as unknown as AppSupabaseClient, {
        invoiceId: 'i1',
        expectedStatusId: 's3',
        reason: null,
      }),
    ).rejects.toEqual(new RpcError('Only a draft or sent invoice can be voided', '22023'))
  })
})
```

Create `src/features/invoices/components/VoidInvoiceModal.tsx` with exactly this content:

```tsx
import { App, Form, Input, Modal, Typography } from 'antd'
import { voidInvoice } from '@/features/invoices/api/voidInvoice'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import type { InvoiceRef } from '@/features/invoices/utils/invoiceStatus'
import { errorMessage, isConflict } from '@/features/invoices/utils/rpcError'

interface Values {
  reason?: string
}

interface Props {
  invoice: InvoiceRef
  onClose: () => void
}

/**
 * Voids a Draft or Sent invoice, with an optional reason. Voiding is final: the invoice is kept
 * (never deleted) with a VOID status and its number is not reused. Mounted only while it is open.
 */
export function VoidInvoiceModal({ invoice, onClose }: Props) {
  const { message } = App.useApp()
  const [form] = Form.useForm<Values>()
  const { mutateAsync, isPending } = useInvoiceMutation(voidInvoice)

  const onFinish = async (values: Values) => {
    try {
      await mutateAsync({
        invoiceId: invoice.id,
        expectedStatusId: invoice.status_id,
        reason: values.reason?.trim() ? values.reason.trim() : null,
      })
      void message.success(
        `Invoice ${invoice.invoice_number} voided. Turn on "Show voided" in the invoices list to see it.`,
      )
      onClose()
    } catch (error) {
      void message.error(errorMessage(error, 'Could not void the invoice'))
      // The invoice changed since it was loaded: the screen reloads, so this form is stale.
      if (isConflict(error)) onClose()
    }
  }

  return (
    <Modal
      open
      title={`Void ${invoice.invoice_number}?`}
      okText="Void invoice"
      okButtonProps={{ danger: true }}
      confirmLoading={isPending}
      onOk={() => {
        form.submit()
      }}
      onCancel={onClose}
    >
      <Typography.Paragraph>
        Voiding cannot be undone. The invoice is kept with a VOID status, its number is not reused,
        and it is hidden from the list until &quot;Show voided&quot; is on.
      </Typography.Paragraph>
      <Form<Values> form={form} layout="vertical" onFinish={(values) => void onFinish(values)}>
        <Form.Item name="reason" label="Reason">
          <Input.TextArea rows={3} maxLength={500} placeholder="Why it is voided (optional)" />
        </Form.Item>
      </Form>
    </Modal>
  )
}
```

Create `src/features/invoices/components/VoidInvoiceModal.test.tsx` with exactly this content:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { VoidInvoiceModal } from '@/features/invoices/components/VoidInvoiceModal'
import { SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { RpcError } from '@/features/invoices/utils/rpcError'

const { mutateAsync, messageSuccess, messageError } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@/features/invoices/hooks/useInvoiceMutation', () => ({
  useInvoiceMutation: () => ({ mutateAsync, isPending: false }),
}))
// The toasts come from App.useApp(); the test checks what it is asked to show.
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

const invoice = { id: 'i1', invoice_number: 'TT-20261201-01', status_id: SENT_STATUS_ID }

beforeEach(() => {
  mutateAsync.mockResolvedValue(undefined)
})

describe('VoidInvoiceModal', () => {
  it('says voiding cannot be undone', () => {
    render(<VoidInvoiceModal invoice={invoice} onClose={vi.fn()} />)
    expect(screen.getByText('Void TT-20261201-01?')).toBeInTheDocument()
    expect(screen.getByText(/Voiding cannot be undone/)).toBeInTheDocument()
  })

  it('voids with the status seen and the reason, then says how to see it', async () => {
    const onClose = vi.fn()
    render(<VoidInvoiceModal invoice={invoice} onClose={onClose} />)
    await userEvent.type(screen.getByLabelText('Reason'), ' Billed twice ')
    await userEvent.click(screen.getByRole('button', { name: 'Void invoice' }))
    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        invoiceId: 'i1',
        expectedStatusId: SENT_STATUS_ID,
        reason: 'Billed twice',
      })
    })
    expect(messageSuccess).toHaveBeenCalledWith(
      'Invoice TT-20261201-01 voided. Turn on "Show voided" in the invoices list to see it.',
    )
    expect(onClose).toHaveBeenCalled()
  })

  it('sends no reason when it is left empty', async () => {
    render(<VoidInvoiceModal invoice={invoice} onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Void invoice' }))
    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ reason: null }))
    })
  })

  it('shows the database message and closes on a conflict', async () => {
    mutateAsync.mockRejectedValue(new RpcError('That invoice was changed by someone else', '40001'))
    const onClose = vi.fn()
    render(<VoidInvoiceModal invoice={invoice} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Void invoice' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('That invoice was changed by someone else')
    })
    expect(onClose).toHaveBeenCalled()
  })
})
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/api/voidInvoice.test.ts src/features/invoices/components/VoidInvoiceModal.test.tsx
pnpm typecheck
```

**Expect:** `Test Files  2 passed (2)` and `Tests  7 passed (7)`, nothing failed. typecheck prints no error.

### Step 2. The Void action in the row actions

Make these edits in order.

In `src/features/invoices/components/InvoiceActions.tsx`, find:

```text
import { DollarOutlined, EditOutlined, EyeOutlined, UndoOutlined } from '@ant-design/icons'
```

Replace with:

```text
import {
  DollarOutlined,
  EditOutlined,
  EyeOutlined,
  StopOutlined,
  UndoOutlined,
} from '@ant-design/icons'
```

In `src/features/invoices/components/InvoiceActions.tsx`, find:

```text
import { MarkPaidModal } from '@/features/invoices/components/MarkPaidModal'
```

Replace with:

```text
import { MarkPaidModal } from '@/features/invoices/components/MarkPaidModal'
import { VoidInvoiceModal } from '@/features/invoices/components/VoidInvoiceModal'
```

In `src/features/invoices/components/InvoiceActions.tsx`, find:

```text
 * What can be done with an invoice in its status: Draft View and Edit, Sent View and Mark paid,
 * Paid View and Unmark paid, Void View only. A User (who may not change invoices) sees View only.
```

Replace with:

```text
 * What can be done with an invoice in its status: Draft View, Edit and Void; Sent View, Mark paid
 * and Void; Paid View and Unmark paid (a paid invoice is unmarked before it can be voided); Void
 * View only. There is no Delete. A User (who may not change invoices) sees View only.
```

In `src/features/invoices/components/InvoiceActions.tsx`, find:

```text
  const [markingPaid, setMarkingPaid] = useState(false)
```

Replace with:

```text
  const [markingPaid, setMarkingPaid] = useState(false)
  const [voiding, setVoiding] = useState(false)
```

In `src/features/invoices/components/InvoiceActions.tsx`, find:

```text
    buttons.push(action('Unmark paid', <UndoOutlined />, confirmUnmark))
  }
```

Replace with:

```text
    buttons.push(action('Unmark paid', <UndoOutlined />, confirmUnmark))
  }
  if (canChange && (status === DRAFT_STATUS_ID || status === SENT_STATUS_ID)) {
    buttons.push(
      action(
        'Void',
        <StopOutlined />,
        () => {
          setVoiding(true)
        },
        { danger: true },
      ),
    )
  }
```

In `src/features/invoices/components/InvoiceActions.tsx`, find:

```text
      ) : null}
    </>
```

Replace with:

```text
      ) : null}
      {voiding ? (
        <VoidInvoiceModal
          invoice={invoice}
          onClose={() => {
            setVoiding(false)
          }}
        />
      ) : null}
    </>
```

In `src/features/invoices/components/InvoiceActions.test.tsx`, find:

```text
vi.mock('@/features/invoices/components/MarkPaidModal', () => ({
  MarkPaidModal: ({ invoice }: { invoice: { invoice_number: string } }) => (
    <div>Mark paid form for {invoice.invoice_number}</div>
  ),
}))
```

Replace with:

```text
vi.mock('@/features/invoices/components/MarkPaidModal', () => ({
  MarkPaidModal: ({ invoice }: { invoice: { invoice_number: string } }) => (
    <div>Mark paid form for {invoice.invoice_number}</div>
  ),
}))
vi.mock('@/features/invoices/components/VoidInvoiceModal', () => ({
  VoidInvoiceModal: ({ invoice }: { invoice: { invoice_number: string } }) => (
    <div>Void form for {invoice.invoice_number}</div>
  ),
}))
```

In `src/features/invoices/components/InvoiceActions.test.tsx`, find:

```text
    [DRAFT_STATUS_ID, ['View', 'Edit']],
    [SENT_STATUS_ID, ['View', 'Mark paid']],
```

Replace with:

```text
    [DRAFT_STATUS_ID, ['View', 'Edit', 'Void']],
    [SENT_STATUS_ID, ['View', 'Mark paid', 'Void']],
```

In `src/features/invoices/components/InvoiceActions.test.tsx`, find:

```text
    renderActions(SENT_STATUS_ID, { hideView: true, withLabels: true })
    expect(buttonNames()).toEqual(['Mark paid'])
```

Replace with:

```text
    renderActions(SENT_STATUS_ID, { hideView: true, withLabels: true })
    expect(buttonNames()).toEqual(['Mark paid', 'Void'])
```

In `src/features/invoices/components/InvoiceActions.test.tsx`, find:

```text
  it('asks before unmarking paid, then sends the status seen', async () => {
```

Replace with:

```text
  it('opens the void form for a draft or a sent invoice', async () => {
    renderActions(DRAFT_STATUS_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Void' }))
    expect(screen.getByText('Void form for TT-20261201-01')).toBeInTheDocument()
  })

  it('never offers Delete, whatever the status', () => {
    for (const statusId of [DRAFT_STATUS_ID, SENT_STATUS_ID, PAID_STATUS_ID, VOID_STATUS_ID]) {
      const { unmount } = renderActions(statusId)
      expect(screen.queryByRole('button', { name: /delete/i })).toBeNull()
      unmount()
    }
  })

  it('asks before unmarking paid, then sends the status seen', async () => {
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/components/InvoiceActions.test.tsx
pnpm exec prettier --check src/features/invoices/components
```

**Expect:** `Test Files  1 passed (1)` and `Tests  12 passed (12)`, nothing failed. prettier: `All matched files use Prettier code style!`.

### Step 3. Final gates and a look in the browser

**Gate:**

```bash
pnpm lint
pnpm typecheck
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm exec prettier --check src/features/invoices
grep -rnE 'DeleteButton|useDelete|[.]delete[(]' src/features/invoices | wc -l
```

**Expect:** lint: `0 errors` and only the 1 warning of Facts 5; typecheck: no output after `tsc -b`; vitest: `Test Files  185 passed (185)` and `Tests  836 passed (836)`, nothing failed. prettier: `All matched files use Prettier code style!`; the grep prints `0` (no Delete control in the feature).

Then with the local stack and `pnpm dev`, signed in as `admin@example.com`:

- The Draft and the Sent rows have a red ban button "Void"; the Paid and Void rows do not.
- Void the Draft with the reason "Billed twice": the success message names "Show voided"; the row is gone; "Show voided" shows it faded with a red Void tag.
- In two tabs, void the same Sent invoice in the first, then try in the second: the second shows the database message and its list reloads.
- Signed in as `user@example.com`: no Void anywhere.

**Expect:** all of the above. Any other difference: stop and report.

## Rollback

No database or data change (a voided demo invoice comes back with `pnpm db:reset`). Before merging: `git switch main && git branch -D feat/T3C-F77-Void-Invoice`. After merging: `git revert -m 1 <merge commit>`.

## Conventional commits

Branch `feat/T3C-F77-Void-Invoice`. PR title: `feat(web): void draft and sent invoices instead of deleting them`. Stage the files named, never `git add -A`. Each commit ends with the footer `Refs: T3C-F77` and the `Co-Authored-By` line.

1. `feat(web): add void invoice data access and its confirmation dialog`: `api/voidInvoice.ts`, `components/VoidInvoiceModal.tsx`.
2. `test(web): cover voiding an invoice`: `api/voidInvoice.test.ts`, `components/VoidInvoiceModal.test.tsx`.
3. `feat(web): offer Void on draft and sent invoices`: `components/InvoiceActions.tsx`.
4. `test(web): cover the Void action and the absence of Delete`: `components/InvoiceActions.test.tsx`.
5. `docs(plans): add the T3C-F77 void invoice plan`: `.claude/plans/T3C-F77-Void-Invoice.md`.
