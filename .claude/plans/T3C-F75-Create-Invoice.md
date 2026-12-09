# T3C-F75 Create invoice: a two-pane form with a live preview, Save as draft and Save to PDF

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Every file below is given in full and every edit as an exact find and replace: copy them byte for byte. The code was run when this plan was written (lint, typecheck, vitest and prettier, see Facts); it was not run against a database or in a browser, so the manual check in the last step is its first real run. This plan needs T3C-B73 and T3C-F74 merged.

> **Later changes (2026-12-09).** The form now starts a new invoice with `DEFAULT_INVOICE_NOTES`
> (closing line, business and licence numbers) and `DEFAULT_INVOICE_TERMS` ("Please make the payment by
> the due date."), shown as two text areas on one row. A Done cleaning job's **Invoice** action opens
> Create with the issuing company, client and one line in the URL; `invoicePrefill` turns them into the
> initial values while keeping the defaults (`src/shared/invoice-prefill/`,
> `src/features/invoices/utils/invoicePrefill.ts`). The preview titles a draft `Invoice #`. Current
> source: `src/features/invoices/` and
> `docs/architecture/0022-Invoices.md`; the code below is the original plan.

## User story

As an Admin, I want to write an invoice for a client or a subcontractor company while I see exactly how it will look, and save it as a draft or save it and print it to PDF, so that invoicing takes one screen and the printed invoice is the one I saw.

## Acceptance criteria (QA)

**Layout**

1. `/invoices/create` (the list's Create button) shows two panes side by side on a wide screen and stacked (form first) below the `xl` breakpoint (1200 px). A User who opens the URL goes back to the list.
2. Left pane, in order: Issued by (a company picker, The Tidy Team by default, any company can be picked), the issuer's billing details read-only (address, invoice email, GST rate), Bill to (Client or Company, then a client picker with search, or a company picker that never offers the issuer), Style (the styles the issuer has an approved template for, labelled Classic, Modern, Two-Tone, Bold Header; changing the issuer reloads them and keeps the style if the new issuer has it), Invoice date (today), Due date (optional), Lines (description, quantity, unit price; Add line, remove a line), Notes.
3. An issuer without a GST rate or an invoice email shows a warning naming what is missing ("The issuing company needs a GST rate and an invoice email before an invoice can be saved."), and both save buttons are disabled. An issuer without an approved template shows "The issuing company has no approved invoice template." and the buttons are disabled.

**Preview**

4. The right pane shows the invoice as `render-invoice` makes it from the form (`{ draft }`), in a sandboxed frame, about 400 ms after typing stops. The lines that are not complete yet are left out of the preview. Until there is a bill-to and one complete line it says "Pick who is billed and fill in a line to see the invoice."
5. While a new preview loads, the last one stays with a spinner. A refusal shows the function's message above it (for example "The issuing company has no GST rate set"). The number reads "Invoice #".

**Saving**

6. Inline checks before anything is saved: a bill-to is required ("Pick who is billed"), at least one line ("Add at least one line"), each line needs a description ("Describe the line"), a quantity above 0 and a unit price of 0 or more ("Price" when empty); the due date cannot be before the invoice date.
7. "Save as draft" saves (`save_invoice`), shows "Draft saved" and opens the list, where the draft has its new number.
8. "Save" saves, sends the invoice (`issue_invoice`, Draft to Sent), renders the saved invoice and opens the browser's print dialog, where "Save as PDF" names the file after the invoice number. Whether the dialog is printed or cancelled, the invoice stays saved and Sent, the message "Invoice saved. Use Print / Save as PDF on the invoice page to print it again." shows, and the invoice's View page opens (`/invoices/show/<id>`, T3C-F78).
9. A refused save shows the database message in the form and stays on the page. If the save worked but sending failed, the message says so and the View page opens on the Draft.
10. Leaving the page (a sidebar link, Back, closing the tab) with unsaved changes asks first. After a save it does not ask.

## Why

T3C-F74 lists invoices; there is no way to write one. The decided flow is one form, with the database computing every amount and `render-invoice` producing the page, so the preview, the saved invoice and the PDF are the same document. T3C-F76 reuses this form for Edit, so it is one component.

## Facts (verified 2026-12-09)

1. Branch `main`, HEAD `1fde931`; T3C-B73 and T3C-F74 are not merged yet and this plan assumes both (step 0 checks). From T3C-B73's contract: `save_invoice({ p_invoice_id, p_expected_updated_at, p_issued_by_company_id, p_client_id, p_bill_to_company_id, p_invoice_template_id, p_invoice_date, p_due_date, p_notes, p_lines })` returns the id; `issue_invoice({ p_invoice_id })`; `render-invoice` takes `{ invoice_id }` or `{ draft: { issued_by_company_id, client_id, bill_to_company_id, variant, invoice_date, due_date, notes, lines } }` and returns `{ html }` or `{ error }` with 400, 404 or 422; `invoice_templates.variant`; the current template of a style is its highest non-draft version (0018).
2. `save_invoice` has no default for any argument, so the generated type marks them all required and not nullable, while the function needs `null` for a new invoice and for the unused bill-to. PostgREST finds the function by its argument names, so every argument must be sent; `saveInvoice` sends them all and casts the argument object once (commented).
3. `src/main.tsx:13` mounts `<BrowserRouter>`, not a data router, so react-router's `useBlocker` throws there. `src/app/App.tsx:96` mounts Refine's `<UnsavedChangesNotifier />`, which asks before leaving whenever Refine's `useWarnAboutChange().warnWhen` is true (it patches the router's navigation and listens to `beforeunload`).
4. `src/features/companies/utils/billingAddress.ts` (`billingAddressSummary`, with its test `billingAddress.test.ts`) is used only by `src/features/companies/pages/CompanyList.tsx:13` and its own test (line 2). The invoice form needs it too, so it moves to `src/shared/company/` (AGENTS.md: shared when two features use it). `AGENTS.md:75` is `    company/                   CompanyTag, the company pill`.
5. **An `iframe` with `sandbox="allow-modals"` only cannot be printed by the app.** Checked in Playwright's Chromium: `frame.contentWindow.print()` throws `SecurityError: Failed to read a named property 'print' from 'Window': Blocked a frame with origin ...`, because without `allow-same-origin` the frame is cross-origin. With `sandbox="allow-modals allow-same-origin"` the call works, the frame's `<title>` can be read, and a `<script>` in the page does not run. The print helper of this plan (`utils/printInvoiceHtml.ts`) was run in that Chromium: it resolved, the template's script did not run, and the app's title came back.
6. T3C-B73 rewrites `docs/architecture/0018-Invoice-Templates.md`; its Consequences section then has the line `- The HTML is trusted Admin input. Whatever renders it (the preview iframe, the print) must sandbox it: the app shows it in an \`iframe\` with \`sandbox="allow-modals"\` and no \`allow-scripts\`.` (from the T3C-B73 plan, step 11). Step 6 updates it.
7. Pickers in other pages: `useSelect` of `@refinedev/antd` for a searchable list (`src/features/clients/pages/ClientCreate.tsx:49`), `useList` with `pagination: { mode: 'off' }` for all companies (`src/features/clients/pages/ClientList.tsx:54-57`).
8. On `main`, `pnpm lint` reports 0 errors and 1 warning (`CleaningJobFilterBar.tsx:106`), not part of this plan.
9. How this plan was checked: as for T3C-F74 (an isolated copy with the T3C-B73 types applied by hand, then T3C-F74, then this plan). Lint, typecheck, vitest and prettier passed with exactly this code. Not run against a database, the edge function or in a browser, except the print helper (Facts 5).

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
- One form component, `components/InvoiceForm.tsx`, holds the fields, the preview, the save buttons and the leave warning. Create and Edit (T3C-F76) only pass `invoiceId`, `expectedUpdatedAt` and `initialValues`.
- Bill-to is a Client or Company switch (`bill_to_kind`) and one picker. Clients come from Refine `useSelect` (server search on `name`), companies from one `useList` of all companies; the bill-to company list leaves out the issuer.
- The default issuer is found by name (`DEFAULT_ISSUER_NAME = 'The Tidy Team'`) once companies load, and only when the form has no issuer.
- Style options come from `invoice_templates` (`company_id`, `draft = false`), highest version per variant, ordered Classic, Modern, Two-Tone, Bold Header, then any other by name. Save uses that row's id as `p_invoice_template_id`, also when editing a draft.
- The preview sends only complete lines, debounced 400 ms (`useDebouncedValue` on the JSON of the draft), through React Query with no retry and the last page kept on screen.
- The billing details (address, invoice email, GST rate) are read from `company_billing_details` and shown read-only. A missing GST rate or invoice email, or no approved template, disables both save buttons.
- Save = `save_invoice`, then `issue_invoice`, then `render-invoice { invoice_id }` (the saved invoice, with its real number, not the preview), then print. The browser cannot tell a printed dialog from a cancelled one, so the same message shows after either.
- **Printing deviates from the brief's "no `allow-same-origin`"** (Facts 5): the visible preview frame keeps `sandbox="allow-modals"`, but printing goes through a hidden frame with `sandbox="allow-modals allow-same-origin"`, still without `allow-scripts`. While the dialog is open the app's `document.title` is the invoice's `<title>` (its number), so the PDF is named after it in browsers that take the top page's title. The hidden frame is removed on `afterprint`.
- The leave warning uses Refine's `useWarnAboutChange` (Facts 3), set from a `dirty` flag that only user edits raise. After a save the form clears the flag and navigates only once `warnWhen` is false, so the notifier does not ask.
- After a save the form marks every invoice query stale **without refetching** (`refetchType: 'none'`), so the Edit page does not see its draft turn Sent and redirect before the form leaves; the next page loads fresh data.
- `billingAddressSummary` moves to `src/shared/company/billingAddress.ts` with its test (`git mv`, imports updated), unchanged.

## Out of scope

- The Edit and View pages (T3C-F76, T3C-F78). Until T3C-F78 is merged, "Save" ends on an empty content area at `/invoices/show/<id>` (the invoice is saved and sent).
- The template HTML and its print CSS (T3C-F79), and any backend change (T3C-B73).
- Line amounts or totals computed in the browser, discounts, taxes other than the issuer's GST, currencies other than CAD.
- Linking an invoice to a cleaning job, emailing an invoice, a PDF made on a server.
- A Playwright journey (0012).

## Steps

### Step 0. Branch and baseline

```bash
git switch main && git pull --ff-only && git switch -c feat/T3C-F75-Create-Invoice
grep -c '"save_invoice"' src/types/database.types.ts
test -f src/features/invoices/pages/InvoiceList.tsx && echo F74-merged
```

**Expect:** the branch is created; `1`; `F74-merged`. **Otherwise stop and report:** T3C-B73 and T3C-F74 must be merged first.

### Step 1. Move the billing address helper to `src/shared/company/`

```bash
git mv src/features/companies/utils/billingAddress.ts src/shared/company/billingAddress.ts
git mv src/features/companies/utils/billingAddress.test.ts src/shared/company/billingAddress.test.ts
```

In `src/shared/company/billingAddress.test.ts`, find:

```text
import { billingAddressSummary } from '@/features/companies/utils/billingAddress'
```

Replace with:

```text
import { billingAddressSummary } from '@/shared/company/billingAddress'
```

In `src/features/companies/pages/CompanyList.tsx`, find:

```text
import { billingAddressSummary } from '@/features/companies/utils/billingAddress'
```

Replace with:

```text
import { billingAddressSummary } from '@/shared/company/billingAddress'
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/shared/company src/features/companies
pnpm typecheck
grep -rn 'companies/utils/billingAddress' src | wc -l
```

**Expect:** `Test Files  11 passed (11)` and `Tests  69 passed (69)`, nothing failed. typecheck prints no error; the grep prints `0`.

### Step 2. Data access and pure helpers

Create `src/features/invoices/api/renderInvoice.ts` with exactly this content:

```ts
import { FunctionsHttpError } from '@supabase/supabase-js'
import type { AppSupabaseClient } from '@/shared/supabase'

/** One line of an unsaved invoice, as the form holds it. */
export interface InvoiceLineInput {
  description: string
  quantity: number
  unit_price: number
}

/** An unsaved invoice for the live preview. Exactly one of client_id and bill_to_company_id is set. */
export interface RenderDraft {
  issued_by_company_id: string
  client_id: string | null
  bill_to_company_id: string | null
  variant: string
  /** `YYYY-MM-DD` */
  invoice_date: string
  due_date: string | null
  notes: string | null
  lines: InvoiceLineInput[]
}

/** What render-invoice takes: a saved invoice by id, or a draft for the preview (0022). */
export type RenderBody = { invoice_id: string } | { draft: RenderDraft }

/** The message of a failed call: the function's `{ error }` text when it sent one. */
async function failureMessage(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body: unknown = await (error.context as Response).json().catch(() => null)
    if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
      return body.error
    }
  }
  return error instanceof Error ? error.message : 'The invoice could not be rendered'
}

/**
 * Calls the render-invoice edge function and returns the invoice as one HTML page, filled from
 * the database (the browser never computes money). Throws with the function's message, for
 * example "The issuing company has no GST rate set".
 */
export async function renderInvoice(client: AppSupabaseClient, body: RenderBody): Promise<string> {
  const result = await client.functions.invoke<{ html: string }>('render-invoice', { body })
  if (result.error) throw new Error(await failureMessage(result.error as unknown))
  const html: unknown = result.data?.html
  if (typeof html !== 'string') throw new Error('The invoice could not be rendered')
  return html
}
```

Create `src/features/invoices/api/renderInvoice.test.ts` with exactly this content:

```ts
import { FunctionsHttpError } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { renderInvoice } from '@/features/invoices/api/renderInvoice'

function clientReturning(result: { data: unknown; error: unknown }) {
  const invoke = vi.fn().mockResolvedValue(result)
  return { client: { functions: { invoke } } as unknown as AppSupabaseClient, invoke }
}

describe('renderInvoice', () => {
  it('sends the body to render-invoice and returns the HTML', async () => {
    const { client, invoke } = clientReturning({ data: { html: '<p>ok</p>' }, error: null })
    await expect(renderInvoice(client, { invoice_id: 'i1' })).resolves.toBe('<p>ok</p>')
    expect(invoke).toHaveBeenCalledWith('render-invoice', { body: { invoice_id: 'i1' } })
  })

  it("throws the function's own message on a refusal", async () => {
    const response = new Response(
      JSON.stringify({ error: 'The issuing company has no GST rate set' }),
      {
        status: 422,
      },
    )
    const { client } = clientReturning({ data: null, error: new FunctionsHttpError(response) })
    await expect(renderInvoice(client, { invoice_id: 'i1' })).rejects.toThrow(
      'The issuing company has no GST rate set',
    )
  })

  it('throws the error message when the function sent no message', async () => {
    const { client } = clientReturning({ data: null, error: new Error('Failed to fetch') })
    await expect(renderInvoice(client, { invoice_id: 'i1' })).rejects.toThrow('Failed to fetch')
  })

  it('throws when the answer has no HTML', async () => {
    const { client } = clientReturning({ data: {}, error: null })
    await expect(renderInvoice(client, { invoice_id: 'i1' })).rejects.toThrow(
      'The invoice could not be rendered',
    )
  })
})
```

Create `src/features/invoices/api/saveInvoice.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'
import type { InvoiceLineInput } from '@/features/invoices/api/renderInvoice'
import { RpcError, throwIfError } from '@/features/invoices/utils/rpcError'

type SaveInvoiceArgs = Database['public']['Functions']['save_invoice']['Args']

export interface SaveInvoiceInput {
  /** null to create a draft. */
  invoiceId: string | null
  /** The draft's updated_at exactly as loaded (never through Date: it has microseconds); null to create. */
  expectedUpdatedAt: string | null
  issuedByCompanyId: string
  /** Exactly one of clientId and billToCompanyId is set. */
  clientId: string | null
  billToCompanyId: string | null
  templateId: string
  /** `YYYY-MM-DD` */
  invoiceDate: string
  dueDate: string | null
  notes: string | null
  lines: InvoiceLineInput[]
}

/**
 * Calls save_invoice: creates a draft (the database gives it its number) or replaces a draft's
 * fields and lines, compare-and-set on updated_at (40001 when it changed). Returns the invoice id.
 */
export async function saveInvoice(
  client: AppSupabaseClient,
  input: SaveInvoiceInput,
): Promise<string> {
  const args = {
    p_invoice_id: input.invoiceId,
    p_expected_updated_at: input.expectedUpdatedAt,
    p_issued_by_company_id: input.issuedByCompanyId,
    p_client_id: input.clientId,
    p_bill_to_company_id: input.billToCompanyId,
    p_invoice_template_id: input.templateId,
    p_invoice_date: input.invoiceDate,
    p_due_date: input.dueDate,
    p_notes: input.notes,
    p_lines: input.lines,
  }
  // Every argument of save_invoice is sent, null included: PostgREST finds the function by its
  // argument names. The generated type has no `| null` for arguments without a default.
  const { data, error } = await client.rpc('save_invoice', args as unknown as SaveInvoiceArgs)
  throwIfError(error)
  if (typeof data !== 'string') throw new RpcError('The invoice was not saved')
  return data
}
```

Create `src/features/invoices/api/saveInvoice.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { saveInvoice } from '@/features/invoices/api/saveInvoice'
import { RpcError } from '@/features/invoices/utils/rpcError'

const input = {
  invoiceId: null,
  expectedUpdatedAt: null,
  issuedByCompanyId: 'co1',
  clientId: 'c1',
  billToCompanyId: null,
  templateId: 't1',
  invoiceDate: '2026-12-09',
  dueDate: null,
  notes: null,
  lines: [{ description: 'Deep clean', quantity: 2, unit_price: 100 }],
}

describe('saveInvoice', () => {
  it('sends every argument, nulls included, and returns the invoice id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'i1', error: null }) }
    await expect(saveInvoice(client as unknown as AppSupabaseClient, input)).resolves.toBe('i1')
    expect(client.rpc).toHaveBeenCalledWith('save_invoice', {
      p_invoice_id: null,
      p_expected_updated_at: null,
      p_issued_by_company_id: 'co1',
      p_client_id: 'c1',
      p_bill_to_company_id: null,
      p_invoice_template_id: 't1',
      p_invoice_date: '2026-12-09',
      p_due_date: null,
      p_notes: null,
      p_lines: [{ description: 'Deep clean', quantity: 2, unit_price: 100 }],
    })
  })

  it('passes the loaded updated_at string unchanged when it saves a draft', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'i1', error: null }) }
    await saveInvoice(client as unknown as AppSupabaseClient, {
      ...input,
      invoiceId: 'i1',
      expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
    })
    expect(client.rpc).toHaveBeenCalledWith(
      'save_invoice',
      expect.objectContaining({
        p_invoice_id: 'i1',
        p_expected_updated_at: '2026-12-09T10:00:00.123456+00:00',
      }),
    )
  })

  it('throws the database message with its code', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'stale', code: '40001' } }),
    }
    await expect(saveInvoice(client as unknown as AppSupabaseClient, input)).rejects.toEqual(
      new RpcError('stale', '40001'),
    )
  })
})
```

Create `src/features/invoices/api/issueInvoice.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

/** Calls issue_invoice: Draft to Sent, which locks the template it uses. */
export async function issueInvoice(client: AppSupabaseClient, invoiceId: string): Promise<void> {
  const { error } = await client.rpc('issue_invoice', { p_invoice_id: invoiceId })
  throwIfError(error)
}
```

Create `src/features/invoices/api/issueInvoice.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { issueInvoice } from '@/features/invoices/api/issueInvoice'

describe('issueInvoice', () => {
  it('calls issue_invoice with the invoice id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await issueInvoice(client as unknown as AppSupabaseClient, 'i1')
    expect(client.rpc).toHaveBeenCalledWith('issue_invoice', { p_invoice_id: 'i1' })
  })

  it('throws the database message', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'needs at least one line' } }),
    }
    await expect(issueInvoice(client as unknown as AppSupabaseClient, 'i1')).rejects.toThrow(
      'needs at least one line',
    )
  })
})
```

Create `src/features/invoices/api/fetchIssuerTemplates.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import { compareVariants } from '@/features/invoices/utils/invoiceVariants'
import { throwIfError } from '@/features/invoices/utils/rpcError'

/** The current template of one style: its highest approved (non-draft) version. */
export interface IssuerTemplate {
  id: string
  variant: string
  version: number
}

/**
 * The styles a company can issue with (0018): for each variant that has an approved row, the row
 * with the highest version. Sorted Classic, Modern, Two-Tone, Bold Header, then any other.
 */
export async function fetchIssuerTemplates(
  client: AppSupabaseClient,
  companyId: string,
): Promise<IssuerTemplate[]> {
  const { data, error } = await client
    .from('invoice_templates')
    .select('id, variant, version')
    .eq('company_id', companyId)
    .eq('draft', false)
    .order('version', { ascending: false })
  throwIfError(error)
  const current = new Map<string, IssuerTemplate>()
  // Highest version first, so the first row of each variant is its current template.
  for (const row of data ?? []) {
    if (!current.has(row.variant)) current.set(row.variant, row)
  }
  return [...current.values()].sort((a, b) => compareVariants(a.variant, b.variant))
}
```

Create `src/features/invoices/api/fetchIssuerTemplates.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchIssuerTemplates } from '@/features/invoices/api/fetchIssuerTemplates'

/** A stand-in for `from(...).select(...).eq(...).eq(...).order(...)` that records each call. */
function clientReturning(result: { data: unknown; error: unknown }) {
  const calls: unknown[][] = []
  interface Chain {
    select: (...args: unknown[]) => Chain
    eq: (...args: unknown[]) => Chain
    order: (...args: unknown[]) => Promise<unknown>
  }
  const chain: Chain = {
    select: (...args) => {
      calls.push(['select', ...args])
      return chain
    },
    eq: (...args) => {
      calls.push(['eq', ...args])
      return chain
    },
    order: (...args) => {
      calls.push(['order', ...args])
      return Promise.resolve(result)
    },
  }
  const from = vi.fn(() => chain)
  return { client: { from } as unknown as AppSupabaseClient, from, calls }
}

describe('fetchIssuerTemplates', () => {
  it("asks for the company's approved templates, newest version first", async () => {
    const { client, from, calls } = clientReturning({ data: [], error: null })
    await fetchIssuerTemplates(client, 'co1')
    expect(from).toHaveBeenCalledWith('invoice_templates')
    expect(calls).toEqual([
      ['select', 'id, variant, version'],
      ['eq', 'company_id', 'co1'],
      ['eq', 'draft', false],
      ['order', 'version', { ascending: false }],
    ])
  })

  it('keeps the highest version of each style, in style order', async () => {
    const { client } = clientReturning({
      data: [
        { id: 't5', variant: 'modern', version: 3 },
        { id: 't4', variant: 'classic', version: 2 },
        { id: 't3', variant: 'modern', version: 2 },
        { id: 't1', variant: 'classic', version: 1 },
      ],
      error: null,
    })
    await expect(fetchIssuerTemplates(client, 'co1')).resolves.toEqual([
      { id: 't4', variant: 'classic', version: 2 },
      { id: 't5', variant: 'modern', version: 3 },
    ])
  })

  it('throws the database message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'permission denied' } })
    await expect(fetchIssuerTemplates(client, 'co1')).rejects.toThrow('permission denied')
  })
})
```

Create `src/features/invoices/api/fetchBillingDetails.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { CompanyBillingDetails } from '@/types/db'
import { throwIfError } from '@/features/invoices/utils/rpcError'

/** A company's billing details (address, invoice email, GST rate), or null when it has none. */
export async function fetchBillingDetails(
  client: AppSupabaseClient,
  companyId: string,
): Promise<CompanyBillingDetails | null> {
  const { data, error } = await client
    .from('company_billing_details')
    .select('*')
    .eq('company_id', companyId)
    .maybeSingle()
  throwIfError(error)
  return data
}
```

Create `src/features/invoices/api/fetchBillingDetails.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchBillingDetails } from '@/features/invoices/api/fetchBillingDetails'

function clientReturning(result: { data: unknown; error: unknown }) {
  const eq = vi.fn(() => ({ maybeSingle: () => Promise.resolve(result) }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return { client: { from } as unknown as AppSupabaseClient, from, select, eq }
}

describe('fetchBillingDetails', () => {
  it("reads the company's billing details row", async () => {
    const row = { company_id: 'co1', gst_percent: 5, invoice_email: 'pay@tidy.example' }
    const { client, from, select, eq } = clientReturning({ data: row, error: null })
    await expect(fetchBillingDetails(client, 'co1')).resolves.toEqual(row)
    expect(from).toHaveBeenCalledWith('company_billing_details')
    expect(select).toHaveBeenCalledWith('*')
    expect(eq).toHaveBeenCalledWith('company_id', 'co1')
  })

  it('gives null when the company has no billing details', async () => {
    const { client } = clientReturning({ data: null, error: null })
    await expect(fetchBillingDetails(client, 'co1')).resolves.toBeNull()
  })

  it('throws the database message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'permission denied' } })
    await expect(fetchBillingDetails(client, 'co1')).rejects.toThrow('permission denied')
  })
})
```

Create `src/features/invoices/utils/invoiceVariants.ts` with exactly this content:

```ts
// Template styles (invoice_templates.variant, 0018). The four seeded styles have fixed labels and
// order; any other variant an Admin adds is shown after them, its name written in title case.
const KNOWN_VARIANTS: readonly { variant: string; label: string }[] = [
  { variant: 'classic', label: 'Classic' },
  { variant: 'modern', label: 'Modern' },
  { variant: 'two-tone', label: 'Two-Tone' },
  { variant: 'bold-header', label: 'Bold Header' },
]

/** The label of a style, for example "Two-Tone" for `two-tone`. */
export function variantLabel(variant: string): string {
  const known = KNOWN_VARIANTS.find((entry) => entry.variant === variant)
  if (known) return known.label
  return variant
    .split(/[-_\s]+/)
    .filter((word) => word !== '')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

/** Sorts styles: the four seeded ones first in their fixed order, then the rest by name. */
export function compareVariants(a: string, b: string): number {
  const rank = (variant: string) => {
    const index = KNOWN_VARIANTS.findIndex((entry) => entry.variant === variant)
    return index === -1 ? KNOWN_VARIANTS.length : index
  }
  return rank(a) - rank(b) || a.localeCompare(b)
}
```

Create `src/features/invoices/utils/invoiceVariants.test.ts` with exactly this content:

```ts
import { describe, expect, it } from 'vitest'
import { compareVariants, variantLabel } from '@/features/invoices/utils/invoiceVariants'

describe('invoiceVariants', () => {
  it('labels the four seeded styles', () => {
    expect(['classic', 'modern', 'two-tone', 'bold-header'].map(variantLabel)).toEqual([
      'Classic',
      'Modern',
      'Two-Tone',
      'Bold Header',
    ])
  })

  it('labels any other style in title case', () => {
    expect(variantLabel('night_sky')).toBe('Night Sky')
  })

  it('sorts the seeded styles first, then the rest by name', () => {
    expect(['zebra', 'bold-header', 'apple', 'classic', 'two-tone'].sort(compareVariants)).toEqual([
      'classic',
      'two-tone',
      'bold-header',
      'apple',
      'zebra',
    ])
  })
})
```

Create `src/features/invoices/utils/invoiceForm.ts` with exactly this content:

```ts
// The Create and Edit invoice form: its values, its defaults, and how they become the render-invoice
// draft and the save_invoice input. Pure: no database calls, and no money is computed here.
import dayjs, { type Dayjs } from 'dayjs'
import type { InvoiceLineInput, RenderDraft } from '@/features/invoices/api/renderInvoice'
import type { SaveInvoiceInput } from '@/features/invoices/api/saveInvoice'
import { toIsoDate } from '@/features/invoices/utils/invoiceFormat'

/** The company that issues invoices unless the user picks another one (found by name). */
export const DEFAULT_ISSUER_NAME = 'The Tidy Team'

export interface InvoiceLineValues {
  description?: string
  quantity?: number | null
  unit_price?: number | null
}

export interface InvoiceFormValues {
  issued_by_company_id?: string
  /** Who is billed: one of the clients, or a company. */
  bill_to_kind: 'client' | 'company'
  client_id?: string
  bill_to_company_id?: string
  /** The template style (invoice_templates.variant). */
  variant?: string
  invoice_date?: Dayjs
  due_date?: Dayjs | null
  notes?: string
  lines?: InvoiceLineValues[]
}

/** A new invoice: billed to a client, dated today, with one empty line of quantity 1. */
export function newInvoiceValues(): InvoiceFormValues {
  return {
    bill_to_kind: 'client',
    invoice_date: dayjs(),
    due_date: null,
    lines: [{ description: '', quantity: 1, unit_price: null }],
  }
}

/** A line the database will accept: a description, a quantity above 0 and a price of 0 or more. */
function completeLine(line: InvoiceLineValues | undefined): InvoiceLineInput | null {
  const description = line?.description?.trim() ?? ''
  const quantity = line?.quantity
  const unitPrice = line?.unit_price
  if (description === '' || quantity == null || quantity <= 0) return null
  if (unitPrice == null || unitPrice < 0) return null
  return { description, quantity, unit_price: unitPrice }
}

function billTo(values: InvoiceFormValues) {
  return values.bill_to_kind === 'client'
    ? { client_id: values.client_id ?? null, bill_to_company_id: null }
    : { client_id: null, bill_to_company_id: values.bill_to_company_id ?? null }
}

function trimmedOrNull(text: string | undefined): string | null {
  const trimmed = text?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

/**
 * The draft the live preview sends to render-invoice, or null while the form cannot be previewed
 * yet (no issuer, no bill-to, no style, no date or no complete line). Incomplete lines are left out
 * of the preview; Save checks every line.
 */
export function toDraft(values: InvoiceFormValues | undefined): RenderDraft | null {
  if (!values?.issued_by_company_id || !values.variant || !values.invoice_date) return null
  const who = billTo(values)
  if (!who.client_id && !who.bill_to_company_id) return null
  const lines = (values.lines ?? []).flatMap((line) => {
    const complete = completeLine(line)
    return complete ? [complete] : []
  })
  if (lines.length === 0) return null
  return {
    issued_by_company_id: values.issued_by_company_id,
    ...who,
    variant: values.variant,
    invoice_date: toIsoDate(values.invoice_date),
    due_date: values.due_date ? toIsoDate(values.due_date) : null,
    notes: trimmedOrNull(values.notes),
    lines,
  }
}

/**
 * The save_invoice input for validated form values. `templateId` is the current template of the
 * chosen style; `invoiceId` and `expectedUpdatedAt` are null for a new invoice.
 */
export function toSaveInput(
  values: InvoiceFormValues,
  target: { invoiceId: string | null; expectedUpdatedAt: string | null; templateId: string },
): SaveInvoiceInput {
  const who = billTo(values)
  return {
    invoiceId: target.invoiceId,
    expectedUpdatedAt: target.expectedUpdatedAt,
    issuedByCompanyId: values.issued_by_company_id ?? '',
    clientId: who.client_id,
    billToCompanyId: who.bill_to_company_id,
    templateId: target.templateId,
    invoiceDate: values.invoice_date ? toIsoDate(values.invoice_date) : '',
    dueDate: values.due_date ? toIsoDate(values.due_date) : null,
    notes: trimmedOrNull(values.notes),
    lines: (values.lines ?? []).map((line) => ({
      description: line.description?.trim() ?? '',
      quantity: line.quantity ?? 0,
      unit_price: line.unit_price ?? 0,
    })),
  }
}
```

Create `src/features/invoices/utils/invoiceForm.test.ts` with exactly this content:

```ts
import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import {
  newInvoiceValues,
  toDraft,
  toSaveInput,
  type InvoiceFormValues,
} from '@/features/invoices/utils/invoiceForm'

const filled: InvoiceFormValues = {
  issued_by_company_id: 'co1',
  bill_to_kind: 'client',
  client_id: 'c1',
  bill_to_company_id: 'co2',
  variant: 'modern',
  invoice_date: dayjs('2026-12-09'),
  due_date: dayjs('2026-12-23'),
  notes: '  Thanks!  ',
  lines: [
    { description: ' Deep clean ', quantity: 2, unit_price: 100 },
    { description: '', quantity: 1, unit_price: 5 },
  ],
}

describe('newInvoiceValues', () => {
  it('bills a client, is dated today and has one empty line', () => {
    const values = newInvoiceValues()
    expect(values.bill_to_kind).toBe('client')
    expect(values.invoice_date?.isSame(dayjs(), 'day')).toBe(true)
    expect(values.lines).toEqual([{ description: '', quantity: 1, unit_price: null }])
  })
})

describe('toDraft', () => {
  it('builds the draft from the complete lines, billing only the chosen kind', () => {
    expect(toDraft(filled)).toEqual({
      issued_by_company_id: 'co1',
      client_id: 'c1',
      bill_to_company_id: null,
      variant: 'modern',
      invoice_date: '2026-12-09',
      due_date: '2026-12-23',
      notes: 'Thanks!',
      lines: [{ description: 'Deep clean', quantity: 2, unit_price: 100 }],
    })
  })

  it('bills the company when the kind is company', () => {
    expect(toDraft({ ...filled, bill_to_kind: 'company' })).toMatchObject({
      client_id: null,
      bill_to_company_id: 'co2',
    })
  })

  it('is null until the form can be previewed', () => {
    expect(toDraft(undefined)).toBeNull()
    expect(toDraft({ ...filled, issued_by_company_id: undefined })).toBeNull()
    expect(toDraft({ ...filled, client_id: undefined })).toBeNull()
    expect(toDraft({ ...filled, variant: undefined })).toBeNull()
    expect(
      toDraft({ ...filled, lines: [{ description: 'x', quantity: 0, unit_price: 1 }] }),
    ).toBeNull()
    expect(
      toDraft({ ...filled, lines: [{ description: 'x', quantity: 1, unit_price: null }] }),
    ).toBeNull()
  })
})

describe('toSaveInput', () => {
  it('sends every line, the dates as YYYY-MM-DD and the target invoice', () => {
    expect(
      toSaveInput(filled, {
        invoiceId: 'i1',
        expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
        templateId: 't2',
      }),
    ).toEqual({
      invoiceId: 'i1',
      expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
      issuedByCompanyId: 'co1',
      clientId: 'c1',
      billToCompanyId: null,
      templateId: 't2',
      invoiceDate: '2026-12-09',
      dueDate: '2026-12-23',
      notes: 'Thanks!',
      lines: [
        { description: 'Deep clean', quantity: 2, unit_price: 100 },
        { description: '', quantity: 1, unit_price: 5 },
      ],
    })
  })

  it('sends no due date and no notes when they are empty', () => {
    const input = toSaveInput(
      { ...filled, due_date: null, notes: '   ' },
      { invoiceId: null, expectedUpdatedAt: null, templateId: 't1' },
    )
    expect(input).toMatchObject({ invoiceId: null, dueDate: null, notes: null })
  })
})
```

Create `src/features/invoices/utils/printInvoiceHtml.ts` with exactly this content:

```ts
/**
 * Opens the browser's print dialog for an invoice page (render-invoice HTML), so the user can print
 * it or pick "Save as PDF". The page goes into a hidden iframe that is sandboxed without
 * `allow-scripts`, so nothing in it runs. It needs `allow-same-origin` as well: without it the
 * frame is cross-origin and the browser refuses `contentWindow.print()` (SecurityError).
 * While the dialog is open the app's title is the invoice's own `<title>` (its number), which
 * browsers use as the PDF file name. Resolves once `print()` returns; a cancelled dialog cannot
 * be told apart from a printed one. The frame is removed after printing.
 */
export function printInvoiceHtml(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe')
    frame.setAttribute('sandbox', 'allow-modals allow-same-origin')
    frame.setAttribute('aria-hidden', 'true')
    frame.tabIndex = -1
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
    frame.addEventListener(
      'load',
      () => {
        const view = frame.contentWindow
        if (!view) {
          frame.remove()
          reject(new Error('The invoice could not be opened for printing'))
          return
        }
        const appTitle = document.title
        const invoiceTitle = frame.contentDocument?.title.trim() ?? ''
        if (invoiceTitle !== '') document.title = invoiceTitle
        view.addEventListener(
          'afterprint',
          () => {
            frame.remove()
          },
          { once: true },
        )
        try {
          view.print()
          resolve()
        } catch (error) {
          frame.remove()
          reject(error instanceof Error ? error : new Error('The invoice could not be printed'))
        } finally {
          document.title = appTitle
        }
      },
      { once: true },
    )
    frame.srcdoc = html
    document.body.appendChild(frame)
  })
}
```

Create `src/features/invoices/utils/printInvoiceHtml.test.ts` with exactly this content:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest'
import { printInvoiceHtml } from '@/features/invoices/utils/printInvoiceHtml'

/**
 * jsdom loads an iframe as soon as it is added and has no print dialog, so the frame's window and
 * document are replaced by stand-ins: `print` is the given function, the title the invoice number.
 */
function stubFrame(print: () => void) {
  const view = Object.assign(new EventTarget(), { print })
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue(
    view as unknown as Window,
  )
  vi.spyOn(HTMLIFrameElement.prototype, 'contentDocument', 'get').mockReturnValue({
    title: 'TT-20261209-01',
  } as Document)
  return view
}

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
  document.title = ''
})

describe('printInvoiceHtml', () => {
  it('prints the page in a hidden frame sandboxed without scripts, named after the invoice', async () => {
    document.title = 'Invoices | Dispatch'
    let titleWhilePrinting = ''
    const print = vi.fn(() => {
      titleWhilePrinting = document.title
    })
    const view = stubFrame(print)
    await printInvoiceHtml('<title>TT-20261209-01</title><p>Invoice</p>')
    const frame = document.querySelector('iframe')
    expect(frame?.getAttribute('sandbox')).toBe('allow-modals allow-same-origin')
    expect(frame?.srcdoc).toBe('<title>TT-20261209-01</title><p>Invoice</p>')
    expect(print).toHaveBeenCalledTimes(1)
    expect(titleWhilePrinting).toBe('TT-20261209-01')
    expect(document.title).toBe('Invoices | Dispatch')
    view.dispatchEvent(new Event('afterprint'))
    expect(document.querySelector('iframe')).toBeNull()
  })

  it('removes the frame and rejects when the browser refuses to print', async () => {
    stubFrame(() => {
      throw new Error('Printing is blocked')
    })
    await expect(printInvoiceHtml('<p>Invoice</p>')).rejects.toThrow('Printing is blocked')
    expect(document.querySelector('iframe')).toBeNull()
  })
})
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/api src/features/invoices/utils
pnpm typecheck
```

**Expect:** `Test Files  15 passed (15)` and `Tests  46 passed (46)`, nothing failed. typecheck prints no error. **If typecheck fails on `save_invoice`, `issue_invoice`, `invoice_templates.variant` or `company_billing_details`, stop and report:** the generated types do not match the T3C-B73 contract.

### Step 3. Hooks: preview, templates, billing details, debounce

Create `src/features/invoices/hooks/useDebouncedValue.ts` with exactly this content:

```ts
import { useEffect, useState } from 'react'

/** `value`, once it has stopped changing for `delayMs`. The first value is returned at once. */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value)
    }, delayMs)
    return () => {
      clearTimeout(timer)
    }
  }, [value, delayMs])
  return debounced
}
```

Create `src/features/invoices/hooks/useDebouncedValue.test.tsx` with exactly this content:

```tsx
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from '@/features/invoices/hooks/useDebouncedValue'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useDebouncedValue', () => {
  it('returns the first value at once and a new one only after the delay', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 400), {
      initialProps: { value: 'a' },
    })
    expect(result.current).toBe('a')
    rerender({ value: 'ab' })
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(result.current).toBe('a')
    rerender({ value: 'abc' })
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(result.current).toBe('a')
    act(() => {
      vi.advanceTimersByTime(100)
    })
    expect(result.current).toBe('abc')
  })
})
```

Create `src/features/invoices/hooks/useRenderedInvoice.ts` with exactly this content:

```ts
import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query'
import { renderInvoice, type RenderBody } from '@/features/invoices/api/renderInvoice'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/**
 * The invoice as HTML from render-invoice: a saved one (`{ invoice_id }`) or the live preview of a
 * draft (`{ draft }`). Nothing is asked while `body` is null. The last page stays on screen while
 * the next one loads, and a refusal is not retried (its message is shown instead).
 */
export function useRenderedInvoice(body: RenderBody | null) {
  return useQuery({
    queryKey: invoiceKeys.render(body),
    queryFn: body ? () => renderInvoice(supabase, body) : skipToken,
    placeholderData: keepPreviousData,
    retry: false,
  })
}
```

Create `src/features/invoices/hooks/useRenderedInvoice.test.tsx` with exactly this content:

```tsx
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRenderedInvoice } from '@/features/invoices/hooks/useRenderedInvoice'

const renderInvoice = vi.fn()

vi.mock('@/features/invoices/api/renderInvoice', () => ({
  renderInvoice: (...args: unknown[]) => renderInvoice(...args) as unknown,
}))
// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useRenderedInvoice', () => {
  it('renders the invoice for the body', async () => {
    renderInvoice.mockResolvedValue('<p>invoice</p>')
    const { result } = renderHook(() => useRenderedInvoice({ invoice_id: 'i1' }), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toBe('<p>invoice</p>')
    })
    expect(renderInvoice).toHaveBeenCalledWith({}, { invoice_id: 'i1' })
  })

  it('asks nothing while there is no body', () => {
    const { result } = renderHook(() => useRenderedInvoice(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(renderInvoice).not.toHaveBeenCalled()
  })

  it('gives the error at once, without retrying', async () => {
    renderInvoice.mockRejectedValue(new Error('No GST rate'))
    const { result } = renderHook(() => useRenderedInvoice({ invoice_id: 'i1' }), { wrapper })
    await waitFor(() => {
      expect(result.current.error?.message).toBe('No GST rate')
    })
    expect(renderInvoice).toHaveBeenCalledTimes(1)
  })
})
```

Create `src/features/invoices/hooks/useIssuerTemplates.ts` with exactly this content:

```ts
import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchIssuerTemplates } from '@/features/invoices/api/fetchIssuerTemplates'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/** The styles the issuing company can use. Nothing is asked until a company is chosen. */
export function useIssuerTemplates(companyId: string | undefined) {
  return useQuery({
    queryKey: invoiceKeys.templates(companyId ?? ''),
    queryFn: companyId ? () => fetchIssuerTemplates(supabase, companyId) : skipToken,
  })
}
```

Create `src/features/invoices/hooks/useIssuerTemplates.test.tsx` with exactly this content:

```tsx
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useIssuerTemplates } from '@/features/invoices/hooks/useIssuerTemplates'

const fetchIssuerTemplates = vi.fn()

vi.mock('@/features/invoices/api/fetchIssuerTemplates', () => ({
  fetchIssuerTemplates: (...args: unknown[]) => fetchIssuerTemplates(...args) as unknown,
}))
// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useIssuerTemplates', () => {
  it("loads the company's styles", async () => {
    const templates = [{ id: 't1', variant: 'classic', version: 1 }]
    fetchIssuerTemplates.mockResolvedValue(templates)
    const { result } = renderHook(() => useIssuerTemplates('co1'), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toEqual(templates)
    })
    expect(fetchIssuerTemplates).toHaveBeenCalledWith({}, 'co1')
  })

  it('asks nothing until a company is chosen', () => {
    const { result } = renderHook(() => useIssuerTemplates(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchIssuerTemplates).not.toHaveBeenCalled()
  })
})
```

Create `src/features/invoices/hooks/useBillingDetails.ts` with exactly this content:

```ts
import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchBillingDetails } from '@/features/invoices/api/fetchBillingDetails'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/** The issuing company's billing details. Nothing is asked until a company is chosen. */
export function useBillingDetails(companyId: string | undefined) {
  return useQuery({
    queryKey: invoiceKeys.billing(companyId ?? ''),
    queryFn: companyId ? () => fetchBillingDetails(supabase, companyId) : skipToken,
  })
}
```

Create `src/features/invoices/hooks/useBillingDetails.test.tsx` with exactly this content:

```tsx
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useBillingDetails } from '@/features/invoices/hooks/useBillingDetails'

const fetchBillingDetails = vi.fn()

vi.mock('@/features/invoices/api/fetchBillingDetails', () => ({
  fetchBillingDetails: (...args: unknown[]) => fetchBillingDetails(...args) as unknown,
}))
// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useBillingDetails', () => {
  it("loads the company's billing details", async () => {
    fetchBillingDetails.mockResolvedValue({ company_id: 'co1', gst_percent: 5 })
    const { result } = renderHook(() => useBillingDetails('co1'), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toEqual({ company_id: 'co1', gst_percent: 5 })
    })
    expect(fetchBillingDetails).toHaveBeenCalledWith({}, 'co1')
  })

  it('asks nothing until a company is chosen', () => {
    const { result } = renderHook(() => useBillingDetails(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchBillingDetails).not.toHaveBeenCalled()
  })
})
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/hooks
```

**Expect:** `Test Files  7 passed (7)` and `Tests  14 passed (14)`, nothing failed.

### Step 4. The preview frame and the invoice form

Create `src/features/invoices/components/InvoiceFrame.tsx` with exactly this content:

```tsx
import { Alert, Empty, Spin } from 'antd'

interface Props {
  /** The page render-invoice returned; undefined while there is none yet. */
  html: string | undefined
  /** The frame's accessible name, for example "Invoice preview". */
  title: string
  loading: boolean
  error: Error | null
  /** Shown when there is no page and nothing is loading. */
  emptyText: string
}

/**
 * An invoice page shown as the template made it, in an iframe sandboxed without `allow-scripts`
 * or `allow-same-origin` (0018): the template HTML is Admin input, so nothing in it runs and it
 * cannot reach the app. A4-sized; the last page stays visible while the next one loads.
 */
export function InvoiceFrame({ html, title, loading, error, emptyText }: Props) {
  return (
    <div>
      {error ? (
        <Alert type="error" showIcon message={error.message} style={{ marginBottom: 12 }} />
      ) : null}
      <Spin spinning={loading}>
        {html === undefined ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />
        ) : (
          <iframe
            title={title}
            sandbox="allow-modals"
            srcDoc={html}
            style={{
              display: 'block',
              width: '100%',
              height: 1123,
              border: '1px solid rgba(0, 0, 0, 0.15)',
              borderRadius: 8,
              background: '#fff',
            }}
          />
        )}
      </Spin>
    </div>
  )
}
```

Create `src/features/invoices/components/InvoiceFrame.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { InvoiceFrame } from '@/features/invoices/components/InvoiceFrame'

describe('InvoiceFrame', () => {
  it('shows the page in an iframe that may not run scripts', () => {
    render(
      <InvoiceFrame
        html="<p>Invoice</p>"
        title="Invoice preview"
        loading={false}
        error={null}
        emptyText="Nothing yet"
      />,
    )
    const frame = screen.getByTitle('Invoice preview')
    expect(frame).toHaveAttribute('sandbox', 'allow-modals')
    expect(frame).toHaveAttribute('srcdoc', '<p>Invoice</p>')
  })

  it('says why there is no page yet', () => {
    render(
      <InvoiceFrame
        html={undefined}
        title="Invoice preview"
        loading={false}
        error={null}
        emptyText="Pick who is billed"
      />,
    )
    expect(screen.getByText('Pick who is billed')).toBeInTheDocument()
    expect(screen.queryByTitle('Invoice preview')).toBeNull()
  })

  it("shows the function's message above the last page", () => {
    render(
      <InvoiceFrame
        html="<p>Invoice</p>"
        title="Invoice preview"
        loading={false}
        error={new Error('The issuing company has no GST rate set')}
        emptyText="Nothing yet"
      />,
    )
    expect(screen.getByText('The issuing company has no GST rate set')).toBeInTheDocument()
    expect(screen.getByTitle('Invoice preview')).toBeInTheDocument()
  })
})
```

Create `src/features/invoices/components/InvoiceForm.tsx` with exactly this content:

```tsx
import { MinusCircleOutlined, PlusOutlined, PrinterOutlined } from '@ant-design/icons'
import { useSelect } from '@refinedev/antd'
import { useList, useWarnAboutChange } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  App,
  Button,
  Col,
  DatePicker,
  Descriptions,
  Flex,
  Form,
  Input,
  InputNumber,
  Radio,
  Row,
  Select,
  Space,
  Typography,
} from 'antd'
import type { Dayjs } from 'dayjs'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { issueInvoice } from '@/features/invoices/api/issueInvoice'
import { renderInvoice, type RenderDraft } from '@/features/invoices/api/renderInvoice'
import { saveInvoice } from '@/features/invoices/api/saveInvoice'
import { InvoiceFrame } from '@/features/invoices/components/InvoiceFrame'
import { useBillingDetails } from '@/features/invoices/hooks/useBillingDetails'
import { useDebouncedValue } from '@/features/invoices/hooks/useDebouncedValue'
import { useIssuerTemplates } from '@/features/invoices/hooks/useIssuerTemplates'
import { useRenderedInvoice } from '@/features/invoices/hooks/useRenderedInvoice'
import {
  DEFAULT_ISSUER_NAME,
  toDraft,
  toSaveInput,
  type InvoiceFormValues,
  type InvoiceLineValues,
} from '@/features/invoices/utils/invoiceForm'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { variantLabel } from '@/features/invoices/utils/invoiceVariants'
import { printInvoiceHtml } from '@/features/invoices/utils/printInvoiceHtml'
import { errorMessage } from '@/features/invoices/utils/rpcError'
import { billingAddressSummary } from '@/shared/company/billingAddress'
import { supabase } from '@/shared/supabase'
import type { Client, Company } from '@/types/db'

/** How long typing must pause before the preview is rendered again. */
const PREVIEW_DELAY_MS = 400

/** Shown after Save: the print dialog may have been cancelled, and nobody can tell. */
export const SAVED_AND_PRINTED =
  'Invoice saved. Use Print / Save as PDF on the invoice page to print it again.'

type SaveMode = 'draft' | 'issue'

interface Props {
  /** null for a new invoice. */
  invoiceId: string | null
  /** The draft's updated_at exactly as loaded (compare-and-set, 0019); null for a new invoice. */
  expectedUpdatedAt: string | null
  initialValues: InvoiceFormValues
}

// Form rules: each resolves when the value is fine and rejects with the message to show.
function check(ok: boolean, text: string): Promise<void> {
  return ok ? Promise.resolve() : Promise.reject(new Error(text))
}

function aboveZero(_rule: unknown, value: number | null | undefined) {
  return check(value == null || value > 0, 'Above 0')
}

function notNegative(_rule: unknown, value: number | null | undefined) {
  return check(value == null || value >= 0, '0 or more')
}

function atLeastOneLine(_rule: unknown, lines: InvoiceLineValues[] | undefined) {
  return check(lines !== undefined && lines.length > 0, 'Add at least one line')
}

/**
 * The invoice form of the Create and Edit pages. Left: who issues it (The Tidy Team by default)
 * and their billing details, who is billed (a client or a company), the style, the dates, the
 * lines and the notes. Right: the live preview, rendered by render-invoice from the form (the
 * browser computes no money). "Save as draft" saves; "Save" saves, sends (Draft to Sent) and
 * opens the print dialog. Leaving with unsaved changes asks first.
 */
export function InvoiceForm({ invoiceId, expectedUpdatedAt, initialValues }: Props) {
  const [form] = Form.useForm<InvoiceFormValues>()
  const { message } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { warnWhen, setWarnWhen } = useWarnAboutChange()
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState<SaveMode | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [leaveTo, setLeaveTo] = useState<string | null>(null)

  // Undefined on the first render, before the form is connected.
  const values = Form.useWatch((all: InvoiceFormValues) => all, form) as
    InvoiceFormValues | undefined
  const issuerId = values?.issued_by_company_id ?? initialValues.issued_by_company_id
  const billToKind = values?.bill_to_kind ?? initialValues.bill_to_kind

  const { result: companyResult } = useList<Company>({
    resource: 'companies',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
  })
  const companies = companyResult.data
  const issuerOptions = companies.map((company) => ({ value: company.id, label: company.name }))
  // A company never bills itself (invoices_bill_to_not_issuer).
  const billToCompanyOptions = issuerOptions.filter((option) => option.value !== issuerId)
  const { selectProps: clientSelectProps } = useSelect<Client>({
    resource: 'clients',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'name', order: 'asc' }],
    defaultValue: initialValues.client_id,
    onSearch: (text) => [{ field: 'name', operator: 'contains', value: text }],
  })

  const templates = useIssuerTemplates(issuerId)
  const billing = useBillingDetails(issuerId)

  // A new invoice is issued by The Tidy Team unless the user picks another company.
  const defaultIssuerId = companies.find((company) => company.name === DEFAULT_ISSUER_NAME)?.id
  useEffect(() => {
    if (defaultIssuerId && !form.getFieldValue('issued_by_company_id')) {
      form.setFieldValue('issued_by_company_id', defaultIssuerId)
    }
  }, [form, defaultIssuerId])

  // A style the issuer has no template for is replaced by the issuer's first style.
  useEffect(() => {
    const available = templates.data
    if (!available) return
    const current: unknown = form.getFieldValue('variant')
    if (!available.some((template) => template.variant === current)) {
      form.setFieldValue('variant', available[0]?.variant)
    }
  }, [form, templates.data])

  // The preview follows the form, once typing pauses.
  const draftKey = JSON.stringify(toDraft(values))
  const debouncedKey = useDebouncedValue(draftKey, PREVIEW_DELAY_MS)
  const previewBody = useMemo(() => {
    const draft = JSON.parse(debouncedKey) as RenderDraft | null
    return draft ? { draft } : null
  }, [debouncedKey])
  const preview = useRenderedInvoice(previewBody)

  // Leaving the page with unsaved changes asks first (Refine's UnsavedChangesNotifier in App.tsx).
  useEffect(() => {
    setWarnWhen(dirty)
  }, [dirty, setWarnWhen])
  // After a save, leave only once the warning is off, or the notifier would ask.
  useEffect(() => {
    if (leaveTo !== null && !warnWhen) void navigate(leaveTo)
  }, [leaveTo, warnWhen, navigate])

  const details = billing.data
  const missing = [
    details?.gst_percent == null ? 'a GST rate' : null,
    details?.invoice_email?.trim() ? null : 'an invoice email',
  ].filter((part) => part !== null)
  const noTemplates = templates.data?.length === 0
  const blocked =
    !issuerId ||
    billing.data === undefined ||
    missing.length > 0 ||
    templates.data === undefined ||
    noTemplates

  // Marks every invoice query stale without reloading the ones on this page: the Edit page must
  // not see its draft turn Sent before the form leaves. The next page loads fresh data.
  const leave = async (path: string) => {
    await queryClient.invalidateQueries({ queryKey: invoiceKeys.all, refetchType: 'none' })
    setLeaveTo(path)
  }

  const save = async (mode: SaveMode) => {
    try {
      await form.validateFields()
    } catch {
      return
    }
    const all = form.getFieldsValue(true) as InvoiceFormValues
    const template = templates.data?.find((row) => row.variant === all.variant)
    if (!template) return
    setSaving(mode)
    setSaveError(null)
    let savedId: string
    try {
      savedId = await saveInvoice(
        supabase,
        toSaveInput(all, { invoiceId, expectedUpdatedAt, templateId: template.id }),
      )
    } catch (error) {
      setSaveError(errorMessage(error, 'The invoice could not be saved'))
      setSaving(null)
      return
    }
    setDirty(false)
    if (mode === 'draft') {
      void message.success('Draft saved')
      await leave('/invoices')
      return
    }
    try {
      await issueInvoice(supabase, savedId)
    } catch (error) {
      void message.error(errorMessage(error, 'The invoice was saved as a draft but not sent'))
      await leave(`/invoices/show/${savedId}`)
      return
    }
    try {
      await printInvoiceHtml(await renderInvoice(supabase, { invoice_id: savedId }))
      void message.success(SAVED_AND_PRINTED)
    } catch (error) {
      void message.error(
        `Invoice saved and sent, but it could not be printed: ${errorMessage(error, 'unknown error')}. Use Print / Save as PDF on the invoice page.`,
      )
    }
    await leave(`/invoices/show/${savedId}`)
  }

  return (
    <Row gutter={[24, 24]}>
      <Col xs={24} xl={11}>
        <Form<InvoiceFormValues>
          form={form}
          layout="vertical"
          initialValues={initialValues}
          onValuesChange={() => {
            setDirty(true)
          }}
        >
          <Form.Item
            name="issued_by_company_id"
            label="Issued by"
            rules={[{ required: true, message: 'Pick the issuing company' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              options={issuerOptions}
              onChange={(companyId: string) => {
                if (form.getFieldValue('bill_to_company_id') === companyId) {
                  form.setFieldValue('bill_to_company_id', undefined)
                }
              }}
            />
          </Form.Item>
          {details ? (
            <Descriptions size="small" column={1} style={{ marginBottom: 16 }}>
              <Descriptions.Item label="Address">
                {billingAddressSummary(details) ?? 'Not set'}
              </Descriptions.Item>
              <Descriptions.Item label="Invoice email">
                {details.invoice_email ?? 'Not set'}
              </Descriptions.Item>
              <Descriptions.Item label="GST rate">
                {details.gst_percent == null ? 'Not set' : `${String(details.gst_percent)}%`}
              </Descriptions.Item>
            </Descriptions>
          ) : null}
          {issuerId && billing.isSuccess && missing.length > 0 ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message={`The issuing company needs ${missing.join(' and ')} before an invoice can be saved.`}
              description="Add them on the company's page (Companies, Edit)."
            />
          ) : null}

          <Form.Item name="bill_to_kind" label="Bill to">
            <Radio.Group
              optionType="button"
              options={[
                { value: 'client', label: 'Client' },
                { value: 'company', label: 'Company' },
              ]}
            />
          </Form.Item>
          {billToKind === 'client' ? (
            <Form.Item
              name="client_id"
              label="Client"
              rules={[{ required: true, message: 'Pick who is billed' }]}
            >
              <Select {...clientSelectProps} showSearch placeholder="Search clients" />
            </Form.Item>
          ) : (
            <Form.Item
              name="bill_to_company_id"
              label="Company"
              rules={[{ required: true, message: 'Pick who is billed' }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="Pick a company"
                options={billToCompanyOptions}
              />
            </Form.Item>
          )}

          <Form.Item
            name="variant"
            label="Style"
            rules={[{ required: true, message: 'Pick a style' }]}
          >
            <Select
              loading={templates.isLoading}
              options={(templates.data ?? []).map((template) => ({
                value: template.variant,
                label: variantLabel(template.variant),
              }))}
            />
          </Form.Item>
          {noTemplates ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message="The issuing company has no approved invoice template."
            />
          ) : null}

          <Flex gap={16} wrap>
            <Form.Item
              name="invoice_date"
              label="Invoice date"
              rules={[{ required: true, message: 'Pick the invoice date' }]}
            >
              <DatePicker allowClear={false} />
            </Form.Item>
            <Form.Item
              name="due_date"
              label="Due date"
              dependencies={['invoice_date']}
              rules={[
                ({ getFieldValue }) => ({
                  validator: (_rule, due: Dayjs | null | undefined) => {
                    const invoiceDate = getFieldValue('invoice_date') as Dayjs | undefined
                    return check(
                      !due || !invoiceDate || !due.isBefore(invoiceDate, 'day'),
                      'On or after the invoice date',
                    )
                  },
                }),
              ]}
            >
              <DatePicker />
            </Form.Item>
          </Flex>

          <Typography.Text strong>Lines</Typography.Text>
          <Form.List name="lines" rules={[{ validator: atLeastOneLine }]}>
            {(fields, { add, remove }, { errors }) => (
              <div style={{ marginTop: 8 }}>
                {fields.map((field, index) => (
                  <Flex key={field.key} gap={8} align="start">
                    <Form.Item
                      name={[field.name, 'description']}
                      rules={[{ required: true, whitespace: true, message: 'Describe the line' }]}
                      style={{ flex: 1 }}
                    >
                      <Input
                        aria-label={`Line ${String(index + 1)} description`}
                        placeholder="Description"
                        maxLength={500}
                      />
                    </Form.Item>
                    <Form.Item
                      name={[field.name, 'quantity']}
                      rules={[{ required: true, message: 'Quantity' }, { validator: aboveZero }]}
                    >
                      <InputNumber
                        aria-label={`Line ${String(index + 1)} quantity`}
                        placeholder="Qty"
                        min={0}
                        step={1}
                        style={{ width: 90 }}
                      />
                    </Form.Item>
                    <Form.Item
                      name={[field.name, 'unit_price']}
                      rules={[{ required: true, message: 'Price' }, { validator: notNegative }]}
                    >
                      <InputNumber
                        aria-label={`Line ${String(index + 1)} unit price`}
                        placeholder="Unit price"
                        prefix="$"
                        min={0}
                        step={0.01}
                        precision={2}
                        style={{ width: 130 }}
                      />
                    </Form.Item>
                    <Button
                      type="text"
                      aria-label={`Remove line ${String(index + 1)}`}
                      icon={<MinusCircleOutlined />}
                      onClick={() => {
                        remove(field.name)
                      }}
                    />
                  </Flex>
                ))}
                <Form.Item>
                  <Button
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={() => {
                      add({ description: '', quantity: 1, unit_price: null })
                    }}
                  >
                    Add line
                  </Button>
                  <Form.ErrorList errors={errors} />
                </Form.Item>
              </div>
            )}
          </Form.List>

          <Form.Item name="notes" label="Notes">
            <Input.TextArea rows={3} maxLength={2000} placeholder="Shown on the invoice" />
          </Form.Item>

          {saveError ? (
            <Alert type="error" showIcon message={saveError} style={{ marginBottom: 16 }} />
          ) : null}
          <Space wrap>
            <Button
              disabled={blocked || saving !== null}
              loading={saving === 'draft'}
              onClick={() => void save('draft')}
            >
              Save as draft
            </Button>
            <Button
              type="primary"
              icon={<PrinterOutlined />}
              disabled={blocked || saving !== null}
              loading={saving === 'issue'}
              onClick={() => void save('issue')}
            >
              Save
            </Button>
          </Space>
          <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
            Save sends the invoice (it can no longer be edited) and opens the print dialog, where
            you can pick Save as PDF.
          </Typography.Paragraph>
        </Form>
      </Col>
      <Col xs={24} xl={13}>
        <Typography.Title level={5} style={{ marginTop: 0 }}>
          Preview
        </Typography.Title>
        <InvoiceFrame
          title="Invoice preview"
          html={preview.data}
          loading={preview.isFetching}
          error={preview.error}
          emptyText="Pick who is billed and fill in a line to see the invoice."
        />
      </Col>
    </Row>
  )
}
```

Create `src/features/invoices/components/InvoiceForm.test.tsx` with exactly this content:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InvoiceForm, SAVED_AND_PRINTED } from '@/features/invoices/components/InvoiceForm'
import { newInvoiceValues, type InvoiceFormValues } from '@/features/invoices/utils/invoiceForm'
import { RpcError } from '@/features/invoices/utils/rpcError'

// These tests type through a whole form, which takes longer than the 5s default under load.
vi.setConfig({ testTimeout: 20_000 })

const {
  navigate,
  setWarnWhen,
  invalidateQueries,
  saveInvoice,
  issueInvoice,
  renderInvoice,
  printInvoiceHtml,
  useRenderedInvoice,
  messageSuccess,
  messageError,
} = vi.hoisted(() => ({
  navigate: vi.fn(),
  setWarnWhen: vi.fn(),
  invalidateQueries: vi.fn(),
  saveInvoice: vi.fn(),
  issueInvoice: vi.fn(),
  renderInvoice: vi.fn(),
  printInvoiceHtml: vi.fn(),
  useRenderedInvoice: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

// What the issuer's billing details and templates hooks return, set per test.
const loaded = vi.hoisted(() => {
  const state: { billing: unknown; templates: unknown } = {
    billing: undefined,
    templates: undefined,
  }
  return state
})

const TIDY = 'co-tidy'
const HOME_CARE = 'co-home'

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/invoices/api/saveInvoice', () => ({ saveInvoice }))
vi.mock('@/features/invoices/api/issueInvoice', () => ({ issueInvoice }))
vi.mock('@/features/invoices/api/renderInvoice', () => ({ renderInvoice }))
vi.mock('@/features/invoices/utils/printInvoiceHtml', () => ({ printInvoiceHtml }))
// The preview is asked for at once, so a test sees the draft without waiting for the pause.
vi.mock('@/features/invoices/hooks/useDebouncedValue', () => ({
  useDebouncedValue: (value: unknown) => value,
}))
vi.mock('@/features/invoices/hooks/useRenderedInvoice', () => ({
  useRenderedInvoice: (body: unknown) => useRenderedInvoice(body) as unknown,
}))
vi.mock('@/features/invoices/hooks/useBillingDetails', () => ({
  useBillingDetails: () => ({ data: loaded.billing, isSuccess: loaded.billing !== undefined }),
}))
vi.mock('@/features/invoices/hooks/useIssuerTemplates', () => ({
  useIssuerTemplates: () => ({ data: loaded.templates, isLoading: false }),
}))
vi.mock('@refinedev/core', () => ({
  useList: () => ({
    result: {
      data: [
        { id: HOME_CARE, name: 'Total Home Care' },
        { id: TIDY, name: 'The Tidy Team' },
      ],
    },
  }),
  useWarnAboutChange: () => ({ warnWhen: false, setWarnWhen }),
}))
vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({
    selectProps: {
      options: [
        { value: 'c1', label: 'Ellen Park' },
        { value: 'c2', label: 'Xavier Ashby' },
      ],
    },
  }),
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries }),
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))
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

const TIDY_BILLING = {
  company_id: TIDY,
  address_line_1: '100 Sample Avenue NW',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0A1',
  country_code: 'CA',
  gst_percent: 5,
  invoice_email: 'billing@tidyteam.example',
}

const TEMPLATES = [
  { id: 't-classic', variant: 'classic', version: 1 },
  { id: 't-modern', variant: 'modern', version: 2 },
]

function renderForm(
  props: Partial<{
    invoiceId: string | null
    expectedUpdatedAt: string | null
    initialValues: InvoiceFormValues
  }> = {},
) {
  return render(
    <InvoiceForm
      invoiceId={props.invoiceId ?? null}
      expectedUpdatedAt={props.expectedUpdatedAt ?? null}
      initialValues={props.initialValues ?? newInvoiceValues()}
    />,
  )
}

/** Picks a client and fills the first line, the least a new invoice needs. */
async function fillMinimum() {
  await userEvent.click(screen.getByRole('combobox', { name: 'Client' }))
  await userEvent.click(await screen.findByTitle('Ellen Park'))
  await userEvent.type(screen.getByLabelText('Line 1 description'), 'Deep clean')
  await userEvent.type(screen.getByLabelText('Line 1 unit price'), '120')
}

beforeEach(() => {
  loaded.billing = TIDY_BILLING
  loaded.templates = TEMPLATES
  useRenderedInvoice.mockReturnValue({ data: undefined, isFetching: false, error: null })
  saveInvoice.mockResolvedValue('i-new')
  issueInvoice.mockResolvedValue(undefined)
  renderInvoice.mockResolvedValue('<title>TT-20261209-01</title>')
  printInvoiceHtml.mockResolvedValue(undefined)
})

describe('InvoiceForm', () => {
  it('is issued by The Tidy Team by default and shows its billing details and GST rate', async () => {
    renderForm()
    expect(await screen.findByText('The Tidy Team')).toBeInTheDocument()
    expect(screen.getByText('100 Sample Avenue NW, Edmonton, AB T5J 0A1, CA')).toBeInTheDocument()
    expect(screen.getByText('billing@tidyteam.example')).toBeInTheDocument()
    expect(screen.getByText('5%')).toBeInTheDocument()
    expect(await screen.findByText('Classic')).toBeInTheDocument()
  })

  it('warns and blocks saving when the issuer has no GST rate or invoice email', () => {
    loaded.billing = { ...TIDY_BILLING, gst_percent: null, invoice_email: null }
    renderForm()
    expect(
      screen.getByText(
        'The issuing company needs a GST rate and an invoice email before an invoice can be saved.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^printer Save$/ })).toBeDisabled()
  })

  it('warns and blocks saving when the issuer has no approved template', () => {
    loaded.templates = []
    renderForm()
    expect(
      screen.getByText('The issuing company has no approved invoice template.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeDisabled()
  })

  it('previews the form as a draft once a client and a complete line are filled', async () => {
    renderForm()
    await fillMinimum()
    await waitFor(() => {
      expect(useRenderedInvoice).toHaveBeenLastCalledWith({
        draft: {
          issued_by_company_id: TIDY,
          client_id: 'c1',
          bill_to_company_id: null,
          variant: 'classic',
          invoice_date: dayjs().format('YYYY-MM-DD'),
          due_date: null,
          notes: null,
          lines: [{ description: 'Deep clean', quantity: 1, unit_price: 120 }],
        },
      })
    })
  })

  it('shows the preview page and its error message', () => {
    useRenderedInvoice.mockReturnValue({
      data: '<p>Invoice</p>',
      isFetching: false,
      error: new Error('The issuing company has no GST rate set'),
    })
    renderForm()
    expect(screen.getByTitle('Invoice preview')).toHaveAttribute('srcdoc', '<p>Invoice</p>')
    expect(screen.getByText('The issuing company has no GST rate set')).toBeInTheDocument()
  })

  it('asks before leaving once something is typed', async () => {
    renderForm()
    expect(setWarnWhen).toHaveBeenLastCalledWith(false)
    await userEvent.type(screen.getByLabelText('Notes'), 'Gate code 1234')
    expect(setWarnWhen).toHaveBeenLastCalledWith(true)
  })

  it('checks the form inline and saves nothing while it is incomplete', async () => {
    renderForm()
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    expect(await screen.findByText('Pick who is billed')).toBeInTheDocument()
    expect(await screen.findByText('Describe the line')).toBeInTheDocument()
    expect(await screen.findByText('Price')).toBeInTheDocument()
    expect(saveInvoice).not.toHaveBeenCalled()
  })

  it('needs at least one line', async () => {
    renderForm()
    await userEvent.click(screen.getByRole('button', { name: 'Remove line 1' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    expect(await screen.findByText('Add at least one line')).toBeInTheDocument()
  })

  it('saves a draft with the current template of the style and goes to the list', async () => {
    renderForm()
    await fillMinimum()
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/invoices')
    })
    expect(saveInvoice).toHaveBeenCalledWith(
      {},
      {
        invoiceId: null,
        expectedUpdatedAt: null,
        issuedByCompanyId: TIDY,
        clientId: 'c1',
        billToCompanyId: null,
        templateId: 't-classic',
        invoiceDate: dayjs().format('YYYY-MM-DD'),
        dueDate: null,
        notes: null,
        lines: [{ description: 'Deep clean', quantity: 1, unit_price: 120 }],
      },
    )
    expect(issueInvoice).not.toHaveBeenCalled()
    expect(printInvoiceHtml).not.toHaveBeenCalled()
    expect(messageSuccess).toHaveBeenCalledWith('Draft saved')
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['invoices'], refetchType: 'none' })
  })

  it('bills a company other than the issuer', async () => {
    renderForm()
    await userEvent.click(screen.getByText('Company'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Company' }))
    await userEvent.click(await screen.findByTitle('Total Home Care'))
    // The issuer is not offered: a company never bills itself.
    expect(document.querySelector('.ant-select-item-option[title="The Tidy Team"]')).toBeNull()
    await userEvent.type(screen.getByLabelText('Line 1 description'), 'Subcontract')
    await userEvent.type(screen.getByLabelText('Line 1 unit price'), '50')
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => {
      expect(saveInvoice).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ clientId: null, billToCompanyId: HOME_CARE }),
      )
    })
  })

  it('saves, sends and prints the saved invoice, then opens its page', async () => {
    renderForm()
    await fillMinimum()
    await userEvent.click(screen.getByRole('button', { name: /^printer Save$/ }))
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/invoices/show/i-new')
    })
    expect(issueInvoice).toHaveBeenCalledWith({}, 'i-new')
    expect(renderInvoice).toHaveBeenCalledWith({}, { invoice_id: 'i-new' })
    expect(printInvoiceHtml).toHaveBeenCalledWith('<title>TT-20261209-01</title>')
    expect(messageSuccess).toHaveBeenCalledWith(SAVED_AND_PRINTED)
  })

  it('keeps the invoice saved and opens its page when it cannot be sent', async () => {
    issueInvoice.mockRejectedValue(new RpcError('An invoice needs at least one line', '22023'))
    renderForm()
    await fillMinimum()
    await userEvent.click(screen.getByRole('button', { name: /^printer Save$/ }))
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/invoices/show/i-new')
    })
    expect(messageError).toHaveBeenCalledWith('An invoice needs at least one line')
    expect(printInvoiceHtml).not.toHaveBeenCalled()
  })

  it('shows a refused save in the form and stays on the page', async () => {
    saveInvoice.mockRejectedValue(
      new RpcError('That invoice was changed by someone else. Reload and try again.', '40001'),
    )
    renderForm()
    await fillMinimum()
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    expect(
      await screen.findByText('That invoice was changed by someone else. Reload and try again.'),
    ).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })
})
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/components
```

**Expect:** `Test Files  5 passed (5)` and `Tests  32 passed (32)`, nothing failed.

### Step 5. The Create page and its route

Create `src/features/invoices/pages/InvoiceCreate.tsx` with exactly this content:

```tsx
import { Create } from '@refinedev/antd'
import { useState } from 'react'
import { InvoiceForm } from '@/features/invoices/components/InvoiceForm'
import { newInvoiceValues } from '@/features/invoices/utils/invoiceForm'

/** A new invoice. The form has its own Save as draft and Save buttons, so the page has none. */
export function InvoiceCreate() {
  // Made once, so "today" does not change while the page is open.
  const [initialValues] = useState(newInvoiceValues)
  return (
    <Create title="Create invoice" footerButtons={() => null}>
      <InvoiceForm invoiceId={null} expectedUpdatedAt={null} initialValues={initialValues} />
    </Create>
  )
}
```

Create `src/features/invoices/pages/InvoiceCreate.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { InvoiceCreate } from '@/features/invoices/pages/InvoiceCreate'
import type { InvoiceFormValues } from '@/features/invoices/utils/invoiceForm'

const formProps = vi.fn()

vi.mock('@refinedev/antd', () => ({
  Create: ({ title, children }: { title: string; children: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}))
// The form reaches the Supabase client; this test only checks what the page gives it.
vi.mock('@/features/invoices/components/InvoiceForm', () => ({
  InvoiceForm: (props: unknown) => {
    formProps(props)
    return <div>invoice form</div>
  },
}))

describe('InvoiceCreate', () => {
  it('opens the form for a new invoice, billed to a client and dated today', () => {
    render(<InvoiceCreate />)
    expect(screen.getByRole('heading', { name: 'Create invoice' })).toBeInTheDocument()
    const props = formProps.mock.lastCall?.[0] as {
      invoiceId: string | null
      expectedUpdatedAt: string | null
      initialValues: InvoiceFormValues
    }
    expect(props.invoiceId).toBeNull()
    expect(props.expectedUpdatedAt).toBeNull()
    expect(props.initialValues.bill_to_kind).toBe('client')
    expect(props.initialValues.lines).toHaveLength(1)
  })
})
```

In `src/features/invoices/routes.tsx`, find:

```text
import { FileTextOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { InvoiceList } from '@/features/invoices/pages/InvoiceList'
```

Replace with:

```text
import { FileTextOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { InvoiceCreate } from '@/features/invoices/pages/InvoiceCreate'
import { InvoiceList } from '@/features/invoices/pages/InvoiceList'
```

In `src/features/invoices/routes.tsx`, find:

```text
      <Route index element={<InvoiceList />} />
```

Replace with:

```text
      <Route index element={<InvoiceList />} />
      {/* Only an Admin or Super Admin may create an invoice; anyone else goes back to the list. */}
      <Route
        path="create"
        element={
          <CanAccess
            resource="invoices"
            action="create"
            fallback={<Navigate to="/invoices" replace />}
          >
            <InvoiceCreate />
          </CanAccess>
        }
      />
```

In `src/features/invoices/routes.test.tsx`, find:

```text
vi.mock('@/features/invoices/pages/InvoiceList', () => ({
  InvoiceList: () => <h1>Invoices list</h1>,
}))
```

Replace with:

```text
vi.mock('@/features/invoices/pages/InvoiceList', () => ({
  InvoiceList: () => <h1>Invoices list</h1>,
}))
vi.mock('@/features/invoices/pages/InvoiceCreate', () => ({
  InvoiceCreate: () => <h1>Create invoice form</h1>,
}))
```

In `src/features/invoices/routes.test.tsx`, find:

```text
  it('opens the list to everyone', () => {
```

Replace with:

```text
  it('shows the create form to someone who may create invoices', () => {
    access.allowed = true
    renderAt('/invoices/create')
    expect(access.calls).toContainEqual({ resource: 'invoices', action: 'create' })
    expect(screen.getByRole('heading', { name: 'Create invoice form' })).toBeInTheDocument()
  })

  it('sends someone who may not create invoices back to the list', () => {
    access.allowed = false
    renderAt('/invoices/create')
    expect(screen.queryByRole('heading', { name: 'Create invoice form' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
  })

  it('opens the list to everyone', () => {
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/pages src/features/invoices/routes.test.tsx
```

**Expect:** `Test Files  3 passed (3)` and `Tests  14 passed (14)`, nothing failed.

### Step 6. Documentation

In `AGENTS.md`, find:

```text
    company/                   CompanyTag, the company pill
```

Replace with:

```text
    company/                   CompanyTag, the company pill, and billingAddressSummary (the one-line billing address)
```

This line is the one T3C-B73 wrote (Facts 6). **If it is not in the file, stop and report.**

In `docs/architecture/0018-Invoice-Templates.md`, find:

```text
- The HTML is trusted Admin input. Whatever renders it (the preview iframe, the print) must sandbox it: the app shows it in an `iframe` with `sandbox="allow-modals"` and no `allow-scripts`.
```

Replace with:

```text
- The HTML is trusted Admin input. Whatever renders it must sandbox it, and never with `allow-scripts`: the app shows it in an `iframe` with `sandbox="allow-modals"`, and prints it from a hidden `iframe` with `sandbox="allow-modals allow-same-origin"` (T3C-F75). Without `allow-same-origin` the browser refuses the app's `contentWindow.print()` call (SecurityError); without `allow-scripts` nothing in the page runs, so the two flags together cannot reach the app.
```

**Gate:**

```bash
pnpm exec prettier --check AGENTS.md docs/architecture/0018-Invoice-Templates.md
grep -c "allow-modals allow-same-origin" docs/architecture/0018-Invoice-Templates.md
```

**Expect:** `All matched files use Prettier code style!` and `1`.

### Step 7. Final gates and a look in the browser

**Gate:**

```bash
pnpm lint
pnpm typecheck
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm exec prettier --check src/features/invoices src/shared/company src/features/companies AGENTS.md
```

**Expect:** lint: `0 errors` and only the 1 warning of Facts 8; typecheck: no output after `tsc -b`; vitest: `Test Files  178 passed (178)` and `Tests  813 passed (813)`, nothing failed. prettier: `All matched files use Prettier code style!`.

Then with the local stack (`pnpm db:start`, `supabase functions serve` as in T3C-B73, and `pnpm dev`), signed in as `admin@example.com`:

- Invoices, Create: Issued by is The Tidy Team with its address, invoice email and GST rate (`10%` in the seed); Style lists the seeded styles (four once T3C-F79 is merged).
- Pick a client, type a line: the preview appears within about half a second, with "Invoice #" as the number and the totals the database computed.
- Pick Maids in Pink as the issuer (no invoice email and no GST rate in the seed): the warning names both and both buttons are disabled. Pick The Tidy Team again.
- Click a sidebar link after typing: the browser asks before leaving. Cancel.
- "Save as draft": "Draft saved", the list shows the draft with a number like `TT-20261209-01`.
- Create another and click "Save": the print dialog opens with the invoice (its real number), "Save as PDF" proposes a file named after the number. Cancel it: the message shows and `/invoices/show/<id>` opens; the list shows it Sent.
- Signed in as `user@example.com`, open `/invoices/create`: the list opens instead.

**Expect:** all of the above (the View page itself arrives with T3C-F78). Note in the PR which browsers name the PDF after the invoice number (checked: none yet). Any other difference: stop and report.

## Rollback

No database or data change. Before merging: `git switch main && git branch -D feat/T3C-F75-Create-Invoice`. After merging: `git revert -m 1 <merge commit>` (it also moves `billingAddressSummary` back).

## Conventional commits

Branch `feat/T3C-F75-Create-Invoice`. PR title: `feat(web): create invoices with a live preview and print to PDF`. Stage the files named, never `git add -A`. Each commit ends with the footer `Refs: T3C-F75` and the `Co-Authored-By` line.

1. `refactor(web): move the billing address summary to shared`: the two `git mv` paths and `src/features/companies/pages/CompanyList.tsx` (and the test's new import).
2. `feat(web): add invoice save, issue, render and template data access`: the five `api/*.ts` files and `utils/invoiceVariants.ts`, `utils/invoiceForm.ts`, `utils/printInvoiceHtml.ts`.
3. `test(web): cover invoice data access and the form and print helpers`: their eight tests.
4. `feat(web): add invoice preview, template and billing hooks`: the four `hooks/*.ts` files.
5. `test(web): cover the invoice preview, template and billing hooks`: their four tests.
6. `feat(web): add the invoice form with a live preview and print`: `components/InvoiceFrame.tsx`, `components/InvoiceForm.tsx`.
7. `test(web): cover the invoice form and the preview frame`: their two tests.
8. `feat(web): add the Create invoice page`: `pages/InvoiceCreate.tsx`, `routes.tsx`.
9. `test(web): cover the Create invoice page and its route`: `pages/InvoiceCreate.test.tsx`, `routes.test.tsx`.
10. `docs(agents): record the print frame sandbox and shared address helper`: `AGENTS.md`, `docs/architecture/0018-Invoice-Templates.md`.
11. `docs(plans): add the T3C-F75 create invoice plan`: `.claude/plans/T3C-F75-Create-Invoice.md`.
