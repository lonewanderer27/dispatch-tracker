# T3C-F74 Invoices list: search, filter, sort and mark invoices paid

> **For the implementer.** Follow the steps in order. Run every gate and compare with "Expect". If the code does not match a Fact, or a gate does not match its Expect, **stop and report**; do not fix it yourself. Do not `git add -A`, commit or push unless asked. Every file below is given in full and every edit as an exact find and replace: copy them byte for byte. The code was run when this plan was written (lint, typecheck, vitest and prettier, see Facts); it was not run against a database or in a browser, so the manual check in the last step is its first real run. This plan needs T3C-B73 merged (its generated types and RPCs).

## User story

As an Admin, I want an Invoices page that lists every invoice with its number, date, who is billed, total and status, so that I can find an invoice, see what is unpaid, and record a payment.

## Acceptance criteria (QA)

**Sidebar and page**

1. The sidebar has an "Invoices" item (after Cleaning Jobs) that opens `/invoices`.
2. The table has the columns ID (the invoice number), Date, Client (the bill-to name with a "Client" or "Company" tag), Total (CAD, for example `$1,234.50`), Status (a coloured tag: Draft grey, Sent blue, Paid green, Void red) and Actions.
3. A "Create" button at the top right opens `/invoices/create` (the page arrives with T3C-F75). It is hidden for a User.
4. While the page loads the table shows a spinner. With no invoices it says "No invoices yet"; with a search or status filter that matches nothing it says "No invoices match these filters" and offers "Clear filters". A load error shows its message above the table.

**Search, filter, sort, page (all in the URL)**

5. The search box (number or bill-to name) applies on Enter and clears at once when emptied: `?q=...`.
6. The Status filter (Draft, Sent, Paid, Void, several allowed): `?status=<ids>`.
7. Voided invoices are hidden by default. The "Show voided" switch shows them, muted (faded row): `?void=1`.
8. Clicking the ID, Date, Client, Total or Status header sorts by it (`?sort=...&dir=...`); clearing the sort goes back to newest first. Page and page size: `?page=...&size=...`. Refresh, Back and a shared link keep all of these.

**Row actions (icon buttons with tooltips)**

9. Draft: View, Edit. Sent: View, Mark paid. Paid: View, Unmark paid. Void: View. (Void arrives with T3C-F77; View with T3C-F78; Edit with T3C-F76. Until those are merged, View and Edit open a page that does not exist yet and show an empty content area: that is expected.)
10. A User sees only View, in every status.
11. Mark paid opens a dialog: Paid on (date, today by default, required, a future day cannot be picked), Method (Bank transfer, Cheque, Cash, Card, Other; optional) and Reference (optional). "Mark paid" saves it, shows "Invoice <number> marked paid" and the row turns Paid.
12. Unmark paid asks "Unmark <number> as paid?" first; confirming puts it back to Sent ("Invoice <number> is Sent again").
13. If someone else changed the invoice meanwhile, the database message is shown, the dialog closes and the list reloads. Any other refusal shows its message (the Mark paid dialog stays open).

## Why

T3C-B73 gives the database the invoices, their numbers, totals, statuses and payment, and `get_invoices` for one page of the list. There is no screen yet. This plan adds the list, the first page of the invoices feature, and the folder layout the next four plans fill in.

## Facts (verified 2026-12-09)

1. Branch `main`, HEAD `1fde931`. `src/features/` has no `invoices` folder. T3C-B73 is not merged yet; this plan assumes it is (its "Interface the frontend plans rely on" section). Step 0 checks it.
2. `src/app/features.ts:9` is `import { dashboardFeature } from '@/features/dashboard/routes'`, and the list ends at lines 25 and 26 with `  cleaningJobsFeature,` and `  profileFeature,`. Its order is the sidebar order.
3. `src/app/providers/accessControlProvider.ts:11-22` is the set `ADMIN_WRITE_ONLY`, whose last entry is `  'cleaning_jobs',` (line 21) followed by `])`. A resource in it is readable by everyone and changeable only by an Admin or Super Admin. `src/app/providers/accessControlProvider.test.ts:35`, `:45` and `:55` each start `  it.each(['clients', 'contacts', 'cleaners', 'company_cleaners', 'cleaning_jobs'])(`.
4. `AGENTS.md:58` is `                               cleaning-types, clients, companies, dashboard,` (the feature list of the Layout section).
5. The closest pattern, an RPC-backed list with its state in the URL (0014), is the Clients list: `src/features/clients/pages/ClientList.tsx`, `hooks/useClientUrlQuery.ts`, `utils/clientUrlQuery.ts`, `utils/clientQuery.ts`, `utils/clientKeys.ts`, `api/fetchClients.ts`, `hooks/useClients.ts`. The URL helpers are `isUuid`, `readList`, `writeList` in `src/shared/url/urlParams.ts`.
6. `src/shared/color-motif/ColorMotifTag.tsx` shows a pill in one of the colour motifs; `default`, `blue`, `green` and `red` are motifs (`src/shared/color-motif/colorMotif.ts`).
7. The compare-and-set pattern of a list action is `src/features/cleaning-jobs/api/setCleaningJobStatus.ts` with `hooks/useSetCleaningJobStatus.ts` (0019). `src/features/cleaners/pages/CleanerList.tsx:20-21` uses `App.useApp()` for its confirm dialog because static `Modal.confirm` has no antd context.
8. `src/shared/supabase.ts` throws at import when the Supabase env is missing, so a test that reaches it mocks it (AGENTS.md).
9. On `main`, `pnpm lint` reports 0 errors and 1 warning: `src/features/cleaning-jobs/components/CleaningJobFilterBar.tsx:106` "Unused eslint-disable directive". It is not part of this plan.
10. How this plan was checked: every file below was written and run in an isolated copy of the repo with the T3C-B73 type changes applied by hand to `src/types/database.types.ts` (no database was touched). `pnpm lint`, `pnpm typecheck`, the vitest gates (with the Supabase env emptied) and `pnpm exec prettier --check` passed with exactly this code. It was not run against a database, Playwright or a browser.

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
- The list calls `get_invoices` through React Query (`useInvoices`), with its query in the URL through `useInvoiceUrlQuery`, exactly like the Clients list. It does not use Refine `useTable`, so the guard test `listsSyncWithLocation.test.ts` does not apply.
- URL params: `q` (search), `status` (comma-separated ids), `void=1`, `sort` (`date`, `number`, `client`, `total`, `status`), `dir` (`asc`, `desc`), `page`, `size` (10, 25, 50). Defaults (newest first, 10 a page, voided hidden) are not written.
- Row actions are one component, `InvoiceActions`, which the View page (T3C-F78) reuses with labels. Its buttons are antd `Button`s with `aria-label` and a `Tooltip`, navigating with `useNavigate`.
- Mark paid and Unmark paid use one generic hook, `useInvoiceMutation(run)`, which reloads every invoice query on success and on `40001`. Void (T3C-F77) reuses it.
- The Mark paid dialog and (in F77) the Void dialog are mounted only while open, so each opens with fresh values.
- The resource `invoices` joins `ADMIN_WRITE_ONLY`, so `useCan` and `CanAccess` answer "no" to a User for `create` and `edit`.
- The resource already declares `create`, `edit` and `show` routes, so Refine's Create button and the later plans' pages need no change here. Until F75, F76 and F78 add those routes, they open an empty content area.

## Out of scope

- The Create, Edit and View pages (T3C-F75, F76, F78) and the Void action (T3C-F77).
- Any database, seed or edge function change (T3C-B73, T3C-F79).
- A Playwright journey for invoices (the lean e2e suite stays as it is, 0012).
- A total or summary row, CSV export, filtering by date or company.

## Steps

### Step 0. Branch and baseline

```bash
git switch main && git pull --ff-only && git switch -c feat/T3C-F74-Invoices-List
grep -c '"get_invoices"' src/types/database.types.ts
ls src/features | grep -c invoices
```

**Expect:** the branch is created; `1` (T3C-B73 is merged and its types are generated); `0` (no invoices feature yet). **If the first count is `0`, stop and report:** T3C-B73 must be merged first.

### Step 1. Helpers: statuses, formats, the list query and its URL

Create `src/features/invoices/utils/invoiceStatus.ts` with exactly this content:

```ts
// The four invoice statuses: fixed ids from supabase/seeds/20_invoice_statuses.sql (see 0022).
export const DRAFT_STATUS_ID = '20000000-0000-0000-0000-000000000001'
export const SENT_STATUS_ID = '20000000-0000-0000-0000-000000000002'
export const PAID_STATUS_ID = '20000000-0000-0000-0000-000000000003'
export const VOID_STATUS_ID = '20000000-0000-0000-0000-000000000004'

export interface InvoiceStatus {
  id: string
  name: string
  /** A colour of src/shared/color-motif, for the status pill. */
  motif: string
}

/** The invoice an action works on: its id, its number (for messages) and the status on screen. */
export interface InvoiceRef {
  id: string
  invoice_number: string
  status_id: string
}

/** Every status, in life-cycle order (the order of the status filter). */
export const INVOICE_STATUSES: readonly InvoiceStatus[] = [
  { id: DRAFT_STATUS_ID, name: 'Draft', motif: 'default' },
  { id: SENT_STATUS_ID, name: 'Sent', motif: 'blue' },
  { id: PAID_STATUS_ID, name: 'Paid', motif: 'green' },
  { id: VOID_STATUS_ID, name: 'Void', motif: 'red' },
]

/** The status with this id, or undefined for an unknown id. */
export function invoiceStatus(id: string | null | undefined): InvoiceStatus | undefined {
  return INVOICE_STATUSES.find((status) => status.id === id)
}
```

Create `src/features/invoices/utils/invoiceStatus.test.ts` with exactly this content:

```ts
import { describe, expect, it } from 'vitest'
import {
  INVOICE_STATUSES,
  invoiceStatus,
  PAID_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'

describe('invoiceStatus', () => {
  it('lists Draft, Sent, Paid and Void in life-cycle order', () => {
    expect(INVOICE_STATUSES.map((status) => status.name)).toEqual(['Draft', 'Sent', 'Paid', 'Void'])
  })

  it('finds a status by id, with Paid green', () => {
    expect(invoiceStatus(PAID_STATUS_ID)).toEqual({
      id: PAID_STATUS_ID,
      name: 'Paid',
      motif: 'green',
    })
    expect(invoiceStatus(VOID_STATUS_ID)?.name).toBe('Void')
  })

  it('gives undefined for an unknown or missing id', () => {
    expect(invoiceStatus('nope')).toBeUndefined()
    expect(invoiceStatus(null)).toBeUndefined()
  })
})
```

Create `src/features/invoices/utils/invoiceFormat.ts` with exactly this content:

```ts
import dayjs, { type Dayjs } from 'dayjs'

const CAD = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })

/** An amount the database computed, in Canadian dollars, for example "$1,234.50". */
export function formatCad(amount: number): string {
  return CAD.format(amount)
}

/**
 * An invoice date (a plain `YYYY-MM-DD` date, no time zone) written out, for example "Dec 1, 2026".
 * A missing date gives "-".
 */
export function formatInvoiceDate(date: string | null | undefined): string {
  return date ? dayjs(date).format('MMM D, YYYY') : '-'
}

/** A picked day as the plain date the database stores, `YYYY-MM-DD`. */
export function toIsoDate(day: Dayjs): string {
  return day.format('YYYY-MM-DD')
}

/** True for a day after today: a paid date cannot be in the future. */
export function isAfterToday(day: Dayjs): boolean {
  return day.isAfter(dayjs(), 'day')
}
```

Create `src/features/invoices/utils/invoiceFormat.test.ts` with exactly this content:

```ts
import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import {
  formatCad,
  formatInvoiceDate,
  isAfterToday,
  toIsoDate,
} from '@/features/invoices/utils/invoiceFormat'

describe('invoiceFormat', () => {
  it('writes an amount in Canadian dollars', () => {
    expect(formatCad(1234.5)).toBe('$1,234.50')
    expect(formatCad(0)).toBe('$0.00')
  })

  it('writes a plain date without shifting it by a time zone', () => {
    expect(formatInvoiceDate('2026-12-01')).toBe('Dec 1, 2026')
    expect(formatInvoiceDate(null)).toBe('-')
  })

  it('turns a picked day into YYYY-MM-DD', () => {
    expect(toIsoDate(dayjs('2026-03-08T23:30:00'))).toBe('2026-03-08')
  })

  it('says whether a day is after today', () => {
    expect(isAfterToday(dayjs())).toBe(false)
    expect(isAfterToday(dayjs().subtract(1, 'day'))).toBe(false)
    expect(isAfterToday(dayjs().add(1, 'day'))).toBe(true)
  })
})
```

Create `src/features/invoices/utils/invoiceQuery.ts` with exactly this content:

```ts
// The Invoices list's query model (search, status filter, voided, sort, page). Pure data.
export type InvoiceSortKey = 'date' | 'number' | 'client' | 'total' | 'status'
export type InvoiceSortDirection = 'asc' | 'desc'

export interface InvoiceQuery {
  /** Words typed in the search box. Each word must match the invoice number or the bill-to name. */
  search: string
  /** Statuses the list is limited to. Empty means every status (Void only with `showVoid`). */
  statusIds: string[]
  /** Voided invoices are hidden unless this is on. */
  showVoid: boolean
  sortBy: InvoiceSortKey
  sortDir: InvoiceSortDirection
  page: number
  pageSize: number
}

export const INVOICE_SORT_KEYS: readonly InvoiceSortKey[] = [
  'date',
  'number',
  'client',
  'total',
  'status',
]

export const INVOICE_PAGE_SIZES: readonly number[] = [10, 25, 50]

export const DEFAULT_INVOICE_QUERY: InvoiceQuery = {
  search: '',
  statusIds: [],
  showVoid: false,
  sortBy: 'date',
  sortDir: 'desc',
  page: 1,
  pageSize: 10,
}
```

Create `src/features/invoices/utils/invoiceUrlQuery.ts` with exactly this content:

```ts
// Turns the Invoices query into URL search params and back (0014). Pure. A value equal to its
// default is not written, so the default list has a clean URL. A bad value falls back to its
// default; it never throws. Params: q, status, void=1, sort, dir, page, size.
import { isUuid, readList, writeList } from '@/shared/url/urlParams'
import {
  DEFAULT_INVOICE_QUERY,
  INVOICE_PAGE_SIZES,
  INVOICE_SORT_KEYS,
  type InvoiceQuery,
} from '@/features/invoices/utils/invoiceQuery'

function readPositiveInt(params: URLSearchParams, name: string): number | null {
  const raw = params.get(name)
  if (raw === null || !/^\d{1,6}$/.test(raw)) return null
  const value = Number(raw)
  return value >= 1 ? value : null
}

/** Reads a query from URL params. Anything missing or invalid becomes its default. */
export function parseInvoiceQuery(params: URLSearchParams): InvoiceQuery {
  const sortParam = params.get('sort')
  const dirParam = params.get('dir')
  const size = readPositiveInt(params, 'size')
  return {
    search: params.get('q') ?? '',
    statusIds: readList(params, 'status', isUuid),
    showVoid: params.get('void') === '1',
    sortBy: INVOICE_SORT_KEYS.find((key) => key === sortParam) ?? DEFAULT_INVOICE_QUERY.sortBy,
    sortDir: dirParam === 'asc' || dirParam === 'desc' ? dirParam : DEFAULT_INVOICE_QUERY.sortDir,
    page: readPositiveInt(params, 'page') ?? DEFAULT_INVOICE_QUERY.page,
    pageSize:
      size !== null && INVOICE_PAGE_SIZES.includes(size) ? size : DEFAULT_INVOICE_QUERY.pageSize,
  }
}

/** Writes a query as URL params. Defaults are left out; the order of params is fixed. */
export function serializeInvoiceQuery(query: InvoiceQuery): URLSearchParams {
  const params = new URLSearchParams()
  const search = query.search.trim()
  if (search !== '') params.set('q', search)
  writeList(params, 'status', query.statusIds)
  if (query.showVoid) params.set('void', '1')
  if (query.sortBy !== DEFAULT_INVOICE_QUERY.sortBy) params.set('sort', query.sortBy)
  if (query.sortDir !== DEFAULT_INVOICE_QUERY.sortDir) params.set('dir', query.sortDir)
  if (query.page !== DEFAULT_INVOICE_QUERY.page) params.set('page', String(query.page))
  if (query.pageSize !== DEFAULT_INVOICE_QUERY.pageSize) params.set('size', String(query.pageSize))
  return params
}
```

Create `src/features/invoices/utils/invoiceUrlQuery.test.ts` with exactly this content:

```ts
import { describe, expect, it } from 'vitest'
import { DEFAULT_INVOICE_QUERY } from '@/features/invoices/utils/invoiceQuery'
import { PAID_STATUS_ID, SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { parseInvoiceQuery, serializeInvoiceQuery } from '@/features/invoices/utils/invoiceUrlQuery'

describe('invoiceUrlQuery', () => {
  it('reads an empty URL as the default query and writes the default as an empty URL', () => {
    expect(parseInvoiceQuery(new URLSearchParams())).toEqual(DEFAULT_INVOICE_QUERY)
    expect(serializeInvoiceQuery(DEFAULT_INVOICE_QUERY).toString()).toBe('')
  })

  it('round-trips search, statuses, voided, sort and page', () => {
    const query = {
      search: 'TT-2026',
      statusIds: [SENT_STATUS_ID, PAID_STATUS_ID],
      showVoid: true,
      sortBy: 'total' as const,
      sortDir: 'asc' as const,
      page: 3,
      pageSize: 25,
    }
    const params = serializeInvoiceQuery(query)
    expect(params.toString()).toBe(
      `q=TT-2026&status=${SENT_STATUS_ID}%2C${PAID_STATUS_ID}&void=1&sort=total&dir=asc&page=3&size=25`,
    )
    expect(parseInvoiceQuery(params)).toEqual(query)
  })

  it('falls back to the default for bad values', () => {
    const query = parseInvoiceQuery(
      new URLSearchParams('status=nope&void=yes&sort=owner&dir=up&page=0&size=7'),
    )
    expect(query).toEqual(DEFAULT_INVOICE_QUERY)
  })
})
```

Create `src/features/invoices/utils/invoiceKeys.ts` with exactly this content:

```ts
import type { InvoiceQuery } from '@/features/invoices/utils/invoiceQuery'

/** Cached list pages stay fresh for 30 seconds, as on the Clients list. */
export const INVOICE_LIST_STALE_TIME_MS = 30_000

/**
 * React Query keys of the invoices feature. Every key starts with `invoiceKeys.all`, so a save, a
 * status change or a conflict invalidates `invoiceKeys.all` and every invoice screen reloads.
 */
export const invoiceKeys = {
  all: ['invoices'] as const,
  list: (query: InvoiceQuery) => [...invoiceKeys.all, 'list', query] as const,
  detail: (id: string) => [...invoiceKeys.all, 'detail', id] as const,
  render: (body: unknown) => [...invoiceKeys.all, 'render', body] as const,
  templates: (companyId: string) => [...invoiceKeys.all, 'templates', companyId] as const,
  billing: (companyId: string) => [...invoiceKeys.all, 'billing', companyId] as const,
}
```

Create `src/features/invoices/utils/rpcError.ts` with exactly this content:

```ts
/**
 * A database refusal with its SQLSTATE code (0019, 0022): `42501` no permission, `40001` the invoice
 * changed since it was loaded, `22023` invalid input. The message is written for the user.
 */
export class RpcError extends Error {
  readonly code: string | undefined

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'RpcError'
    this.code = code
  }
}

/** Throws the Supabase error as an RpcError, keeping its code. Does nothing when there is none. */
export function throwIfError(error: { message: string; code?: string } | null): void {
  if (error) throw new RpcError(error.message, error.code)
}

/** True when the invoice changed since it was loaded (40001): the screen must reload. */
export function isConflict(error: unknown): boolean {
  return error instanceof RpcError && error.code === '40001'
}

/** The message to show for any failure. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== '' ? error.message : fallback
}
```

Create `src/features/invoices/utils/rpcError.test.ts` with exactly this content:

```ts
import { describe, expect, it } from 'vitest'
import {
  errorMessage,
  isConflict,
  RpcError,
  throwIfError,
} from '@/features/invoices/utils/rpcError'

describe('rpcError', () => {
  it('throws the database message with its code', () => {
    expect(() => {
      throwIfError({ message: 'Reload and try again.', code: '40001' })
    }).toThrow(new RpcError('Reload and try again.', '40001'))
    expect(() => {
      throwIfError(null)
    }).not.toThrow()
  })

  it('tells a conflict from other refusals', () => {
    expect(isConflict(new RpcError('stale', '40001'))).toBe(true)
    expect(isConflict(new RpcError('no', '42501'))).toBe(false)
    expect(isConflict(new Error('stale'))).toBe(false)
  })

  it('gives the error message, or the fallback', () => {
    expect(errorMessage(new RpcError('No GST rate', '22023'), 'Failed')).toBe('No GST rate')
    expect(errorMessage('boom', 'Failed')).toBe('Failed')
  })
})
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/utils
```

**Expect:** `Test Files  4 passed (4)` and `Tests  13 passed (13)`, nothing failed.

### Step 2. Data access and hooks

Create `src/features/invoices/api/fetchInvoices.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'
import type { InvoiceQuery } from '@/features/invoices/utils/invoiceQuery'
import { throwIfError } from '@/features/invoices/utils/rpcError'

type InvoicePageRow = Database['public']['Functions']['get_invoices']['Returns'][number]

/**
 * One row of the Invoices list. The generated type says every column is always set; the due and
 * paid dates are optional, so they can be null.
 */
export type InvoiceListRow = Omit<InvoicePageRow, 'total_count' | 'due_date' | 'paid_on'> & {
  due_date: string | null
  paid_on: string | null
}

/** One page of the Invoices list, with the total of every match. */
export interface InvoicePage {
  rows: InvoiceListRow[]
  total: number
}

/** Calls get_invoices: one page of invoices, searched, filtered and sorted in the database. */
export async function fetchInvoices(
  client: AppSupabaseClient,
  query: InvoiceQuery,
): Promise<InvoicePage> {
  const { data, error } = await client.rpc('get_invoices', {
    p_search: query.search.trim() === '' ? undefined : query.search,
    p_status_ids: query.statusIds.length > 0 ? query.statusIds : undefined,
    p_include_void: query.showVoid,
    p_sort_by: query.sortBy,
    p_sort_dir: query.sortDir,
    p_page: query.page,
    p_page_size: query.pageSize,
  })
  throwIfError(error)
  const pageRows = data ?? []
  const rows: InvoiceListRow[] = pageRows.map((row) => ({
    id: row.id,
    invoice_number: row.invoice_number,
    invoice_date: row.invoice_date,
    due_date: row.due_date,
    bill_to_name: row.bill_to_name,
    bill_to_kind: row.bill_to_kind,
    issued_by_name: row.issued_by_name,
    total: row.total,
    status_id: row.status_id,
    status_name: row.status_name,
    paid_on: row.paid_on,
    updated_at: row.updated_at,
  }))
  return { rows, total: pageRows[0]?.total_count ?? 0 }
}
```

Create `src/features/invoices/api/fetchInvoices.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchInvoices } from '@/features/invoices/api/fetchInvoices'
import { DEFAULT_INVOICE_QUERY } from '@/features/invoices/utils/invoiceQuery'
import { SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'

const pageRow = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: null,
  bill_to_name: 'Total Home Care',
  bill_to_kind: 'company',
  issued_by_name: 'The Tidy Team',
  total: 239,
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
  paid_on: null,
  updated_at: '2026-12-01T10:00:00.123456+00:00',
  total_count: 42,
}

describe('fetchInvoices', () => {
  it('calls get_invoices with the default query: no search, no status, voided hidden', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) }
    const result = await fetchInvoices(
      client as unknown as AppSupabaseClient,
      DEFAULT_INVOICE_QUERY,
    )
    expect(client.rpc).toHaveBeenCalledWith('get_invoices', {
      p_search: undefined,
      p_status_ids: undefined,
      p_include_void: false,
      p_sort_by: 'date',
      p_sort_dir: 'desc',
      p_page: 1,
      p_page_size: 10,
    })
    expect(result).toEqual({ rows: [], total: 0 })
  })

  it('sends the search, statuses, voided, sort and page, and drops total_count from the rows', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [pageRow], error: null }) }
    const result = await fetchInvoices(client as unknown as AppSupabaseClient, {
      search: ' home ',
      statusIds: [SENT_STATUS_ID],
      showVoid: true,
      sortBy: 'total',
      sortDir: 'asc',
      page: 2,
      pageSize: 25,
    })
    expect(client.rpc).toHaveBeenCalledWith('get_invoices', {
      p_search: ' home ',
      p_status_ids: [SENT_STATUS_ID],
      p_include_void: true,
      p_sort_by: 'total',
      p_sort_dir: 'asc',
      p_page: 2,
      p_page_size: 25,
    })
    expect(result.total).toBe(42)
    expect(result.rows).toEqual([
      {
        id: 'i1',
        invoice_number: 'TT-20261201-01',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Total Home Care',
        bill_to_kind: 'company',
        issued_by_name: 'The Tidy Team',
        total: 239,
        status_id: SENT_STATUS_ID,
        status_name: 'Sent',
        paid_on: null,
        updated_at: '2026-12-01T10:00:00.123456+00:00',
      },
    ])
  })

  it('throws the database message when the call fails', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'invalid sort column: x' } }),
    }
    await expect(
      fetchInvoices(client as unknown as AppSupabaseClient, DEFAULT_INVOICE_QUERY),
    ).rejects.toThrow('invalid sort column: x')
  })
})
```

Create `src/features/invoices/api/markInvoicePaid.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

export interface MarkInvoicePaidInput {
  invoiceId: string
  /** The status the screen showed; the change is refused (40001) if it has moved on. */
  expectedStatusId: string
  /** `YYYY-MM-DD`, not in the future. */
  paidOn: string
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
  throwIfError(error)
}
```

Create `src/features/invoices/api/markInvoicePaid.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { markInvoicePaid } from '@/features/invoices/api/markInvoicePaid'
import { RpcError } from '@/features/invoices/utils/rpcError'

const input = {
  invoiceId: 'i1',
  expectedStatusId: 's2',
  paidOn: '2026-12-09',
  method: 'Cheque',
  reference: null,
}

describe('markInvoicePaid', () => {
  it('calls mark_invoice_paid with the status seen and the payment details', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await markInvoicePaid(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('mark_invoice_paid', {
      p_invoice_id: 'i1',
      p_expected_status_id: 's2',
      p_paid_on: '2026-12-09',
      p_payment_method: 'Cheque',
      p_payment_reference: undefined,
    })
  })

  it('throws the database message with its code', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'stale', code: '40001' } }),
    }
    await expect(markInvoicePaid(client as unknown as AppSupabaseClient, input)).rejects.toEqual(
      new RpcError('stale', '40001'),
    )
  })
})
```

Create `src/features/invoices/api/unmarkInvoicePaid.ts` with exactly this content:

```ts
import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

export interface UnmarkInvoicePaidInput {
  invoiceId: string
  /** The status the screen showed; the change is refused (40001) if it has moved on. */
  expectedStatusId: string
}

/** Calls unmark_invoice_paid (Paid back to Sent). Throws an RpcError with the message and code. */
export async function unmarkInvoicePaid(
  client: AppSupabaseClient,
  input: UnmarkInvoicePaidInput,
): Promise<void> {
  const { error } = await client.rpc('unmark_invoice_paid', {
    p_invoice_id: input.invoiceId,
    p_expected_status_id: input.expectedStatusId,
  })
  throwIfError(error)
}
```

Create `src/features/invoices/api/unmarkInvoicePaid.test.ts` with exactly this content:

```ts
import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { unmarkInvoicePaid } from '@/features/invoices/api/unmarkInvoicePaid'

describe('unmarkInvoicePaid', () => {
  it('calls unmark_invoice_paid with the status seen', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await unmarkInvoicePaid(client as unknown as AppSupabaseClient, {
      invoiceId: 'i1',
      expectedStatusId: 's3',
    })
    expect(client.rpc).toHaveBeenCalledWith('unmark_invoice_paid', {
      p_invoice_id: 'i1',
      p_expected_status_id: 's3',
    })
  })

  it('throws the database message', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'Only a paid invoice' } }),
    }
    await expect(
      unmarkInvoicePaid(client as unknown as AppSupabaseClient, {
        invoiceId: 'i1',
        expectedStatusId: 's2',
      }),
    ).rejects.toThrow('Only a paid invoice')
  })
})
```

Create `src/features/invoices/hooks/useInvoices.ts` with exactly this content:

```ts
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchInvoices } from '@/features/invoices/api/fetchInvoices'
import { INVOICE_LIST_STALE_TIME_MS, invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import type { InvoiceQuery } from '@/features/invoices/utils/invoiceQuery'
import { supabase } from '@/shared/supabase'

/** get_invoices for one query. Keeps the previous page on screen while the next one loads. */
export function useInvoices(query: InvoiceQuery) {
  return useQuery({
    queryKey: invoiceKeys.list(query),
    queryFn: () => fetchInvoices(supabase, query),
    staleTime: INVOICE_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  })
}
```

Create `src/features/invoices/hooks/useInvoices.test.tsx` with exactly this content:

```tsx
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useInvoices } from '@/features/invoices/hooks/useInvoices'
import { DEFAULT_INVOICE_QUERY } from '@/features/invoices/utils/invoiceQuery'

const fetchInvoices = vi.fn()

vi.mock('@/features/invoices/api/fetchInvoices', () => ({
  fetchInvoices: (...args: unknown[]) => fetchInvoices(...args) as unknown,
}))

// The hook imports the shared client; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: {} }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useInvoices', () => {
  it('loads the page for the query', async () => {
    fetchInvoices.mockResolvedValue({ rows: [], total: 0 })
    const { result } = renderHook(() => useInvoices(DEFAULT_INVOICE_QUERY), { wrapper })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(fetchInvoices).toHaveBeenCalledWith({}, DEFAULT_INVOICE_QUERY)
    expect(result.current.data).toEqual({ rows: [], total: 0 })
  })
})
```

Create `src/features/invoices/hooks/useInvoiceUrlQuery.ts` with exactly this content:

```ts
// The Invoices query kept in the URL (0014), so refresh, Back and shared links work.
// Same shape as useState: [query, setQuery]. Writes replace the whole query string.
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { InvoiceQuery } from '@/features/invoices/utils/invoiceQuery'
import { parseInvoiceQuery, serializeInvoiceQuery } from '@/features/invoices/utils/invoiceUrlQuery'

export function useInvoiceUrlQuery(): [InvoiceQuery, (next: InvoiceQuery) => void] {
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => parseInvoiceQuery(params), [params])
  const setQuery = useCallback(
    (next: InvoiceQuery) => {
      setParams(serializeInvoiceQuery(next))
    },
    [setParams],
  )
  return [query, setQuery]
}
```

Create `src/features/invoices/hooks/useInvoiceUrlQuery.test.tsx` with exactly this content:

```tsx
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { useInvoiceUrlQuery } from '@/features/invoices/hooks/useInvoiceUrlQuery'
import { DEFAULT_INVOICE_QUERY } from '@/features/invoices/utils/invoiceQuery'

function wrapperAt(url: string) {
  return ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  )
}

describe('useInvoiceUrlQuery', () => {
  it('reads the query from the URL', () => {
    const { result } = renderHook(() => useInvoiceUrlQuery(), {
      wrapper: wrapperAt('/invoices?q=tidy&void=1&page=2'),
    })
    expect(result.current[0]).toEqual({
      ...DEFAULT_INVOICE_QUERY,
      search: 'tidy',
      showVoid: true,
      page: 2,
    })
  })

  it('writes a new query to the URL', () => {
    const { result } = renderHook(() => [useInvoiceUrlQuery(), useLocation()] as const, {
      wrapper: wrapperAt('/invoices'),
    })
    act(() => {
      result.current[0][1]({ ...DEFAULT_INVOICE_QUERY, sortBy: 'number', sortDir: 'asc' })
    })
    expect(result.current[1].search).toBe('?sort=number&dir=asc')
  })
})
```

Create `src/features/invoices/hooks/useInvoiceMutation.ts` with exactly this content:

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { isConflict } from '@/features/invoices/utils/rpcError'
import { supabase, type AppSupabaseClient } from '@/shared/supabase'

/**
 * A status change of one invoice (mark paid, unmark paid, void) as a mutation. A success reloads
 * every invoice query. A conflict (40001: the invoice changed since the screen loaded it) reloads
 * them too, so the screen shows what the invoice is now; the caller shows the message.
 */
export function useInvoiceMutation<TInput>(
  run: (client: AppSupabaseClient, input: TInput) => Promise<void>,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: TInput) => run(supabase, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: invoiceKeys.all }),
    onError: async (error) => {
      if (isConflict(error)) await queryClient.invalidateQueries({ queryKey: invoiceKeys.all })
    },
  })
}
```

Create `src/features/invoices/hooks/useInvoiceMutation.test.tsx` with exactly this content:

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { act } from 'react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import { RpcError } from '@/features/invoices/utils/rpcError'

// The hook passes the shared client to the call; stub it so the test needs no Supabase env.
vi.mock('@/shared/supabase', () => ({ supabase: { stub: true } }))

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { wrapper, invalidate }
}

describe('useInvoiceMutation', () => {
  it('runs the call with the shared client and reloads every invoice query', async () => {
    const run = vi.fn().mockResolvedValue(undefined)
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useInvoiceMutation<{ id: string }>(run), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ id: 'i1' })
    })
    expect(run).toHaveBeenCalledWith({ stub: true }, { id: 'i1' })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['invoices'] })
  })

  it('reloads on a conflict, so the screen shows the invoice as it is now', async () => {
    const run = vi.fn().mockRejectedValue(new RpcError('stale', '40001'))
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useInvoiceMutation(run), { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync({})).rejects.toThrow('stale')
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['invoices'] })
  })

  it('does not reload on another refusal', async () => {
    const run = vi.fn().mockRejectedValue(new RpcError('no permission', '42501'))
    const { wrapper, invalidate } = setup()
    const { result } = renderHook(() => useInvoiceMutation(run), { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync({})).rejects.toThrow('no permission')
    })
    expect(invalidate).not.toHaveBeenCalled()
  })
})
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/api src/features/invoices/hooks
pnpm typecheck
```

**Expect:** `Test Files  6 passed (6)` and `Tests  13 passed (13)`, nothing failed. `pnpm typecheck` prints no error. **If typecheck fails on `get_invoices`, `mark_invoice_paid` or `unmark_invoice_paid`, stop and report:** the generated types do not match the T3C-B73 contract.

### Step 3. Status tag, bill-to name, Mark paid dialog and row actions

Create `src/features/invoices/components/InvoiceStatusTag.tsx` with exactly this content:

```tsx
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { invoiceStatus } from '@/features/invoices/utils/invoiceStatus'

interface Props {
  statusId: string
}

/** The invoice's status as a pill: Draft grey, Sent blue, Paid green, Void red. */
export function InvoiceStatusTag({ statusId }: Props) {
  const status = invoiceStatus(statusId)
  return <ColorMotifTag motif={status?.motif}>{status?.name ?? 'Unknown'}</ColorMotifTag>
}
```

Create `src/features/invoices/components/InvoiceStatusTag.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { InvoiceStatusTag } from '@/features/invoices/components/InvoiceStatusTag'
import { PAID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'

describe('InvoiceStatusTag', () => {
  it('shows the status name in its colour', () => {
    render(<InvoiceStatusTag statusId={PAID_STATUS_ID} />)
    expect(screen.getByText('Paid')).toHaveClass('ant-tag-green')
  })

  it('shows Unknown for an unknown status', () => {
    render(<InvoiceStatusTag statusId="nope" />)
    expect(screen.getByText('Unknown')).toBeInTheDocument()
  })
})
```

Create `src/features/invoices/components/BillToName.tsx` with exactly this content:

```tsx
import { Space, Tag } from 'antd'

interface Props {
  name: string | null | undefined
  /** Who is billed: an individual client or a (subcontractor) company. */
  kind: 'client' | 'company'
}

/** The bill-to name with a small tag saying whether it is a client or a company. */
export function BillToName({ name, kind }: Props) {
  return (
    <Space size={4}>
      <span>{name ?? '-'}</span>
      <Tag bordered={false}>{kind === 'client' ? 'Client' : 'Company'}</Tag>
    </Space>
  )
}
```

Create `src/features/invoices/components/MarkPaidModal.tsx` with exactly this content:

```tsx
import { App, DatePicker, Form, Input, Modal, Select } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { markInvoicePaid } from '@/features/invoices/api/markInvoicePaid'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import { isAfterToday, toIsoDate } from '@/features/invoices/utils/invoiceFormat'
import type { InvoiceRef } from '@/features/invoices/utils/invoiceStatus'
import { errorMessage, isConflict } from '@/features/invoices/utils/rpcError'

const PAYMENT_METHODS = ['Bank transfer', 'Cheque', 'Cash', 'Card', 'Other'].map((method) => ({
  value: method,
  label: method,
}))

interface Values {
  paid_on: Dayjs
  method?: string
  reference?: string
}

interface Props {
  invoice: InvoiceRef
  onClose: () => void
}

/**
 * Records the payment of a Sent invoice: the day it was paid (today by default, never in the
 * future), how, and an optional reference. Mounted only while it is open.
 */
export function MarkPaidModal({ invoice, onClose }: Props) {
  const { message } = App.useApp()
  const [form] = Form.useForm<Values>()
  const { mutateAsync, isPending } = useInvoiceMutation(markInvoicePaid)

  const onFinish = async (values: Values) => {
    try {
      await mutateAsync({
        invoiceId: invoice.id,
        expectedStatusId: invoice.status_id,
        paidOn: toIsoDate(values.paid_on),
        method: values.method ?? null,
        reference: values.reference?.trim() ? values.reference.trim() : null,
      })
      void message.success(`Invoice ${invoice.invoice_number} marked paid`)
      onClose()
    } catch (error) {
      void message.error(errorMessage(error, 'Could not mark the invoice paid'))
      // The invoice changed since it was loaded: the screen reloads, so this form is stale.
      if (isConflict(error)) onClose()
    }
  }

  return (
    <Modal
      open
      title={`Mark ${invoice.invoice_number} paid`}
      okText="Mark paid"
      confirmLoading={isPending}
      onOk={() => {
        form.submit()
      }}
      onCancel={onClose}
    >
      <Form<Values>
        form={form}
        layout="vertical"
        initialValues={{ paid_on: dayjs() }}
        onFinish={(values) => void onFinish(values)}
      >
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
      </Form>
    </Modal>
  )
}
```

Create `src/features/invoices/components/MarkPaidModal.test.tsx` with exactly this content:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MarkPaidModal } from '@/features/invoices/components/MarkPaidModal'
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

describe('MarkPaidModal', () => {
  it('marks the invoice paid today with the method and reference, then closes', async () => {
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    expect(screen.getByText('Mark TT-20261201-01 paid')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByTitle('Cheque'))
    await userEvent.type(screen.getByLabelText('Reference'), ' 1042 ')
    await userEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        invoiceId: 'i1',
        expectedStatusId: SENT_STATUS_ID,
        paidOn: dayjs().format('YYYY-MM-DD'),
        method: 'Cheque',
        reference: '1042',
      })
    })
    expect(messageSuccess).toHaveBeenCalledWith('Invoice TT-20261201-01 marked paid')
    expect(onClose).toHaveBeenCalled()
  })

  it('sends no method or reference when they are left empty', async () => {
    render(<MarkPaidModal invoice={invoice} onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ method: null, reference: null }),
      )
    })
  })

  it('shows the database message and closes on a conflict, as the list reloads', async () => {
    mutateAsync.mockRejectedValue(new RpcError('That invoice was changed by someone else', '40001'))
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('That invoice was changed by someone else')
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('shows the database message and stays open on another refusal', async () => {
    mutateAsync.mockRejectedValue(new RpcError('The paid date cannot be in the future', '22023'))
    const onClose = vi.fn()
    render(<MarkPaidModal invoice={invoice} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('The paid date cannot be in the future')
    })
    expect(onClose).not.toHaveBeenCalled()
  })
})
```

Create `src/features/invoices/components/InvoiceActions.tsx` with exactly this content:

```tsx
import { DollarOutlined, EditOutlined, EyeOutlined, UndoOutlined } from '@ant-design/icons'
import { useCan } from '@refinedev/core'
import { App, Button, Space, Tooltip } from 'antd'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { unmarkInvoicePaid } from '@/features/invoices/api/unmarkInvoicePaid'
import { MarkPaidModal } from '@/features/invoices/components/MarkPaidModal'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import {
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  type InvoiceRef,
} from '@/features/invoices/utils/invoiceStatus'
import { errorMessage } from '@/features/invoices/utils/rpcError'

interface Props {
  invoice: InvoiceRef
  /** Buttons with their text (the View page) instead of icon buttons (the list). */
  withLabels?: boolean
  /** Leave out View, on the View page itself. */
  hideView?: boolean
}

/**
 * What can be done with an invoice in its status: Draft View and Edit, Sent View and Mark paid,
 * Paid View and Unmark paid, Void View only. A User (who may not change invoices) sees View only.
 */
export function InvoiceActions({ invoice, withLabels = false, hideView = false }: Props) {
  const navigate = useNavigate()
  const { message, modal } = App.useApp()
  const { data: access } = useCan({ resource: 'invoices', action: 'edit' })
  const canChange = access?.can === true
  const [markingPaid, setMarkingPaid] = useState(false)
  const unmark = useInvoiceMutation(unmarkInvoicePaid)
  const status = invoice.status_id

  const action = (
    label: string,
    icon: ReactNode,
    onClick: () => void,
    extra: { danger?: boolean } = {},
  ) => (
    <Tooltip key={label} title={withLabels ? undefined : label}>
      <Button
        size={withLabels ? 'middle' : 'small'}
        icon={icon}
        aria-label={label}
        danger={extra.danger}
        onClick={onClick}
      >
        {withLabels ? label : null}
      </Button>
    </Tooltip>
  )

  const confirmUnmark = () => {
    modal.confirm({
      title: `Unmark ${invoice.invoice_number} as paid?`,
      content: 'It goes back to Sent and its payment details are cleared.',
      okText: 'Unmark paid',
      onOk: async () => {
        try {
          await unmark.mutateAsync({ invoiceId: invoice.id, expectedStatusId: status })
          void message.success(`Invoice ${invoice.invoice_number} is Sent again`)
        } catch (error) {
          void message.error(errorMessage(error, 'Could not unmark the invoice'))
        }
      },
    })
  }

  const buttons: ReactNode[] = []
  if (!hideView) {
    buttons.push(
      action('View', <EyeOutlined />, () => {
        void navigate(`/invoices/show/${invoice.id}`)
      }),
    )
  }
  if (canChange && status === DRAFT_STATUS_ID) {
    buttons.push(
      action('Edit', <EditOutlined />, () => {
        void navigate(`/invoices/edit/${invoice.id}`)
      }),
    )
  }
  if (canChange && status === SENT_STATUS_ID) {
    buttons.push(
      action('Mark paid', <DollarOutlined />, () => {
        setMarkingPaid(true)
      }),
    )
  }
  if (canChange && status === PAID_STATUS_ID) {
    buttons.push(action('Unmark paid', <UndoOutlined />, confirmUnmark))
  }

  return (
    <>
      <Space size={withLabels ? 8 : 4} wrap>
        {buttons}
      </Space>
      {markingPaid ? (
        <MarkPaidModal
          invoice={invoice}
          onClose={() => {
            setMarkingPaid(false)
          }}
        />
      ) : null}
    </>
  )
}
```

Create `src/features/invoices/components/InvoiceActions.test.tsx` with exactly this content:

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InvoiceActions } from '@/features/invoices/components/InvoiceActions'
import {
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'

const { access, mutateAsync, confirm, messageSuccess, messageError } = vi.hoisted(() => ({
  access: { can: true },
  mutateAsync: vi.fn(),
  confirm: vi.fn<(options: { title: string; onOk?: () => Promise<void> }) => void>(),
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
  MarkPaidModal: ({ invoice }: { invoice: { invoice_number: string } }) => (
    <div>Mark paid form for {invoice.invoice_number}</div>
  ),
}))
// The dialog and the toasts come from App.useApp(); the test checks what they are asked to show.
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

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>
}

function renderActions(statusId: string, props: { withLabels?: boolean; hideView?: boolean } = {}) {
  return render(
    <MemoryRouter initialEntries={['/invoices']}>
      <InvoiceActions
        invoice={{ id: 'i1', invoice_number: 'TT-20261201-01', status_id: statusId }}
        {...props}
      />
      <LocationProbe />
    </MemoryRouter>,
  )
}

function buttonNames() {
  return screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))
}

beforeEach(() => {
  access.can = true
  mutateAsync.mockResolvedValue(undefined)
})

describe('InvoiceActions', () => {
  it.each([
    [DRAFT_STATUS_ID, ['View', 'Edit']],
    [SENT_STATUS_ID, ['View', 'Mark paid']],
    [PAID_STATUS_ID, ['View', 'Unmark paid']],
    [VOID_STATUS_ID, ['View']],
  ])('offers the actions of status %s', (statusId, names) => {
    renderActions(statusId)
    expect(buttonNames()).toEqual(names)
  })

  it('offers only View to a user who may not change invoices', () => {
    access.can = false
    for (const statusId of [DRAFT_STATUS_ID, SENT_STATUS_ID, PAID_STATUS_ID]) {
      const { unmount } = renderActions(statusId)
      expect(buttonNames()).toEqual(['View'])
      unmount()
    }
  })

  it('leaves out View on the View page and shows the button text', () => {
    renderActions(SENT_STATUS_ID, { hideView: true, withLabels: true })
    expect(buttonNames()).toEqual(['Mark paid'])
    expect(screen.getByRole('button', { name: 'Mark paid' })).toHaveTextContent('Mark paid')
  })

  it('opens the invoice page and the edit page', async () => {
    renderActions(DRAFT_STATUS_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/invoices/edit/i1')
    await userEvent.click(screen.getByRole('button', { name: 'View' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/invoices/show/i1')
  })

  it('opens the mark paid form', async () => {
    renderActions(SENT_STATUS_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    expect(screen.getByText('Mark paid form for TT-20261201-01')).toBeInTheDocument()
  })

  it('asks before unmarking paid, then sends the status seen', async () => {
    renderActions(PAID_STATUS_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Unmark paid' }))
    const options = confirm.mock.calls[0]?.[0]
    expect(options?.title).toBe('Unmark TT-20261201-01 as paid?')
    await options?.onOk?.()
    expect(mutateAsync).toHaveBeenCalledWith({ invoiceId: 'i1', expectedStatusId: PAID_STATUS_ID })
    expect(messageSuccess).toHaveBeenCalledWith('Invoice TT-20261201-01 is Sent again')
  })

  it('shows the database message when unmarking is refused', async () => {
    mutateAsync.mockRejectedValue(new Error('That invoice was changed by someone else'))
    renderActions(PAID_STATUS_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Unmark paid' }))
    await confirm.mock.calls[0]?.[0].onOk?.()
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('That invoice was changed by someone else')
    })
  })
})
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/components
```

**Expect:** `Test Files  3 passed (3)` and `Tests  16 passed (16)`, nothing failed.

### Step 4. The list page and the feature routes

Create `src/features/invoices/pages/InvoiceList.tsx` with exactly this content:

```tsx
import { useEffect, useState } from 'react'
import { List } from '@refinedev/antd'
import { Alert, Button, Empty, Flex, Input, Select, Switch, Table, type TableProps } from 'antd'
import type { InvoiceListRow } from '@/features/invoices/api/fetchInvoices'
import { BillToName } from '@/features/invoices/components/BillToName'
import { InvoiceActions } from '@/features/invoices/components/InvoiceActions'
import { InvoiceStatusTag } from '@/features/invoices/components/InvoiceStatusTag'
import { useInvoices } from '@/features/invoices/hooks/useInvoices'
import { useInvoiceUrlQuery } from '@/features/invoices/hooks/useInvoiceUrlQuery'
import { formatCad, formatInvoiceDate } from '@/features/invoices/utils/invoiceFormat'
import {
  DEFAULT_INVOICE_QUERY,
  INVOICE_PAGE_SIZES,
  INVOICE_SORT_KEYS,
  type InvoiceSortKey,
} from '@/features/invoices/utils/invoiceQuery'
import { INVOICE_STATUSES, VOID_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'

const STATUS_OPTIONS = INVOICE_STATUSES.map((status) => ({ value: status.id, label: status.name }))

function isSortKey(key: unknown): key is InvoiceSortKey {
  return INVOICE_SORT_KEYS.some((sortKey) => sortKey === key)
}

/**
 * The Invoices list. The page, its total, the search, the status filter and the sort come from
 * get_invoices. Search, statuses, "Show voided", sort and page live in the URL (0014). Voided
 * invoices are hidden until "Show voided" is on, and then shown muted.
 */
export function InvoiceList() {
  const [query, setQuery] = useInvoiceUrlQuery()
  const { data, isFetching, error } = useInvoices(query)
  const rows = data?.rows ?? []
  const total = data?.total ?? 0

  // Text in the search box. It is applied on Enter or when cleared, and follows the URL when that changes.
  const [searchText, setSearchText] = useState(query.search)
  const [shownSearch, setShownSearch] = useState(query.search)
  if (shownSearch !== query.search) {
    setShownSearch(query.search)
    setSearchText(query.search)
  }

  // A page past the end (after a filter or a void) goes to the last page that has rows.
  const lastPage = Math.max(1, Math.ceil(total / query.pageSize))
  useEffect(() => {
    if (!isFetching && data && rows.length === 0 && query.page > lastPage) {
      setQuery({ ...query, page: lastPage })
    }
    // Runs when the page result changes; the query is read from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, isFetching, lastPage])

  const handleChange: TableProps<InvoiceListRow>['onChange'] = (
    pagination,
    _filters,
    sorter,
    extra,
  ) => {
    if (extra.action === 'sort') {
      const single = Array.isArray(sorter) ? sorter[0] : sorter
      if (single?.order && isSortKey(single.columnKey)) {
        setQuery({
          ...query,
          sortBy: single.columnKey,
          sortDir: single.order === 'ascend' ? 'asc' : 'desc',
          page: 1,
        })
      } else {
        // Sorting was cleared: back to the default order (newest first).
        setQuery({
          ...query,
          sortBy: DEFAULT_INVOICE_QUERY.sortBy,
          sortDir: DEFAULT_INVOICE_QUERY.sortDir,
          page: 1,
        })
      }
      return
    }
    setQuery({
      ...query,
      page: pagination.current ?? 1,
      pageSize: pagination.pageSize ?? DEFAULT_INVOICE_QUERY.pageSize,
    })
  }

  const sortOrderFor = (key: InvoiceSortKey): 'ascend' | 'descend' | null =>
    query.sortBy === key ? (query.sortDir === 'asc' ? 'ascend' : 'descend') : null

  const hasFilters = query.search.trim() !== '' || query.statusIds.length > 0
  const emptyText = hasFilters ? (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No invoices match these filters">
      <Button
        onClick={() => {
          setQuery({ ...query, search: '', statusIds: [], page: 1 })
        }}
      >
        Clear filters
      </Button>
    </Empty>
  ) : (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No invoices yet" />
  )

  return (
    <List createButtonProps={{ accessControl: { enabled: true, hideIfUnauthorized: true } }}>
      <Flex gap={8} wrap align="center" style={{ marginBottom: 16 }}>
        <Input
          allowClear
          aria-label="Search invoices"
          placeholder="Search by number or bill-to name"
          value={searchText}
          onChange={(event) => {
            setSearchText(event.target.value)
            if (event.target.value === '') setQuery({ ...query, search: '', page: 1 })
          }}
          onPressEnter={() => {
            setQuery({ ...query, search: searchText.trim(), page: 1 })
          }}
          style={{ width: 320 }}
        />
        <Select
          aria-label="Status"
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          placeholder="Any status"
          style={{ minWidth: 200 }}
          options={STATUS_OPTIONS}
          value={query.statusIds}
          onChange={(statusIds: string[]) => {
            setQuery({ ...query, statusIds, page: 1 })
          }}
        />
        <Flex gap={8} align="center">
          <Switch
            id="invoices-show-void"
            size="small"
            checked={query.showVoid}
            onChange={(showVoid) => {
              setQuery({ ...query, showVoid, page: 1 })
            }}
          />
          <label htmlFor="invoices-show-void">Show voided</label>
        </Flex>
      </Flex>
      {error ? (
        <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />
      ) : null}
      <Table<InvoiceListRow>
        size="small"
        rowKey="id"
        scroll={{ x: 'max-content' }}
        dataSource={rows}
        loading={isFetching}
        onChange={handleChange}
        locale={{ emptyText }}
        onRow={(record) =>
          record.status_id === VOID_STATUS_ID ? { style: { opacity: 0.55 } } : {}
        }
        pagination={{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: [...INVOICE_PAGE_SIZES],
        }}
      >
        <Table.Column<InvoiceListRow>
          key="number"
          dataIndex="invoice_number"
          title="ID"
          sorter
          sortOrder={sortOrderFor('number')}
        />
        <Table.Column<InvoiceListRow>
          key="date"
          title="Date"
          sorter
          sortOrder={sortOrderFor('date')}
          render={(_, record) => formatInvoiceDate(record.invoice_date)}
        />
        <Table.Column<InvoiceListRow>
          key="client"
          title="Client"
          sorter
          sortOrder={sortOrderFor('client')}
          render={(_, record) => (
            <BillToName
              name={record.bill_to_name}
              kind={record.bill_to_kind === 'client' ? 'client' : 'company'}
            />
          )}
        />
        <Table.Column<InvoiceListRow>
          key="total"
          title="Total"
          align="right"
          sorter
          sortOrder={sortOrderFor('total')}
          render={(_, record) => formatCad(record.total)}
        />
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
      </Table>
    </List>
  )
}
```

Create `src/features/invoices/pages/InvoiceList.test.tsx` with exactly this content:

```tsx
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvoiceListRow } from '@/features/invoices/api/fetchInvoices'
import { InvoiceList } from '@/features/invoices/pages/InvoiceList'
import { DEFAULT_INVOICE_QUERY } from '@/features/invoices/utils/invoiceQuery'
import {
  PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'

const useInvoices = vi.fn()

vi.mock('@/features/invoices/hooks/useInvoices', () => ({
  useInvoices: (query: unknown) => useInvoices(query) as unknown,
}))
vi.mock('@/features/invoices/components/InvoiceActions', () => ({
  InvoiceActions: ({ invoice }: { invoice: { invoice_number: string } }) => (
    <span>actions for {invoice.invoice_number}</span>
  ),
}))
vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

function row(overrides: Partial<InvoiceListRow>): InvoiceListRow {
  return {
    id: 'i1',
    invoice_number: 'TT-20261201-01',
    invoice_date: '2026-12-01',
    due_date: null,
    bill_to_name: 'Total Home Care',
    bill_to_kind: 'company',
    issued_by_name: 'The Tidy Team',
    total: 1234.5,
    status_id: PAID_STATUS_ID,
    status_name: 'Paid',
    paid_on: '2026-12-05',
    updated_at: '2026-12-05T10:00:00.123456+00:00',
    ...overrides,
  }
}

const rows = [
  row({}),
  row({
    id: 'i2',
    invoice_number: 'TT-20261202-01',
    invoice_date: '2026-12-02',
    bill_to_name: 'Ellen Park',
    bill_to_kind: 'client',
    total: 210,
    status_id: SENT_STATUS_ID,
    status_name: 'Sent',
    paid_on: null,
  }),
  row({ id: 'i3', invoice_number: 'TT-20261203-01', status_id: VOID_STATUS_ID, paid_on: null }),
]

function LocationProbe() {
  return <div data-testid="location">{useLocation().search}</div>
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <InvoiceList />
      <LocationProbe />
    </MemoryRouter>,
  )
}

function location() {
  return screen.getByTestId('location').textContent
}

beforeEach(() => {
  useInvoices.mockReturnValue({
    data: { rows, total: rows.length },
    isFetching: false,
    error: null,
  })
})

describe('InvoiceList', () => {
  it('asks for the default page: newest first, voided hidden', () => {
    renderAt('/invoices')
    expect(useInvoices).toHaveBeenLastCalledWith(DEFAULT_INVOICE_QUERY)
  })

  it('asks for the page of the URL query', () => {
    renderAt(`/invoices?q=home&status=${SENT_STATUS_ID}&void=1&sort=client&dir=asc&page=2`)
    expect(useInvoices).toHaveBeenLastCalledWith({
      ...DEFAULT_INVOICE_QUERY,
      search: 'home',
      statusIds: [SENT_STATUS_ID],
      showVoid: true,
      sortBy: 'client',
      sortDir: 'asc',
      page: 2,
    })
  })

  it('shows the number, date, bill-to with its kind, total in CAD, status and actions', () => {
    renderAt('/invoices')
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(within(first).getByText('Dec 1, 2026')).toBeInTheDocument()
    expect(within(first).getByText('Total Home Care')).toBeInTheDocument()
    expect(within(first).getByText('Company')).toBeInTheDocument()
    expect(within(first).getByText('$1,234.50')).toBeInTheDocument()
    expect(within(first).getByText('Paid')).toHaveClass('ant-tag-green')
    expect(within(first).getByText('actions for TT-20261201-01')).toBeInTheDocument()
    const second = screen.getByRole('row', { name: /TT-20261202-01/ })
    expect(within(second).getByText('Client')).toBeInTheDocument()
  })

  it('mutes a voided invoice', () => {
    renderAt('/invoices?void=1')
    expect(screen.getByRole('row', { name: /TT-20261203-01/ })).toHaveStyle({ opacity: '0.55' })
    expect(screen.getByRole('row', { name: /TT-20261201-01/ })).not.toHaveStyle({ opacity: '0.55' })
  })

  it('writes the search to the URL on Enter, back on page 1', async () => {
    renderAt('/invoices?page=3')
    await userEvent.type(screen.getByLabelText('Search invoices'), 'park{Enter}')
    expect(location()).toBe('?q=park')
  })

  it('writes "Show voided" to the URL', async () => {
    renderAt('/invoices')
    await userEvent.click(screen.getByRole('switch'))
    expect(location()).toBe('?void=1')
  })

  it('sorts by a column header and writes it to the URL', async () => {
    renderAt('/invoices')
    await userEvent.click(screen.getByRole('columnheader', { name: /Total/ }))
    expect(location()).toBe('?sort=total&dir=asc')
  })

  it('says when there are no invoices, and offers to clear filters when filtered', async () => {
    useInvoices.mockReturnValue({ data: { rows: [], total: 0 }, isFetching: false, error: null })
    const { unmount } = renderAt('/invoices')
    expect(screen.getByText('No invoices yet')).toBeInTheDocument()
    unmount()
    renderAt('/invoices?q=nobody')
    expect(screen.getByText('No invoices match these filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('')
  })

  it('shows a load error', () => {
    useInvoices.mockReturnValue({ data: undefined, isFetching: false, error: new Error('boom') })
    renderAt('/invoices')
    expect(screen.getByText('boom')).toBeInTheDocument()
  })
})
```

Create `src/features/invoices/routes.tsx` with exactly this content:

```tsx
import { FileTextOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { InvoiceList } from '@/features/invoices/pages/InvoiceList'

export const invoicesFeature: FeatureModule = {
  resource: {
    name: 'invoices',
    list: '/invoices',
    create: '/invoices/create',
    edit: '/invoices/edit/:id',
    show: '/invoices/show/:id',
    meta: { label: 'Invoices', icon: <FileTextOutlined /> },
  },
  routes: (
    <Route path="/invoices">
      <Route index element={<InvoiceList />} />
    </Route>
  ),
}
```

Create `src/features/invoices/routes.test.tsx` with exactly this content:

```tsx
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoicesFeature } from '@/features/invoices/routes'

// Whether the signed-in user may change invoices, set per test.
const access = vi.hoisted(() => ({ allowed: false, calls: [] as unknown[] }))

vi.mock('@refinedev/core', () => ({
  // Stands in for Refine's CanAccess: shows the children when access is allowed, else the fallback.
  CanAccess: (props: {
    resource?: string
    action?: string
    children: ReactNode
    fallback: ReactNode
  }) => {
    access.calls.push({ resource: props.resource, action: props.action })
    return access.allowed ? props.children : props.fallback
  },
}))
// The pages reach the Supabase client; this suite only checks routing.
vi.mock('@/features/invoices/pages/InvoiceList', () => ({
  InvoiceList: () => <h1>Invoices list</h1>,
}))

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>{invoicesFeature.routes}</Routes>
    </MemoryRouter>,
  )
}

describe('invoices routes', () => {
  beforeEach(() => {
    access.calls = []
  })

  it('names the resource and its pages for the sidebar and the buttons', () => {
    expect(invoicesFeature.resource).toMatchObject({
      name: 'invoices',
      list: '/invoices',
      create: '/invoices/create',
      edit: '/invoices/edit/:id',
      show: '/invoices/show/:id',
      meta: { label: 'Invoices' },
    })
  })

  it('opens the list to everyone', () => {
    access.allowed = false
    renderAt('/invoices')
    expect(screen.getByRole('heading', { name: 'Invoices list' })).toBeInTheDocument()
  })
})
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/features/invoices/pages src/features/invoices/routes.test.tsx
```

**Expect:** `Test Files  2 passed (2)` and `Tests  11 passed (11)`, nothing failed.

### Step 5. Sidebar item and access control

In `src/app/features.ts`, find:

```text
import { dashboardFeature } from '@/features/dashboard/routes'
```

Replace with:

```text
import { dashboardFeature } from '@/features/dashboard/routes'
import { invoicesFeature } from '@/features/invoices/routes'
```

In `src/app/features.ts`, find:

```text
  cleaningJobsFeature,
  profileFeature,
```

Replace with:

```text
  cleaningJobsFeature,
  invoicesFeature,
  profileFeature,
```

In `src/app/providers/accessControlProvider.ts`, find:

```text
  'cleaning_jobs',
])
```

Replace with:

```text
  'cleaning_jobs',
  'invoices',
])
```

In `src/app/providers/accessControlProvider.test.ts`, replace **all three** occurrences (lines 35, 45 and 55) of:

```text
['clients', 'contacts', 'cleaners', 'company_cleaners', 'cleaning_jobs']
```

with:

```text
['clients', 'contacts', 'cleaners', 'company_cleaners', 'cleaning_jobs', 'invoices']
```

**Gate:**

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/app
grep -c "'invoices'\]" src/app/providers/accessControlProvider.test.ts
```

**Expect:** `Test Files  5 passed (5)` and `Tests  45 passed (45)`, nothing failed. The grep prints `3`.

### Step 6. AGENTS.md lists the feature

In `AGENTS.md`, find:

```text
                               cleaning-types, clients, companies, dashboard,
```

Replace with:

```text
                               cleaning-types, clients, companies, dashboard, invoices,
```

**Gate:**

```bash
pnpm exec prettier --check AGENTS.md
grep -c "dashboard, invoices," AGENTS.md
```

**Expect:** `All matched files use Prettier code style!` and `1`.

### Step 7. Final gates and a look in the browser

**Gate:**

```bash
pnpm lint
pnpm typecheck
VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
pnpm exec prettier --check src/features/invoices src/app/features.ts src/app/providers AGENTS.md
```

**Expect:** lint: `0 errors` and only the 1 warning of Facts 9; typecheck: no output after `tsc -b`; vitest: `Test Files  163 passed (163)` and `Tests  760 passed (760)`, nothing failed. prettier: `All matched files use Prettier code style!`.

Then, with the local stack (`pnpm db:start`, T3C-B73 seeds four demo invoices) run `pnpm dev` and check:

- Signed in as `admin@example.com`: the sidebar shows Invoices after Cleaning Jobs; the list shows three invoices (the Void one is hidden); "Show voided" adds the fourth, faded, and the URL gets `?void=1`; a search, a status filter, a sort and a page survive a reload.
- On the Sent invoice, Mark paid with the default date and Method "Cheque": the row turns Paid (green). Unmark paid on it, confirm: it is Sent again.
- Signed in as `user@example.com`: no Create button and only the View button on every row.

**Expect:** all of the above. A View or Edit click opens an empty content area until T3C-F76 and T3C-F78 are merged. Any other difference: stop and report.

## Rollback

No database or data change. Before merging: `git switch main && git branch -D feat/T3C-F74-Invoices-List`. After merging: `git revert -m 1 <merge commit>` removes the page; nothing else depends on it until T3C-F75.

## Conventional commits

Branch `feat/T3C-F74-Invoices-List`. PR title: `feat(web): add the Invoices list with search, filters and payment`. Stage the files named, never `git add -A`. Each commit ends with the footer `Refs: T3C-F74` and the `Co-Authored-By` line.

1. `feat(web): add invoice status, format and list query helpers`: the six non-test files of `src/features/invoices/utils/`.
2. `test(web): cover the invoice helpers`: the four `utils/*.test.ts` files.
3. `feat(web): load the invoices list and change payment status`: the three `api/*.ts` and three `hooks/*.ts` files.
4. `test(web): cover invoices data access and hooks`: their six tests.
5. `feat(web): add invoice row actions and the mark paid dialog`: `components/InvoiceStatusTag.tsx`, `BillToName.tsx`, `MarkPaidModal.tsx`, `InvoiceActions.tsx`.
6. `test(web): cover invoice row actions and the mark paid dialog`: their three tests.
7. `feat(web): add the Invoices list page to the sidebar`: `pages/InvoiceList.tsx`, `routes.tsx`, `src/app/features.ts`, `src/app/providers/accessControlProvider.ts`.
8. `test(web): cover the Invoices list, its routes and access`: `pages/InvoiceList.test.tsx`, `routes.test.tsx`, `src/app/providers/accessControlProvider.test.ts`.
9. `docs(agents): list the invoices feature`: `AGENTS.md`.
10. `docs(plans): add the T3C-F74 invoices list plan`: `.claude/plans/T3C-F74-Invoices-List.md`.
