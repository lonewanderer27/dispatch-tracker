# T3C-F115 Update post-Done checks modal with invoice prompt, stepper, and reusable refactoring

> **For the implementer:** follow the steps in order. Run every Gate command and compare its output with the Expect line. On any mismatch, or when the code does not match the Facts, **stop and report**; do not try to fix it. Do not `git add -A`, commit or push unless asked.

## Why

- Today (`T3C-F112`), `usePostDoneChecks` and `ScheduleNextJobModal` only check whether a completed recurring job needs its follow-up clean scheduled. One-time jobs (and already-scheduled recurring jobs) get no post-Done prompt, and dispatchers who want to invoice a newly completed job must find it again on the list or Show screen.
- Adding a **Generate invoice** step before **Schedule next clean** inside a stepper modal lets dispatchers see every pending follow-up step up front, act on or skip each step, or dismiss the modal at any time.
- Refactoring the shared invoice-notice table/alert (`src/shared/invoice-check/`) and the post-scheduled/unauthorised footer slot in `ScheduleNextCleaningJob` (`src/shared/recurring-job/`), and moving multi-step post-Done orchestration into `src/shared/post-done-checks/`, avoids duplicating existing-invoice warning UI or recurring-job form logic.

## Facts (verified 2026-12-22)

1. `src/shared/recurring-job/usePostDoneChecks.ts` (85 lines) currently checks `fetchRecurringJobForScheduleCheck(supabase, cleaningJobId)` and opens `src/shared/recurring-job/ScheduleNextJobModal.tsx` (49 lines) when `shouldPromptAfterDone(...)` is true.
2. `src/shared/recurring-job/ScheduleNextCleaningJob.tsx` (234 lines) is reused by `CleaningJobShow.tsx` (`showSummary={false}`), `CleaningJobEdit.tsx` (`showSummary={false}`), and `ScheduleNextJobModal.tsx`. When `scheduledId !== null`, it renders only the success `<Alert>` (no action slot below it), and when `!canSchedule`, it renders only `<Typography.Text>` (no `secondaryAction`).
3. `src/shared/invoice-check/ExistingInvoicesModal.tsx` (222 lines) renders the existing-invoices Alert and `<Table<ExistingJobInvoice>>` inside an Ant Design `<Modal>`. `src/shared/invoice-check/useInvoiceCreationCheck.ts` (167 lines) defines a private `appendReplaceDraftsParams(url, drafts)` helper (lines 29–46).
4. `src/shared/invoice-prefill/invoicePrefill.ts` exports `buildCreateInvoiceUrlFromJobs(jobs, options)` and `InvoiceJobPrefillSource`; `src/shared/invoice-prefill/useJobInvoicePrefillOptions.ts` exports `useJobInvoicePrefillOptions()`.
5. Status transitions to Done (`DONE_CLEANING_STATUS_ID`) trigger `usePostDoneChecks` in two places: `src/features/cleaning-jobs/pages/CleaningJobList.tsx` (lines 78–79, 121, 476–478, 921) and `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx` (lines 32–33, 48, 134–140, 301). Both pages have Vitest tests mocking those modules (`CleaningJobList.test.tsx`, `CleaningJobEdit.test.tsx`).
6. `eslint.config.js` enforces `app -> features -> shared -> types`, `@/` imports only (no `../`), `strictTypeChecked` / `stylisticTypeChecked`, and `react-refresh/only-export-components` (so `.tsx` files export only React components and TypeScript types).
7. `package.json` uses `antd` `^5.29.3` (`<Steps>` supports `size="small"`, `responsive={false}`, `current`, and `items`).
8. Tests must run without `.env.local` (`VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run`).

## Decisions already made (do not reopen)

- **Dedicated `src/shared/post-done-checks/` folder:** Move post-Done orchestration (`usePostDoneChecks`, `PostDoneChecksModal`, `PostDoneInvoiceStep`, `fetchPostDoneJobContext`, `postDoneTypes`) into `src/shared/post-done-checks/` because post-Done checks now span `invoice-check`, `invoice-prefill`, and `recurring-job`. Keep `src/shared/recurring-job/` focused purely on recurring scheduling (`ScheduleNextCleaningJob`, `suggestNextSchedule`, `scheduleNextJob`, `recurringTypes`) and remove the superseded `ScheduleNextJobModal` and `fetchRecurringJobForScheduleCheck`.
- **Two-step order & eligibility:**
  1. **Generate invoice (`'invoice'`):** Eligible when `canCreateInvoice` (`invoices:create`) is true, the job has a `company_id`, and no existing non-void invoice for the job is Sent or Paid (`existingInvoices.every(inv => inv.status_id === DRAFT_STATUS_ID)`). If Sent/Paid exists or user cannot create invoices, skip Step 1 automatically.
  2. **Schedule next clean (`'schedule'`):** Eligible when the job is recurring, has no `next_cleaning_job_id`, and `shouldPromptAfterDone(...)` is true (existing rule from `T3C-F112`).
  If neither step is eligible (`steps.length === 0`), do not open the modal and call `onComplete()` immediately.
- **Stepper behavior (`<Steps>`):** Always render Ant Design `<Steps size="small" responsive={false}>` for the eligible `steps` list so the user sees both the current step and upcoming step(s).
- **Selecting "Yes, generate invoice" when Step 2 is also pending:**
  - When Step 1 is the **only** step (`steps = ['invoice']`), clicking **Generate invoice** (or **Void draft(s) & generate invoice**) closes the modal and navigates directly to `/invoices/create?...` (calling `onNavigate`, skipping `onComplete`).
  - When Step 2 (`'schedule'`) is **also** in `steps`, clicking **Yes, generate invoice** (or **Void draft(s) & generate invoice**) marks Step 1 as queued (`wantsInvoice = true`) and advances the stepper to Step 2 so the user does not lose the recurring scheduling step. On Step 2:
    - An info banner states that invoice creation is queued for after Step 2.
    - **Back** returns to Step 1; **Skip & go to invoice** navigates immediately to `/invoices/create?...`.
    - After scheduling the next clean, `afterScheduledAction` offers **Continue to invoice** (primary, navigates to `/invoices/create?...`) alongside **Dismiss**, while the success alert's **Edit next cleaning job** link remains clickable via `onEditNavigate`.
- **Dismissing the modal:** Allowed at every step via the modal `X` button, `Esc`/backdrop (`onCancel`), or the explicit **Dismiss** button; clears modal state and invokes `onComplete` without navigating to invoice creation.
- **Reusable refactors:**
  - Extract `ExistingInvoicesNotice` (`src/shared/invoice-check/ExistingInvoicesNotice.tsx`) and `appendReplaceDraftsParams` (`src/shared/invoice-check/replaceDraftsUrl.ts`) so `ExistingInvoicesModal` and `PostDoneInvoiceStep` share the exact same Draft-warning table/alert and `replaceDrafts` URL builder.
  - Extend `ScheduleNextCleaningJob` (`src/shared/recurring-job/ScheduleNextCleaningJob.tsx`) with `afterScheduledAction?: ReactNode` and render `secondaryAction` in the `!canSchedule` branch too, so both embedded cards and stepper modals reuse it cleanly.

### Open questions (do not block)

- None.

## Out of scope

- Multi-job bulk Done status changes (status transitions happen one job at a time).
- Auto-generating or saving a Draft invoice in the background without opening `/invoices/create`.
- Adding new database migrations or RPCs (`cleaning_jobs`, `get_complete_address_for_property_id`, and `get_invoices_for_cleaning_jobs` already expose all required fields).

---

## Steps

### Phase 1: Refactor `invoice-check` and `ScheduleNextCleaningJob` for reuse

0. **Baseline check.** Confirm `src/shared/recurring-job/usePostDoneChecks.ts`, `src/shared/recurring-job/ScheduleNextJobModal.tsx`, `src/shared/recurring-job/ScheduleNextCleaningJob.tsx`, and `src/shared/invoice-check/ExistingInvoicesModal.tsx` exist at the paths listed in Facts. If any are missing, **stop and report**.

1. **Create `src/shared/invoice-check/replaceDraftsUrl.ts`.**

```ts
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { isUuid, writeList } from '@/shared/url/urlParams'

/**
 * Appends `replaceDrafts` and `replaceDraftNumbers` query params to an invoice creation URL
 * so saving the new invoice voids the superseded draft invoice(s) atomically.
 */
export function appendReplaceDraftsParams(
  url: string,
  drafts: readonly Pick<ExistingJobInvoice, 'id' | 'invoice_number'>[],
): string {
  const validIds = [...new Set(drafts.map((d) => d.id).filter(isUuid))]
  if (validIds.length === 0) return url
  const [pathname = url, search = ''] = url.split('?')
  const params = new URLSearchParams(search)
  writeList(params, 'replaceDrafts', validIds)
  const validNumbers = [
    ...new Set(drafts.map((d) => d.invoice_number.trim()).filter((n) => n !== '')),
  ]
  writeList(params, 'replaceDraftNumbers', validNumbers)
  const query = params.toString()
  return query === '' ? pathname : `${pathname}?${query}`
}
```

2. **Create `src/shared/invoice-check/replaceDraftsUrl.test.ts`.**

```ts
import { describe, expect, it } from 'vitest'
import { appendReplaceDraftsParams } from '@/shared/invoice-check/replaceDraftsUrl'

const DRAFT_1 = 'f1000000-0000-0000-0000-000000000001'
const DRAFT_2 = 'f1000000-0000-0000-0000-000000000002'

describe('appendReplaceDraftsParams', () => {
  it('returns the original url when there are no valid draft UUIDs', () => {
    expect(
      appendReplaceDraftsParams('/invoices/create?jobs=j1', [
        { id: 'not-a-uuid', invoice_number: 'TT-1' },
      ]),
    ).toBe('/invoices/create?jobs=j1')
  })

  it('appends deduplicated replaceDrafts and replaceDraftNumbers query params', () => {
    expect(
      appendReplaceDraftsParams('/invoices/create?jobs=j1', [
        { id: DRAFT_1, invoice_number: 'TT-20261201-01' },
        { id: DRAFT_1, invoice_number: 'TT-20261201-01' },
        { id: DRAFT_2, invoice_number: '  TT-20261202-01  ' },
      ]),
    ).toBe(
      `/invoices/create?jobs=j1&replaceDrafts=${DRAFT_1}%2C${DRAFT_2}&replaceDraftNumbers=TT-20261201-01%2CTT-20261202-01`,
    )
  })
})
```

3. **Edit `src/shared/invoice-check/useInvoiceCreationCheck.ts` to import `appendReplaceDraftsParams`.**
   - Find (anchor line `import { supabase } from '@/shared/supabase'`):
```ts
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { supabase } from '@/shared/supabase'
import { isUuid, writeList } from '@/shared/url/urlParams'
```
   - Replace with:
```ts
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { appendReplaceDraftsParams } from '@/shared/invoice-check/replaceDraftsUrl'
import { supabase } from '@/shared/supabase'
```
   - Find (anchor line `function appendReplaceDraftsParams(`):
```ts
function appendReplaceDraftsParams(
  url: string,
  drafts: readonly Pick<ExistingJobInvoice, 'id' | 'invoice_number'>[],
): string {
  const validIds = [...new Set(drafts.map((d) => d.id).filter(isUuid))]
  if (validIds.length === 0) return url
  const [pathname = url, search = ''] = url.split('?')
  const params = new URLSearchParams(search)
  writeList(params, 'replaceDrafts', validIds)
  const validNumbers = [
    ...new Set(drafts.map((d) => d.invoice_number.trim()).filter((n) => n !== '')),
  ]
  writeList(params, 'replaceDraftNumbers', validNumbers)
  const query = params.toString()
  return query === '' ? pathname : `${pathname}?${query}`
}

/**
 * Reusable pre-creation check for one or multiple cleaning jobs.
```
   - Replace with:
```ts
/**
 * Reusable pre-creation check for one or multiple cleaning jobs.
```

4. **Create `src/shared/invoice-check/ExistingInvoicesNotice.tsx`.**

```tsx
import { Alert, Flex, Table, Typography, type TableColumnsType } from 'antd'
import { Link } from 'react-router'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { formatCad, formatInvoiceDate } from '@/shared/invoice-check/invoiceFormat'
import {
  DRAFT_STATUS_ID,
  invoiceStatus,
  PAID_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'

export interface ExistingInvoicesNoticeProps {
  /** Non-empty list of existing invoices matching the checked cleaning job(s). */
  invoices: ExistingJobInvoice[]
  /** Optional map from cleaning job id to display label when checking multiple jobs. */
  jobLabels?: Record<string, string>
  /** Total number of cleaning jobs checked (clarifies single vs multi-job copy). */
  checkedJobCount?: number
  /** Number of checked jobs that are not on any Sent/Paid invoice. */
  remainingJobCount?: number
  /** Whether the caller allows excluding Sent/Paid jobs and continuing with remaining jobs. */
  canExcludeSent?: boolean
}

/**
 * Reusable alert and summary table showing existing invoices linked to one or more cleaning
 * jobs. Shared by `ExistingInvoicesModal` and the post-Done invoice step.
 */
export function ExistingInvoicesNotice({
  invoices,
  jobLabels,
  checkedJobCount,
  remainingJobCount = 0,
  canExcludeSent = false,
}: ExistingInvoicesNoticeProps) {
  const hasMultipleJobs =
    (checkedJobCount ?? 0) > 1 ||
    jobLabels !== undefined ||
    invoices.some((row) => row.cleaning_job_ids.length > 1)
  const hasNonDraft = invoices.some((row) => row.status_id !== DRAFT_STATUS_ID)
  const hasPaid = invoices.some((row) => row.status_id === PAID_STATUS_ID)
  const hasOtherDraftJobs =
    !hasNonDraft && invoices.some((row) => row.total_job_count > row.cleaning_job_ids.length)

  const columns: TableColumnsType<ExistingJobInvoice> = [
    {
      key: 'number',
      title: 'Invoice #',
      render: (_, record) => (
        <Link to={`/invoices/show/${record.id}`} target="_blank" rel="noopener noreferrer">
          {record.invoice_number}
        </Link>
      ),
    },
    {
      key: 'date',
      title: 'Date',
      render: (_, record) => formatInvoiceDate(record.invoice_date),
    },
    {
      key: 'billTo',
      title: 'Bill to',
      dataIndex: 'bill_to_name',
    },
    ...(jobLabels
      ? [
          {
            key: 'jobs',
            title: 'Cleaning jobs',
            render: (_: unknown, record: ExistingJobInvoice) => {
              const outsideCount = Math.max(
                0,
                record.total_job_count - record.cleaning_job_ids.length,
              )
              return (
                <Flex vertical gap={2}>
                  {record.cleaning_job_ids.map((id) => (
                    <span key={id}>{jobLabels[id] ?? id}</span>
                  ))}
                  {record.status_id === DRAFT_STATUS_ID && outsideCount > 0 ? (
                    <Typography.Text type="warning" style={{ fontSize: 12 }}>
                      + {outsideCount} other {outsideCount === 1 ? 'job' : 'jobs'} on this draft
                    </Typography.Text>
                  ) : null}
                </Flex>
              )
            },
          },
        ]
      : []),
    {
      key: 'status',
      title: 'Status',
      render: (_, record) => (
        <ColorMotifTag motif={invoiceStatus(record.status_id)?.motif}>
          {record.status_name}
        </ColorMotifTag>
      ),
    },
    {
      key: 'total',
      title: 'Total',
      align: 'right',
      render: (_, record) => formatCad(record.total),
    },
    {
      key: 'action',
      title: 'Action',
      render: (_, record) => (
        <Link to={`/invoices/show/${record.id}`} target="_blank" rel="noopener noreferrer">
          View
        </Link>
      ),
    },
  ]

  return (
    <>
      {hasNonDraft ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            hasPaid
              ? 'Cannot create invoice: an existing invoice has already been sent or paid'
              : 'Cannot create invoice: an existing invoice has already been sent'
          }
          description={
            canExcludeSent && remainingJobCount > 0
              ? `Some selected cleaning jobs already belong to a sent or paid invoice. You can exclude them and continue with the remaining ${String(remainingJobCount)} job(s), or void the existing invoice first.`
              : hasMultipleJobs
                ? 'All selected cleaning jobs already belong to a sent or paid invoice. Void the existing invoice first if you need to re-invoice them.'
                : 'This cleaning job already belongs to a sent or paid invoice. An invoice cannot be created unless you void the existing invoice first.'
          }
        />
      ) : (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            hasMultipleJobs
              ? 'Existing draft invoice(s) found for the selected cleaning jobs'
              : 'An existing draft invoice was found for this cleaning job'
          }
          description={
            <>
              {hasMultipleJobs
                ? 'Continuing will create a single invoice covering all selected cleaning jobs and will void the existing draft invoice(s) listed below once saved.'
                : 'Continuing will create a new invoice and will void the existing draft invoice(s) listed below once saved.'}
              {hasOtherDraftJobs ? (
                <>
                  {' '}
                  <strong>
                    At least one draft also includes cleaning jobs outside your current selection,
                    which will become uninvoiced if voided.
                  </strong>
                </>
              ) : null}
            </>
          }
        />
      )}
      <Table<ExistingJobInvoice>
        size="small"
        rowKey="id"
        pagination={false}
        scroll={{ x: 'max-content' }}
        dataSource={invoices}
        columns={columns}
      />
    </>
  )
}
```

5. **Edit `src/shared/invoice-check/ExistingInvoicesModal.tsx` to use `ExistingInvoicesNotice`.**
   - Find (anchor line `import { Alert, Button, Flex, Modal, Space, Table, Typography, type TableColumnsType } from 'antd'`):
```tsx
import { Alert, Button, Flex, Modal, Space, Table, Typography, type TableColumnsType } from 'antd'
import { Link } from 'react-router'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { formatCad, formatInvoiceDate } from '@/shared/invoice-check/invoiceFormat'
import {
  DRAFT_STATUS_ID,
  invoiceStatus,
  PAID_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'
```
   - Replace with:
```tsx
import { Button, Modal, Space } from 'antd'
import { Link } from 'react-router'
import { ExistingInvoicesNotice } from '@/shared/invoice-check/ExistingInvoicesNotice'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
```
   - Find (anchor line `const hasMultipleJobs =`):
```tsx
  const hasMultipleJobs =
    (checkedJobCount ?? 0) > 1 ||
    jobLabels !== undefined ||
    rows.some((row) => row.cleaning_job_ids.length > 1)
  const hasNonDraft = rows.some((row) => row.status_id !== DRAFT_STATUS_ID)
  const hasPaid = rows.some((row) => row.status_id === PAID_STATUS_ID)
  const canVoidDrafts = !hasNonDraft && onProceedAnyway !== undefined
  const canExcludeSent =
    hasNonDraft && remainingJobCount > 0 && onExcludeSentAndProceed !== undefined
  const singleDraft = !hasNonDraft && rows.length === 1 ? rows[0] : undefined
  const hasOtherDraftJobs =
    !hasNonDraft && rows.some((row) => row.total_job_count > row.cleaning_job_ids.length)

  const columns: TableColumnsType<ExistingJobInvoice> = [
    {
      key: 'number',
      title: 'Invoice #',
      render: (_, record) => (
        <Link to={`/invoices/show/${record.id}`} target="_blank" rel="noopener noreferrer">
          {record.invoice_number}
        </Link>
      ),
    },
    {
      key: 'date',
      title: 'Date',
      render: (_, record) => formatInvoiceDate(record.invoice_date),
    },
    {
      key: 'billTo',
      title: 'Bill to',
      dataIndex: 'bill_to_name',
    },
    ...(jobLabels
      ? [
          {
            key: 'jobs',
            title: 'Cleaning jobs',
            render: (_: unknown, record: ExistingJobInvoice) => {
              const outsideCount = Math.max(
                0,
                record.total_job_count - record.cleaning_job_ids.length,
              )
              return (
                <Flex vertical gap={2}>
                  {record.cleaning_job_ids.map((id) => (
                    <span key={id}>{jobLabels[id] ?? id}</span>
                  ))}
                  {record.status_id === DRAFT_STATUS_ID && outsideCount > 0 ? (
                    <Typography.Text type="warning" style={{ fontSize: 12 }}>
                      + {outsideCount} other {outsideCount === 1 ? 'job' : 'jobs'} on this draft
                    </Typography.Text>
                  ) : null}
                </Flex>
              )
            },
          },
        ]
      : []),
    {
      key: 'status',
      title: 'Status',
      render: (_, record) => (
        <ColorMotifTag motif={invoiceStatus(record.status_id)?.motif}>
          {record.status_name}
        </ColorMotifTag>
      ),
    },
    {
      key: 'total',
      title: 'Total',
      align: 'right',
      render: (_, record) => formatCad(record.total),
    },
    {
      key: 'action',
      title: 'Action',
      render: (_, record) => (
        <Link to={`/invoices/show/${record.id}`} target="_blank" rel="noopener noreferrer">
          View
        </Link>
      ),
    },
  ]

  const proceedLabel = rows.length === 1 ? 'Void draft & continue' : 'Void drafts & continue'

  return (
    <Modal
      open={open}
      width={800}
      title={rows.length === 1 ? 'Existing invoice found' : 'Existing invoices found'}
      onCancel={onClose}
      footer={
        <Space wrap>
          <Button onClick={onClose}>Close</Button>
          {singleDraft ? (
            <Link to={`/invoices/edit/${singleDraft.id}`} target="_blank" rel="noopener noreferrer">
              <Button>Edit existing draft</Button>
            </Link>
          ) : null}
          {canExcludeSent ? (
            <Button type="primary" onClick={onExcludeSentAndProceed}>
              {`Exclude Sent/Paid jobs & continue (${String(remainingJobCount)} remaining)`}
            </Button>
          ) : null}
          {canVoidDrafts ? (
            <Button type="primary" onClick={onProceedAnyway}>
              {proceedLabel}
            </Button>
          ) : null}
        </Space>
      }
    >
      {hasNonDraft ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            hasPaid
              ? 'Cannot create invoice: an existing invoice has already been sent or paid'
              : 'Cannot create invoice: an existing invoice has already been sent'
          }
          description={
            canExcludeSent
              ? `Some selected cleaning jobs already belong to a sent or paid invoice. You can exclude them and continue with the remaining ${String(remainingJobCount)} job(s), or void the existing invoice first.`
              : hasMultipleJobs
                ? 'All selected cleaning jobs already belong to a sent or paid invoice. Void the existing invoice first if you need to re-invoice them.'
                : 'This cleaning job already belongs to a sent or paid invoice. An invoice cannot be created unless you void the existing invoice first.'
          }
        />
      ) : (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            hasMultipleJobs
              ? 'Existing draft invoice(s) found for the selected cleaning jobs'
              : 'An existing draft invoice was found for this cleaning job'
          }
          description={
            <>
              {hasMultipleJobs
                ? 'Continuing will create a single invoice covering all selected cleaning jobs and will void the existing draft invoice(s) listed below once saved.'
                : 'Continuing will create a new invoice and will void the existing draft invoice(s) listed below once saved.'}
              {hasOtherDraftJobs ? (
                <>
                  {' '}
                  <strong>
                    At least one draft also includes cleaning jobs outside your current selection,
                    which will become uninvoiced if voided.
                  </strong>
                </>
              ) : null}
            </>
          }
        />
      )}
      <Table<ExistingJobInvoice>
        size="small"
        rowKey="id"
        pagination={false}
        scroll={{ x: 'max-content' }}
        dataSource={rows}
        columns={columns}
      />
    </Modal>
  )
```
   - Replace with:
```tsx
  const hasNonDraft = rows.some((row) => row.status_id !== DRAFT_STATUS_ID)
  const canVoidDrafts = !hasNonDraft && onProceedAnyway !== undefined
  const canExcludeSent =
    hasNonDraft && remainingJobCount > 0 && onExcludeSentAndProceed !== undefined
  const singleDraft = !hasNonDraft && rows.length === 1 ? rows[0] : undefined

  const proceedLabel = rows.length === 1 ? 'Void draft & continue' : 'Void drafts & continue'

  return (
    <Modal
      open={open}
      width={800}
      title={rows.length === 1 ? 'Existing invoice found' : 'Existing invoices found'}
      onCancel={onClose}
      footer={
        <Space wrap>
          <Button onClick={onClose}>Close</Button>
          {singleDraft ? (
            <Link to={`/invoices/edit/${singleDraft.id}`} target="_blank" rel="noopener noreferrer">
              <Button>Edit existing draft</Button>
            </Link>
          ) : null}
          {canExcludeSent ? (
            <Button type="primary" onClick={onExcludeSentAndProceed}>
              {`Exclude Sent/Paid jobs & continue (${String(remainingJobCount)} remaining)`}
            </Button>
          ) : null}
          {canVoidDrafts ? (
            <Button type="primary" onClick={onProceedAnyway}>
              {proceedLabel}
            </Button>
          ) : null}
        </Space>
      }
    >
      <ExistingInvoicesNotice
        invoices={rows}
        jobLabels={jobLabels}
        checkedJobCount={checkedJobCount}
        remainingJobCount={remainingJobCount}
        canExcludeSent={canExcludeSent}
      />
    </Modal>
  )
```

6. **Edit `src/shared/recurring-job/ScheduleNextCleaningJob.tsx` to support `afterScheduledAction` and `secondaryAction` when `!canSchedule`.**
   - Find (anchor line `  onEditNavigate?: () => void`):
```tsx
  onScheduled?: (newJobId: string) => void
  onEditNavigate?: () => void
  secondaryAction?: ReactNode
}
```
   - Replace with:
```tsx
  onScheduled?: (newJobId: string) => void
  onEditNavigate?: () => void
  secondaryAction?: ReactNode
  /** Optional actions rendered below the confirmation alert once scheduled. */
  afterScheduledAction?: ReactNode
}
```
   - Find (anchor line `  onEditNavigate,`):
```tsx
  onScheduled,
  onEditNavigate,
  secondaryAction,
}: ScheduleNextCleaningJobProps) {
```
   - Replace with:
```tsx
  onScheduled,
  onEditNavigate,
  secondaryAction,
  afterScheduledAction,
}: ScheduleNextCleaningJobProps) {
```
   - Find (anchor line `      {scheduledId !== null ? (`):
```tsx
      {scheduledId !== null ? (
        <Alert
          type="success"
          showIcon
          icon={<CheckCircleOutlined />}
          message={
            createdJobId !== null
              ? 'Next cleaning job scheduled.'
              : 'The next cleaning job is already scheduled.'
          }
          description={
            <Flex vertical gap={6}>
              <span>Cleaners are left unassigned by default.</span>
              <Link to={`/cleaning-jobs/edit/${scheduledId}`} onClick={onEditNavigate}>
                <Space size={4}>
                  <EditOutlined />
                  <span>Edit next cleaning job</span>
                </Space>
              </Link>
            </Flex>
          }
        />
      ) : !canSchedule ? (
        <Typography.Text type="secondary">No next cleaning job scheduled yet.</Typography.Text>
      ) : (
```
   - Replace with:
```tsx
      {scheduledId !== null ? (
        <Flex vertical gap={12}>
          <Alert
            type="success"
            showIcon
            icon={<CheckCircleOutlined />}
            message={
              createdJobId !== null
                ? 'Next cleaning job scheduled.'
                : 'The next cleaning job is already scheduled.'
            }
            description={
              <Flex vertical gap={6}>
                <span>Cleaners are left unassigned by default.</span>
                <Link to={`/cleaning-jobs/edit/${scheduledId}`} onClick={onEditNavigate}>
                  <Space size={4}>
                    <EditOutlined />
                    <span>Edit next cleaning job</span>
                  </Space>
                </Link>
              </Flex>
            }
          />
          {afterScheduledAction}
        </Flex>
      ) : !canSchedule ? (
        <Flex vertical gap={12}>
          <Typography.Text type="secondary">No next cleaning job scheduled yet.</Typography.Text>
          {secondaryAction}
        </Flex>
      ) : (
```

7. **Edit `src/shared/recurring-job/ScheduleNextCleaningJob.test.tsx` to cover `afterScheduledAction` and `secondaryAction` when `!canSchedule`.**
   - Find (anchor line `    expect(screen.getByLabelText('Next date and time')).toBeInTheDocument()`):
```tsx
    expect(screen.getByLabelText('Next date and time')).toBeInTheDocument()
  })
})
```
   - Replace with:
```tsx
    expect(screen.getByLabelText('Next date and time')).toBeInTheDocument()
  })

  it('renders afterScheduledAction after scheduling and secondaryAction when canSchedule is false', async () => {
    vi.mocked(scheduleNextCleaningJob).mockResolvedValueOnce('new-job-101')
    const { rerender } = render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule
          afterScheduledAction={<button type="button">Continue to invoice</button>}
        />
      </MemoryRouter>,
    )

    await userEvent.click(screen.getByRole('button', { name: /Schedule next clean/ }))
    expect(await screen.findByRole('button', { name: 'Continue to invoice' })).toBeInTheDocument()

    rerender(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule={false}
          secondaryAction={<button type="button">Dismiss</button>}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('No next cleaning job scheduled yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument()
  })
})
```

**Gate (Phase 1):**
```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/shared/invoice-check/ src/shared/recurring-job/
```
**Expect:** Zero lint or TypeScript errors, and all tests in `src/shared/invoice-check/` and `src/shared/recurring-job/` pass.

---

### Phase 2: Build `src/shared/post-done-checks/`

8. **Create `src/shared/post-done-checks/postDoneTypes.ts`.**

```ts
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import type { RecurringJobCheckRecord } from '@/shared/recurring-job/recurringTypes'
import { shouldPromptAfterDone } from '@/shared/recurring-job/suggestNextSchedule'

export type PostDoneStepKey = 'invoice' | 'schedule'

/** Cleaning job details required by post-Done checks (invoice prefill + recurring schedule). */
export interface PostDoneJobContext {
  id: string
  company_id: string
  client_id: string
  client_name: string | null
  address: string | null
  description: string
  rate: number
  schedule: string
  cleaning_types: { name: string }[]
  recurring: RecurringJobCheckRecord | null
}

export interface PostDoneCheckState {
  job: PostDoneJobContext
  existingInvoices: ExistingJobInvoice[]
  steps: PostDoneStepKey[]
}

export interface PostDoneCheckOptions {
  /** Called when all post-Done checks finish or the user dismisses the modal. */
  onComplete?: () => void
  /** Called when the user navigates directly from a modal action (skips `onComplete`). */
  onNavigate?: () => void
}

export interface ResolvePostDoneStepsInput {
  canCreateInvoice: boolean
  job: PostDoneJobContext
  existingInvoices: readonly ExistingJobInvoice[]
  timeZone: string
  now?: Date
}

/**
 * Determines which post-Done steps apply for a completed cleaning job:
 * 1. `'invoice'` when the user may create invoices, the job belongs to a company, and no existing
 *    Sent/Paid invoice blocks invoice creation (0 matches or Drafts only).
 * 2. `'schedule'` when the job is recurring, has no next clean scheduled, and falls within its
 *    `effective_period`.
 */
export function resolvePostDoneSteps({
  canCreateInvoice,
  job,
  existingInvoices,
  timeZone,
  now = new Date(),
}: ResolvePostDoneStepsInput): PostDoneStepKey[] {
  const steps: PostDoneStepKey[] = []

  const hasBlockingInvoice = existingInvoices.some(
    (invoice) => invoice.status_id !== DRAFT_STATUS_ID,
  )
  if (canCreateInvoice && job.company_id !== '' && !hasBlockingInvoice) {
    steps.push('invoice')
  }

  if (
    job.recurring !== null &&
    shouldPromptAfterDone(
      job.schedule,
      job.recurring.recurring_types.code,
      job.recurring.effective_period,
      job.recurring.next_cleaning_job_id,
      timeZone,
      now,
    )
  ) {
    steps.push('schedule')
  }

  return steps
}
```

9. **Create `src/shared/post-done-checks/postDoneTypes.test.ts`.**

```ts
import { describe, expect, it } from 'vitest'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import {
  resolvePostDoneSteps,
  type PostDoneJobContext,
} from '@/shared/post-done-checks/postDoneTypes'

function makeJob(overrides: Partial<PostDoneJobContext> = {}): PostDoneJobContext {
  return {
    id: 'j1',
    company_id: 'co1',
    client_id: 'c1',
    client_name: 'Ada Lovelace',
    address: '12 Maple Ridge',
    description: 'Deep clean',
    rate: 150,
    schedule: '2026-01-10T09:00:00Z',
    cleaning_types: [{ name: 'Deep' }],
    recurring: null,
    ...overrides,
  }
}

const RECURRING = {
  id: 'r1',
  cleaning_job_id: 'j1',
  recurring_type_id: 'rt-w',
  effective_period: null,
  next_cleaning_job_id: null,
  recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
  cleaning_jobs: { id: 'j1', schedule: '2026-01-10T09:00:00Z', clients: { name: 'Ada Lovelace' } },
}

const DRAFT_INVOICE: ExistingJobInvoice = {
  id: 'inv-1',
  invoice_number: 'TT-20260110-01',
  invoice_date: '2026-01-10',
  due_date: null,
  bill_to_name: 'Ada Lovelace',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 150,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
  cleaning_job_ids: ['j1'],
  total_job_count: 1,
}

const SENT_INVOICE: ExistingJobInvoice = {
  ...DRAFT_INVOICE,
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
}

describe('resolvePostDoneSteps', () => {
  it('includes both invoice and schedule when eligible for both', () => {
    expect(
      resolvePostDoneSteps({
        canCreateInvoice: true,
        job: makeJob({ recurring: RECURRING }),
        existingInvoices: [],
        timeZone: 'UTC',
      }),
    ).toEqual(['invoice', 'schedule'])
  })

  it('includes invoice when only draft invoices exist and omits it when Sent/Paid exists', () => {
    expect(
      resolvePostDoneSteps({
        canCreateInvoice: true,
        job: makeJob(),
        existingInvoices: [DRAFT_INVOICE],
        timeZone: 'UTC',
      }),
    ).toEqual(['invoice'])

    expect(
      resolvePostDoneSteps({
        canCreateInvoice: true,
        job: makeJob({ recurring: RECURRING }),
        existingInvoices: [SENT_INVOICE],
        timeZone: 'UTC',
      }),
    ).toEqual(['schedule'])
  })

  it('skips invoice without permission and skips schedule when already scheduled or expired', () => {
    expect(
      resolvePostDoneSteps({
        canCreateInvoice: false,
        job: makeJob({ recurring: { ...RECURRING, next_cleaning_job_id: 'j2' } }),
        existingInvoices: [],
        timeZone: 'UTC',
      }),
    ).toEqual([])

    expect(
      resolvePostDoneSteps({
        canCreateInvoice: true,
        job: makeJob({
          recurring: { ...RECURRING, effective_period: '[2025-01-01,2025-02-01)' },
        }),
        existingInvoices: [],
        timeZone: 'UTC',
        now: new Date('2026-01-10T12:00:00Z'),
      }),
    ).toEqual(['invoice'])
  })
})
```

10. **Create `src/shared/post-done-checks/fetchPostDoneJobContext.ts`.**

```ts
import type { PostDoneJobContext } from '@/shared/post-done-checks/postDoneTypes'
import type { RecurringTypeInfo } from '@/shared/recurring-job/recurringTypes'
import type { AppSupabaseClient } from '@/shared/supabase'

const SELECT = [
  'id',
  'schedule',
  'rate',
  'description',
  'client_id',
  'property_id',
  'clients(name, company_id)',
  'cleaning_job_cleaning_types(cleaning_types(name))',
  'recurring_cleaning_jobs!recurring_cleaning_jobs_cleaning_job_id_fkey(id, cleaning_job_id, recurring_type_id, effective_period, next_cleaning_job_id, recurring_types(id, code, name, color_motif))',
].join(', ')

interface RawRecurringRow {
  id: string
  cleaning_job_id: string
  recurring_type_id: string
  effective_period: string | null
  next_cleaning_job_id: string | null
  recurring_types: RecurringTypeInfo
}

interface RawPostDoneJobRow {
  id: string
  schedule: string
  rate: number
  description: string | null
  client_id: string
  property_id: string
  clients: { name: string; company_id: string } | null
  cleaning_job_cleaning_types: { cleaning_types: { name: string } | null }[]
  recurring_cleaning_jobs: RawRecurringRow | RawRecurringRow[] | null
}

/**
 * Fetches the completed cleaning job's invoice-prefill details, complete property address, and
 * recurring scheduling metadata in one query plus one address RPC.
 */
export async function fetchPostDoneJobContext(
  client: AppSupabaseClient,
  cleaningJobId: string,
): Promise<PostDoneJobContext> {
  const { data, error } = await client
    .from('cleaning_jobs')
    .select(SELECT)
    .eq('id', cleaningJobId)
    .maybeSingle()

  if (error) throw new Error(error.message)
  const row = data as unknown as RawPostDoneJobRow | null
  if (!row) throw new Error('Cleaning job not found')

  const { data: address, error: addressError } = await client.rpc(
    'get_complete_address_for_property_id',
    { p_property_id: row.property_id },
  )
  if (addressError) throw new Error(addressError.message)

  const recurringRaw = Array.isArray(row.recurring_cleaning_jobs)
    ? (row.recurring_cleaning_jobs[0] ?? null)
    : row.recurring_cleaning_jobs

  const clientName = row.clients?.name ?? null

  return {
    id: row.id,
    company_id: row.clients?.company_id ?? '',
    client_id: row.client_id,
    client_name: clientName,
    address,
    description: row.description ?? '',
    rate: row.rate,
    schedule: row.schedule,
    cleaning_types: row.cleaning_job_cleaning_types.flatMap((entry) =>
      entry.cleaning_types ? [entry.cleaning_types] : [],
    ),
    recurring: recurringRaw
      ? {
          id: recurringRaw.id,
          cleaning_job_id: recurringRaw.cleaning_job_id,
          recurring_type_id: recurringRaw.recurring_type_id,
          effective_period: recurringRaw.effective_period,
          next_cleaning_job_id: recurringRaw.next_cleaning_job_id,
          recurring_types: recurringRaw.recurring_types,
          cleaning_jobs: {
            id: row.id,
            schedule: row.schedule,
            clients: clientName !== null ? { name: clientName } : null,
          },
        }
      : null,
  }
}
```

11. **Create `src/shared/post-done-checks/fetchPostDoneJobContext.test.ts`.**

```ts
import { describe, expect, it, vi } from 'vitest'
import { fetchPostDoneJobContext } from '@/shared/post-done-checks/fetchPostDoneJobContext'
import type { AppSupabaseClient } from '@/shared/supabase'

function mockClient(
  jobResult: { data: unknown; error: { message: string } | null },
  addressResult: { data: string | null; error: { message: string } | null } = {
    data: '12 Maple Ridge',
    error: null,
  },
) {
  const maybeSingle = vi.fn().mockResolvedValue(jobResult)
  const eq = vi.fn().mockReturnValue({ maybeSingle })
  const select = vi.fn().mockReturnValue({ eq })
  const from = vi.fn().mockReturnValue({ select })
  const rpc = vi.fn().mockResolvedValue(addressResult)
  return { client: { from, rpc } as unknown as AppSupabaseClient, from, eq, rpc }
}

describe('fetchPostDoneJobContext', () => {
  it('loads job invoice prefill fields, complete address, and normalized recurring metadata', async () => {
    const { client, from, eq, rpc } = mockClient({
      data: {
        id: 'j1',
        schedule: '2026-01-10T09:00:00Z',
        rate: 150,
        description: 'Deep clean',
        client_id: 'c1',
        property_id: 'p1',
        clients: { name: 'Ada Lovelace', company_id: 'co1' },
        cleaning_job_cleaning_types: [
          { cleaning_types: { name: 'Deep' } },
          { cleaning_types: null },
        ],
        recurring_cleaning_jobs: [
          {
            id: 'r1',
            cleaning_job_id: 'j1',
            recurring_type_id: 'rt-w',
            effective_period: '[2026-01-01,2026-03-31]',
            next_cleaning_job_id: null,
            recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
          },
        ],
      },
      error: null,
    })

    const result = await fetchPostDoneJobContext(client, 'j1')

    expect(from).toHaveBeenCalledWith('cleaning_jobs')
    expect(eq).toHaveBeenCalledWith('id', 'j1')
    expect(rpc).toHaveBeenCalledWith('get_complete_address_for_property_id', { p_property_id: 'p1' })
    expect(result).toEqual({
      id: 'j1',
      company_id: 'co1',
      client_id: 'c1',
      client_name: 'Ada Lovelace',
      address: '12 Maple Ridge',
      description: 'Deep clean',
      rate: 150,
      schedule: '2026-01-10T09:00:00Z',
      cleaning_types: [{ name: 'Deep' }],
      recurring: {
        id: 'r1',
        cleaning_job_id: 'j1',
        recurring_type_id: 'rt-w',
        effective_period: '[2026-01-01,2026-03-31]',
        next_cleaning_job_id: null,
        recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
        cleaning_jobs: {
          id: 'j1',
          schedule: '2026-01-10T09:00:00Z',
          clients: { name: 'Ada Lovelace' },
        },
      },
    })
  })

  it('throws when the job is missing or either request errors', async () => {
    const missing = mockClient({ data: null, error: null })
    await expect(fetchPostDoneJobContext(missing.client, 'j1')).rejects.toThrow(
      'Cleaning job not found',
    )

    const jobErr = mockClient({ data: null, error: { message: 'db down' } })
    await expect(fetchPostDoneJobContext(jobErr.client, 'j1')).rejects.toThrow('db down')

    const addrErr = mockClient(
      {
        data: {
          id: 'j1',
          schedule: '2026-01-10T09:00:00Z',
          rate: 100,
          description: null,
          client_id: 'c1',
          property_id: 'p1',
          clients: null,
          cleaning_job_cleaning_types: [],
          recurring_cleaning_jobs: null,
        },
        error: null,
      },
      { data: null, error: { message: 'address rpc failed' } },
    )
    await expect(fetchPostDoneJobContext(addrErr.client, 'j1')).rejects.toThrow(
      'address rpc failed',
    )
  })
})
```

12. **Create `src/shared/post-done-checks/PostDoneInvoiceStep.tsx`.**

```tsx
import { FileTextOutlined } from '@ant-design/icons'
import { Button, Flex, Space, Typography } from 'antd'
import { Link } from 'react-router'
import { ExistingInvoicesNotice } from '@/shared/invoice-check/ExistingInvoicesNotice'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'

export interface PostDoneInvoiceStepProps {
  existingInvoices: ExistingJobInvoice[]
  hasNextStep: boolean
  onGenerate: () => void
  onSkip: () => void
  onDismiss: () => void
}

/**
 * Step 1 of the post-Done checks modal: asks whether to generate an invoice for the completed
 * cleaning job (or replace an existing draft invoice when one already exists).
 */
export function PostDoneInvoiceStep({
  existingInvoices,
  hasNextStep,
  onGenerate,
  onSkip,
  onDismiss,
}: PostDoneInvoiceStepProps) {
  const hasDrafts = existingInvoices.length > 0
  const singleDraft = existingInvoices.length === 1 ? existingInvoices[0] : undefined
  const generateLabel = hasDrafts
    ? existingInvoices.length === 1
      ? 'Void draft & generate invoice'
      : 'Void drafts & generate invoice'
    : hasNextStep
      ? 'Yes, generate invoice'
      : 'Generate invoice'

  return (
    <Flex vertical gap={12}>
      {hasDrafts ? (
        <ExistingInvoicesNotice invoices={existingInvoices} checkedJobCount={1} />
      ) : null}

      <Typography.Text>
        {hasDrafts
          ? 'Do you want to void the existing draft and generate a new invoice for this cleaning job?'
          : 'Do you want to generate an invoice for this cleaning job?'}
      </Typography.Text>

      {hasNextStep ? (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Choosing yes will open the new invoice form right after the next step.
        </Typography.Text>
      ) : null}

      <Space wrap>
        <Button type="primary" icon={<FileTextOutlined />} onClick={onGenerate}>
          {generateLabel}
        </Button>
        {singleDraft ? (
          <Link to={`/invoices/edit/${singleDraft.id}`} target="_blank" rel="noopener noreferrer">
            <Button>Edit existing draft</Button>
          </Link>
        ) : null}
        {hasNextStep ? <Button onClick={onSkip}>Skip</Button> : null}
        <Button onClick={onDismiss}>Dismiss</Button>
      </Space>
    </Flex>
  )
}
```

13. **Create `src/shared/post-done-checks/PostDoneInvoiceStep.test.tsx`.**

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { PostDoneInvoiceStep } from '@/shared/post-done-checks/PostDoneInvoiceStep'

const DRAFT: ExistingJobInvoice = {
  id: 'f1000000-0000-0000-0000-000000000001',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: null,
  bill_to_name: 'Xavier Ashby',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 150,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
  cleaning_job_ids: ['j1'],
  total_job_count: 1,
}

describe('PostDoneInvoiceStep', () => {
  it('asks to generate an invoice and omits Skip when there is no next step', async () => {
    const onGenerate = vi.fn()
    const onDismiss = vi.fn()
    render(
      <MemoryRouter>
        <PostDoneInvoiceStep
          existingInvoices={[]}
          hasNextStep={false}
          onGenerate={onGenerate}
          onSkip={vi.fn()}
          onDismiss={onDismiss}
        />
      </MemoryRouter>,
    )

    expect(
      screen.getByText('Do you want to generate an invoice for this cleaning job?'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: /Generate invoice/i }))
    expect(onGenerate).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('shows Skip and next-step hint when a schedule step follows', async () => {
    const onSkip = vi.fn()
    render(
      <MemoryRouter>
        <PostDoneInvoiceStep
          existingInvoices={[]}
          hasNextStep
          onGenerate={vi.fn()}
          onSkip={onSkip}
          onDismiss={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('button', { name: /Yes, generate invoice/i })).toBeInTheDocument()
    expect(screen.getByText(/right after the next step/i)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(onSkip).toHaveBeenCalledTimes(1)
  })

  it('renders ExistingInvoicesNotice and Edit existing draft when a draft exists', () => {
    render(
      <MemoryRouter>
        <PostDoneInvoiceStep
          existingInvoices={[DRAFT]}
          hasNextStep
          onGenerate={vi.fn()}
          onSkip={vi.fn()}
          onDismiss={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(
      screen.getByText('An existing draft invoice was found for this cleaning job'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit existing draft' })).toHaveAttribute(
      'href',
      `/invoices/edit/${DRAFT.id}`,
    )
    expect(
      screen.getByRole('button', { name: /Void draft & generate invoice/i }),
    ).toBeInTheDocument()
  })
})
```

14. **Create `src/shared/post-done-checks/PostDoneChecksModal.tsx`.**

```tsx
import { FileTextOutlined } from '@ant-design/icons'
import { Alert, Button, Flex, Modal, Space, Steps, Typography, theme } from 'antd'
import { useState } from 'react'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { formatEffectivePeriod } from '@/shared/date-range/dateRange'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import { appendReplaceDraftsParams } from '@/shared/invoice-check/replaceDraftsUrl'
import { PostDoneInvoiceStep } from '@/shared/post-done-checks/PostDoneInvoiceStep'
import type { PostDoneCheckState } from '@/shared/post-done-checks/postDoneTypes'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'
import { formatSchedule } from '@/shared/time-zone/timeZone'

export interface PostDoneChecksModalProps {
  state: PostDoneCheckState | null
  timeZone: string
  canSchedule: boolean
  invoiceUrl: string | null
  onDismiss: () => void
  onNavigateToInvoice: (url: string) => void
  onEditNextJobNavigate: () => void
}

interface BodyProps extends Omit<PostDoneChecksModalProps, 'state'> {
  state: PostDoneCheckState
}

function PostDoneChecksBody({
  state,
  timeZone,
  canSchedule,
  invoiceUrl,
  onDismiss,
  onNavigateToInvoice,
  onEditNextJobNavigate,
}: BodyProps) {
  const { token } = theme.useToken()
  const [stepIndex, setStepIndex] = useState(0)
  const [wantsInvoice, setWantsInvoice] = useState(false)
  const [scheduledJobId, setScheduledJobId] = useState<string | null>(null)

  const { job, existingInvoices, steps } = state
  const activeStep = steps[stepIndex] ?? steps[0]
  const hasScheduleStep = steps.includes('schedule')

  const resolvedInvoiceUrl =
    invoiceUrl !== null
      ? existingInvoices.length > 0
        ? appendReplaceDraftsParams(invoiceUrl, existingInvoices)
        : invoiceUrl
      : null

  const stepItems = steps.map((stepKey, index) => {
    const isCurrent = index === stepIndex
    const isDone =
      (stepKey === 'invoice' && index < stepIndex) ||
      (stepKey === 'schedule' && scheduledJobId !== null)
    return {
      title: stepKey === 'invoice' ? 'Generate invoice' : 'Schedule next clean',
      description:
        stepKey === 'invoice' && index < stepIndex
          ? wantsInvoice
            ? 'Queued'
            : 'Skipped'
          : undefined,
      status: isDone ? ('finish' as const) : isCurrent ? ('process' as const) : ('wait' as const),
    }
  })

  return (
    <Flex vertical gap={16}>
      <Steps size="small" responsive={false} current={stepIndex} items={stepItems} />

      <Flex
        vertical
        gap={4}
        style={{
          padding: '10px 12px',
          borderRadius: 8,
          background: token.colorFillAlter,
        }}
      >
        <Flex align="center" gap={8} wrap>
          <Typography.Text strong>{job.client_name ?? 'Cleaning job'}</Typography.Text>
          <Typography.Text type="secondary">{formatCad(job.rate)}</Typography.Text>
          {job.recurring ? (
            <ColorMotifTag motif={job.recurring.recurring_types.color_motif}>
              {job.recurring.recurring_types.name}
            </ColorMotifTag>
          ) : null}
        </Flex>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {formatSchedule(job.schedule, timeZone)}
          {job.recurring?.effective_period
            ? ` · ${formatEffectivePeriod(job.recurring.effective_period)}`
            : ''}
        </Typography.Text>
      </Flex>

      {activeStep === 'invoice' ? (
        <PostDoneInvoiceStep
          existingInvoices={existingInvoices}
          hasNextStep={hasScheduleStep}
          onGenerate={() => {
            if (hasScheduleStep) {
              setWantsInvoice(true)
              setStepIndex(stepIndex + 1)
              return
            }
            if (resolvedInvoiceUrl) onNavigateToInvoice(resolvedInvoiceUrl)
          }}
          onSkip={() => {
            setWantsInvoice(false)
            if (hasScheduleStep) {
              setStepIndex(stepIndex + 1)
              return
            }
            onDismiss()
          }}
          onDismiss={onDismiss}
        />
      ) : null}

      {activeStep === 'schedule' && job.recurring ? (
        <Flex vertical gap={12}>
          {wantsInvoice && scheduledJobId === null ? (
            <Alert
              type="info"
              showIcon
              message="Invoice creation is queued — you will be taken to the invoice form after this step."
            />
          ) : null}
          <ScheduleNextCleaningJob
            key={job.id}
            sourceJobId={job.id}
            sourceSchedule={job.schedule}
            clientName={job.client_name ?? undefined}
            recurringType={job.recurring.recurring_types}
            effectivePeriod={job.recurring.effective_period}
            nextCleaningJobId={scheduledJobId ?? job.recurring.next_cleaning_job_id}
            timeZone={timeZone}
            canSchedule={canSchedule}
            showSummary={false}
            onScheduled={(newJobId) => {
              setScheduledJobId(newJobId)
            }}
            onEditNavigate={onEditNextJobNavigate}
            secondaryAction={
              <Space wrap>
                {stepIndex > 0 ? (
                  <Button
                    onClick={() => {
                      setStepIndex(stepIndex - 1)
                    }}
                  >
                    Back
                  </Button>
                ) : null}
                {wantsInvoice && resolvedInvoiceUrl ? (
                  <Button
                    onClick={() => {
                      onNavigateToInvoice(resolvedInvoiceUrl)
                    }}
                  >
                    Skip & go to invoice
                  </Button>
                ) : null}
                <Button onClick={onDismiss}>Dismiss</Button>
              </Space>
            }
            afterScheduledAction={
              <Space wrap>
                {wantsInvoice && resolvedInvoiceUrl ? (
                  <Button
                    type="primary"
                    icon={<FileTextOutlined />}
                    onClick={() => {
                      onNavigateToInvoice(resolvedInvoiceUrl)
                    }}
                  >
                    Continue to invoice
                  </Button>
                ) : null}
                <Button type={wantsInvoice ? 'default' : 'primary'} onClick={onDismiss}>
                  {wantsInvoice ? 'Dismiss' : 'Done'}
                </Button>
              </Space>
            }
          />
        </Flex>
      ) : null}
    </Flex>
  )
}

/**
 * Multi-step post-Done checks modal with an Ant Design stepper:
 * 1. Optional invoice creation (with existing draft check).
 * 2. Optional next recurring cleaning job scheduling.
 * May be dismissed at any point.
 */
export function PostDoneChecksModal({
  state,
  timeZone,
  canSchedule,
  invoiceUrl,
  onDismiss,
  onNavigateToInvoice,
  onEditNextJobNavigate,
}: PostDoneChecksModalProps) {
  const showWideForDraftTable =
    state !== null && state.steps[0] === 'invoice' && state.existingInvoices.length > 0

  return (
    <Modal
      open={state !== null}
      width={showWideForDraftTable ? 760 : 560}
      title="Post-completion checks"
      footer={null}
      destroyOnHidden
      onCancel={onDismiss}
    >
      {state ? (
        <PostDoneChecksBody
          key={state.job.id}
          state={state}
          timeZone={timeZone}
          canSchedule={canSchedule}
          invoiceUrl={invoiceUrl}
          onDismiss={onDismiss}
          onNavigateToInvoice={onNavigateToInvoice}
          onEditNextJobNavigate={onEditNextJobNavigate}
        />
      ) : null}
    </Modal>
  )
}
```

15. **Create `src/shared/post-done-checks/PostDoneChecksModal.test.tsx`.**

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { PostDoneChecksModal } from '@/shared/post-done-checks/PostDoneChecksModal'
import type { PostDoneCheckState } from '@/shared/post-done-checks/postDoneTypes'
import { scheduleNextCleaningJob } from '@/shared/recurring-job/scheduleNextJob'

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/recurring-job/scheduleNextJob', () => ({
  scheduleNextCleaningJob: vi.fn(),
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => vi.fn(),
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const { default: dayjs } = await import('dayjs')
  return {
    ...antd,
    DatePicker: ({
      id,
      value,
      onChange,
    }: {
      id?: string
      value?: Dayjs
      onChange?: (next: Dayjs | null) => void
    }) => (
      <input
        id={id}
        value={value ? value.format('YYYY-MM-DD HH:mm') : ''}
        onChange={(event) => {
          onChange?.(event.target.value ? dayjs(event.target.value) : null)
        }}
      />
    ),
  }
})

const DRAFT_ID = 'f1000000-0000-0000-0000-000000000001'
const DRAFT_INVOICE: ExistingJobInvoice = {
  id: DRAFT_ID,
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: null,
  bill_to_name: 'Marlow Fenwick',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 180,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
  cleaning_job_ids: ['j1'],
  total_job_count: 1,
}

function makeState(overrides: Partial<PostDoneCheckState> = {}): PostDoneCheckState {
  return {
    job: {
      id: 'j1',
      company_id: 'co1',
      client_id: 'c1',
      client_name: 'Marlow Fenwick',
      address: '12 Maple Ridge',
      description: 'Weekly clean',
      rate: 180,
      schedule: '2026-12-20T16:00:00Z',
      cleaning_types: [{ name: 'Standard' }],
      recurring: {
        id: 'r1',
        cleaning_job_id: 'j1',
        recurring_type_id: 'rt-w',
        effective_period: '[2026-12-01,2027-03-31]',
        next_cleaning_job_id: null,
        recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
        cleaning_jobs: {
          id: 'j1',
          schedule: '2026-12-20T16:00:00Z',
          clients: { name: 'Marlow Fenwick' },
        },
      },
    },
    existingInvoices: [],
    steps: ['invoice', 'schedule'],
    ...overrides,
  }
}

describe('PostDoneChecksModal', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date('2026-12-21T12:00:00.000Z'))
    vi.mocked(scheduleNextCleaningJob).mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays closed when state is null', () => {
    render(
      <MemoryRouter>
        <PostDoneChecksModal
          state={null}
          timeZone="UTC"
          canSchedule
          invoiceUrl={null}
          onDismiss={vi.fn()}
          onNavigateToInvoice={vi.fn()}
          onEditNextJobNavigate={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('navigates directly to invoice on single-step invoice flow and appends replaceDrafts for drafts', async () => {
    const onNavigateToInvoice = vi.fn()
    render(
      <MemoryRouter>
        <PostDoneChecksModal
          state={makeState({
            job: { ...makeState().job, recurring: null },
            existingInvoices: [DRAFT_INVOICE],
            steps: ['invoice'],
          })}
          timeZone="UTC"
          canSchedule
          invoiceUrl="/invoices/create?jobs=j1"
          onDismiss={vi.fn()}
          onNavigateToInvoice={onNavigateToInvoice}
          onEditNextJobNavigate={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('dialog', { name: 'Post-completion checks' })).toBeInTheDocument()
    expect(screen.getByText('Generate invoice')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Void draft & generate invoice/i }))

    expect(onNavigateToInvoice).toHaveBeenCalledWith(
      `/invoices/create?jobs=j1&replaceDrafts=${DRAFT_ID}&replaceDraftNumbers=TT-20261201-01`,
    )
  })

  it('shows stepper with both steps, queues invoice into Step 2, schedules next clean, and continues to invoice', async () => {
    vi.mocked(scheduleNextCleaningJob).mockResolvedValueOnce('j2')
    const onNavigateToInvoice = vi.fn()

    render(
      <MemoryRouter>
        <PostDoneChecksModal
          state={makeState()}
          timeZone="UTC"
          canSchedule
          invoiceUrl="/invoices/create?jobs=j1"
          onDismiss={vi.fn()}
          onNavigateToInvoice={onNavigateToInvoice}
          onEditNextJobNavigate={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('Generate invoice')).toBeInTheDocument()
    expect(screen.getByText('Schedule next clean')).toBeInTheDocument()
    expect(screen.getByText('Marlow Fenwick')).toBeInTheDocument()
    expect(screen.getByText('Weekly')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Yes, generate invoice/i }))

    expect(screen.getByText('Queued')).toBeInTheDocument()
    expect(
      screen.getByText(/Invoice creation is queued — you will be taken to the invoice form/i),
    ).toBeInTheDocument()
    expect(onNavigateToInvoice).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: /Schedule next clean/i }))
    expect(await screen.findByText('Next cleaning job scheduled.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Continue to invoice/i }))
    expect(onNavigateToInvoice).toHaveBeenCalledWith('/invoices/create?jobs=j1')
  })

  it('allows skipping Step 1, going Back from Step 2, and dismissing the modal', async () => {
    const onDismiss = vi.fn()
    render(
      <MemoryRouter>
        <PostDoneChecksModal
          state={makeState()}
          timeZone="UTC"
          canSchedule
          invoiceUrl="/invoices/create?jobs=j1"
          onDismiss={onDismiss}
          onNavigateToInvoice={vi.fn()}
          onEditNextJobNavigate={vi.fn()}
        />
      </MemoryRouter>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByText('Skipped')).toBeInTheDocument()
    expect(screen.getByLabelText('Next date and time')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(
      screen.getByText('Do you want to generate an invoice for this cleaning job?'),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })
})
```

16. **Create `src/shared/post-done-checks/usePostDoneChecks.ts`.**

```ts
import { useCan } from '@refinedev/core'
import { App } from 'antd'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { fetchInvoicesForCleaningJobs } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { buildCreateInvoiceUrlFromJobs } from '@/shared/invoice-prefill/invoicePrefill'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
import { fetchPostDoneJobContext } from '@/shared/post-done-checks/fetchPostDoneJobContext'
import type { PostDoneChecksModalProps } from '@/shared/post-done-checks/PostDoneChecksModal'
import {
  resolvePostDoneSteps,
  type PostDoneCheckOptions,
  type PostDoneCheckState,
} from '@/shared/post-done-checks/postDoneTypes'
import { supabase } from '@/shared/supabase'

/**
 * Reusable post-Done check pipeline for cleaning jobs:
 * 1. Invoice generation prompt (skipped if user lacks `invoices:create` or a Sent/Paid invoice exists).
 * 2. Recurring next-clean scheduling prompt (skipped if non-recurring, already scheduled, or outside
 *    `effective_period`).
 */
export function usePostDoneChecks(timeZone: string) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  const jobPrefillOptions = useJobInvoicePrefillOptions()

  const [pendingState, setPendingState] = useState<PostDoneCheckState | null>(null)
  const callbacksRef = useRef<PostDoneCheckOptions>({})
  const inFlightRef = useRef(false)

  const closeAndFinish = useCallback(() => {
    setPendingState(null)
    const onComplete = callbacksRef.current.onComplete
    callbacksRef.current = {}
    onComplete?.()
  }, [])

  const closeForNavigate = useCallback(() => {
    setPendingState(null)
    const onNavigate = callbacksRef.current.onNavigate
    callbacksRef.current = {}
    onNavigate?.()
  }, [])

  const onNavigateToInvoice = useCallback(
    (url: string) => {
      closeForNavigate()
      void navigate(url)
    },
    [closeForNavigate, navigate],
  )

  const runPostDoneChecks = useCallback(
    async (cleaningJobId: string, options: PostDoneCheckOptions = {}) => {
      if (inFlightRef.current) return
      inFlightRef.current = true
      try {
        const allowInvoice = canCreateInvoice?.can === true
        const [job, existingInvoices] = await Promise.all([
          fetchPostDoneJobContext(supabase, cleaningJobId),
          allowInvoice
            ? fetchInvoicesForCleaningJobs(supabase, [cleaningJobId])
            : Promise.resolve([]),
        ])

        const steps = resolvePostDoneSteps({
          canCreateInvoice: allowInvoice,
          job,
          existingInvoices,
          timeZone,
        })

        if (steps.length > 0) {
          callbacksRef.current = options
          setPendingState({ job, existingInvoices, steps })
          return
        }
        options.onComplete?.()
      } catch (err) {
        void message.error(
          err instanceof Error ? err.message : 'Could not run post-completion checks.',
        )
        options.onComplete?.()
      } finally {
        inFlightRef.current = false
      }
    },
    [canCreateInvoice?.can, message, timeZone],
  )

  const invoiceUrl = useMemo(
    () =>
      pendingState
        ? buildCreateInvoiceUrlFromJobs([pendingState.job], { ...jobPrefillOptions, timeZone })
        : null,
    [jobPrefillOptions, pendingState, timeZone],
  )

  const modalProps: PostDoneChecksModalProps = {
    state: pendingState,
    timeZone,
    canSchedule: canCreateJob?.can === true,
    invoiceUrl,
    onDismiss: closeAndFinish,
    onNavigateToInvoice,
    onEditNextJobNavigate: closeForNavigate,
  }

  return { runPostDoneChecks, modalProps }
}
```

17. **Create `src/shared/post-done-checks/usePostDoneChecks.test.tsx`.**

```tsx
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fetchInvoicesForCleaningJobs,
  type ExistingJobInvoice,
} from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { fetchPostDoneJobContext } from '@/shared/post-done-checks/fetchPostDoneJobContext'
import type { PostDoneJobContext } from '@/shared/post-done-checks/postDoneTypes'
import { usePostDoneChecks } from '@/shared/post-done-checks/usePostDoneChecks'

const perms = vi.hoisted(() => ({ createJob: true, createInvoice: true }))
const navigate = vi.fn()
const messageError = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/post-done-checks/fetchPostDoneJobContext', () => ({
  fetchPostDoneJobContext: vi.fn(),
}))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: vi.fn(),
}))
vi.mock('@/shared/invoice-prefill/useJobInvoicePrefillOptions', () => ({
  useJobInvoicePrefillOptions: () => ({
    isLoaded: true,
    userCompanyId: 'b0000000-0000-0000-0000-000000000001',
    worksForCompanyIds: [],
  }),
}))
vi.mock('@refinedev/core', () => ({
  useCan: ({ resource }: { resource: string }) => ({
    data: { can: resource === 'invoices' ? perms.createInvoice : perms.createJob },
  }),
}))
vi.mock('react-router', () => ({
  useNavigate: () => navigate,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    App: {
      ...antd.App,
      useApp: () => ({ message: { error: messageError } }),
    },
  }
})

const wrapper = ({ children }: { children: ReactNode }) => <>{children}</>

const JOB_ID = 'e3000000-0000-0000-0000-000000000001'
const CLIENT_ID = 'e1000000-0000-0000-0000-000000000004'
const COMPANY_ID = 'b0000000-0000-0000-0000-000000000001'

function jobContext(overrides: Partial<PostDoneJobContext> = {}): PostDoneJobContext {
  return {
    id: JOB_ID,
    company_id: COMPANY_ID,
    client_id: CLIENT_ID,
    client_name: 'Ada',
    address: '12 Maple Ridge',
    description: 'Deep clean',
    rate: 150,
    schedule: '2026-01-10T09:00:00Z',
    cleaning_types: [{ name: 'Deep' }],
    recurring: {
      id: 'r1',
      cleaning_job_id: JOB_ID,
      recurring_type_id: 'rt-w',
      effective_period: null,
      next_cleaning_job_id: null,
      recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
      cleaning_jobs: { id: JOB_ID, schedule: '2026-01-10T09:00:00Z', clients: { name: 'Ada' } },
    },
    ...overrides,
  }
}

const SENT_INVOICE: ExistingJobInvoice = {
  id: 'f1000000-0000-0000-0000-000000000001',
  invoice_number: 'TT-20260110-01',
  invoice_date: '2026-01-10',
  due_date: null,
  bill_to_name: 'Ada',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 150,
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
  cleaning_job_ids: [JOB_ID],
  total_job_count: 1,
}

const DRAFT_INVOICE: ExistingJobInvoice = {
  ...SENT_INVOICE,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
}

describe('usePostDoneChecks', () => {
  beforeEach(() => {
    vi.mocked(fetchPostDoneJobContext).mockReset()
    vi.mocked(fetchInvoicesForCleaningJobs).mockReset()
    vi.mocked(fetchInvoicesForCleaningJobs).mockResolvedValue([])
    navigate.mockReset()
    messageError.mockReset()
    perms.createJob = true
    perms.createInvoice = true
  })

  it('calls onComplete immediately when neither invoice nor schedule check applies', async () => {
    vi.mocked(fetchPostDoneJobContext).mockResolvedValueOnce(jobContext({ recurring: null }))
    vi.mocked(fetchInvoicesForCleaningJobs).mockResolvedValueOnce([SENT_INVOICE])
    const onComplete = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks(JOB_ID, { onComplete })
    })

    expect(result.current.modalProps.state).toBeNull()
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('opens with both invoice and schedule steps and builds prefilled invoiceUrl', async () => {
    vi.mocked(fetchPostDoneJobContext).mockResolvedValueOnce(jobContext())
    vi.mocked(fetchInvoicesForCleaningJobs).mockResolvedValueOnce([DRAFT_INVOICE])
    const onComplete = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks(JOB_ID, { onComplete })
    })

    expect(result.current.modalProps.state?.steps).toEqual(['invoice', 'schedule'])
    expect(result.current.modalProps.state?.existingInvoices).toEqual([DRAFT_INVOICE])
    expect(result.current.modalProps.invoiceUrl).toContain(`/invoices/create?issuer=${COMPANY_ID}`)
    expect(onComplete).not.toHaveBeenCalled()

    act(() => {
      result.current.modalProps.onDismiss()
    })
    expect(result.current.modalProps.state).toBeNull()
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('skips invoice check when user lacks permission and navigates cleanly on invoice/edit action', async () => {
    perms.createInvoice = false
    vi.mocked(fetchPostDoneJobContext).mockResolvedValueOnce(jobContext())
    const onComplete = vi.fn()
    const onNavigate = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks(JOB_ID, { onComplete, onNavigate })
    })

    expect(fetchInvoicesForCleaningJobs).not.toHaveBeenCalled()
    expect(result.current.modalProps.state?.steps).toEqual(['schedule'])

    act(() => {
      result.current.modalProps.onNavigateToInvoice('/invoices/create?jobs=j1')
    })

    expect(result.current.modalProps.state).toBeNull()
    expect(onNavigate).toHaveBeenCalledTimes(1)
    expect(onComplete).not.toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith('/invoices/create?jobs=j1')
  })

  it('shows an error message and calls onComplete when fetching job context fails', async () => {
    vi.mocked(fetchPostDoneJobContext).mockRejectedValueOnce(new Error('network error'))
    const onComplete = vi.fn()
    const { result } = renderHook(() => usePostDoneChecks('UTC'), { wrapper })

    await act(async () => {
      await result.current.runPostDoneChecks(JOB_ID, { onComplete })
    })

    expect(messageError).toHaveBeenCalledWith('network error')
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(result.current.modalProps.state).toBeNull()
  })
})
```

**Gate (Phase 2):**
```bash
pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run src/shared/post-done-checks/
```
**Expect:** Zero lint or TypeScript errors, and all tests in `src/shared/post-done-checks/` pass.

---

### Phase 3: Wire callers, remove superseded `recurring-job` modal files, and update docs

18. **Edit `src/features/cleaning-jobs/pages/CleaningJobList.tsx`.**
    - Find (anchor line `import { ScheduleNextJobModal } from '@/shared/recurring-job/ScheduleNextJobModal'`):
```tsx
import { ScheduleNextJobModal } from '@/shared/recurring-job/ScheduleNextJobModal'
import { usePostDoneChecks } from '@/shared/recurring-job/usePostDoneChecks'
```
    - Replace with:
```tsx
import { PostDoneChecksModal } from '@/shared/post-done-checks/PostDoneChecksModal'
import { usePostDoneChecks } from '@/shared/post-done-checks/usePostDoneChecks'
```
    - Find (anchor line `<ScheduleNextJobModal {...postDoneModalProps} />`):
```tsx
      <ScheduleNextJobModal {...postDoneModalProps} />
```
    - Replace with:
```tsx
      <PostDoneChecksModal {...postDoneModalProps} />
```

19. **Edit `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`.**
    - Find (anchor line `vi.mock('@/shared/recurring-job/usePostDoneChecks', () => ({`):
```tsx
vi.mock('@/shared/recurring-job/usePostDoneChecks', () => ({
  usePostDoneChecks: () => ({
    runPostDoneChecks,
    modalProps: {
      record: null,
      timeZone: 'UTC',
      canSchedule: true,
      onClose: vi.fn(),
    },
  }),
}))
vi.mock('@/shared/recurring-job/ScheduleNextJobModal', () => ({
  ScheduleNextJobModal: () => null,
}))
```
    - Replace with:
```tsx
vi.mock('@/shared/post-done-checks/usePostDoneChecks', () => ({
  usePostDoneChecks: () => ({
    runPostDoneChecks,
    modalProps: {
      state: null,
      timeZone: 'UTC',
      canSchedule: true,
      invoiceUrl: null,
      onDismiss: vi.fn(),
      onNavigateToInvoice: vi.fn(),
      onEditNextJobNavigate: vi.fn(),
    },
  }),
}))
vi.mock('@/shared/post-done-checks/PostDoneChecksModal', () => ({
  PostDoneChecksModal: () => null,
}))
```

20. **Edit `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx`.**
    - Find (anchor line `import { ScheduleNextJobModal } from '@/shared/recurring-job/ScheduleNextJobModal'`):
```tsx
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'
import { ScheduleNextJobModal } from '@/shared/recurring-job/ScheduleNextJobModal'
import { usePostDoneChecks } from '@/shared/recurring-job/usePostDoneChecks'
```
    - Replace with:
```tsx
import { PostDoneChecksModal } from '@/shared/post-done-checks/PostDoneChecksModal'
import { usePostDoneChecks } from '@/shared/post-done-checks/usePostDoneChecks'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'
```
    - Find (anchor line `<ScheduleNextJobModal {...postDoneChecks.modalProps} />`):
```tsx
      <ScheduleNextJobModal {...postDoneChecks.modalProps} />
```
    - Replace with:
```tsx
      <PostDoneChecksModal {...postDoneChecks.modalProps} />
```

21. **Edit `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`.**
    - Find (anchor line `vi.mock('@/shared/recurring-job/usePostDoneChecks', () => ({`):
```tsx
vi.mock('@/shared/recurring-job/usePostDoneChecks', () => ({
  usePostDoneChecks: () => ({
    runPostDoneChecks,
    modalProps: {
      record: null,
      timeZone: 'America/Denver',
      canSchedule: true,
      onClose: vi.fn(),
    },
  }),
}))
vi.mock('@/shared/recurring-job/ScheduleNextCleaningJob', () => ({
  ScheduleNextCleaningJob: () => <div data-testid="schedule-next-cleaning-job" />,
}))
vi.mock('@/shared/recurring-job/ScheduleNextJobModal', () => ({
  ScheduleNextJobModal: () => null,
}))
```
    - Replace with:
```tsx
vi.mock('@/shared/post-done-checks/usePostDoneChecks', () => ({
  usePostDoneChecks: () => ({
    runPostDoneChecks,
    modalProps: {
      state: null,
      timeZone: 'America/Denver',
      canSchedule: true,
      invoiceUrl: null,
      onDismiss: vi.fn(),
      onNavigateToInvoice: vi.fn(),
      onEditNextJobNavigate: vi.fn(),
    },
  }),
}))
vi.mock('@/shared/recurring-job/ScheduleNextCleaningJob', () => ({
  ScheduleNextCleaningJob: () => <div data-testid="schedule-next-cleaning-job" />,
}))
vi.mock('@/shared/post-done-checks/PostDoneChecksModal', () => ({
  PostDoneChecksModal: () => null,
}))
```

22. **Remove the 6 superseded files in `src/shared/recurring-job/`.**

```bash
rm src/shared/recurring-job/ScheduleNextJobModal.tsx \
   src/shared/recurring-job/ScheduleNextJobModal.test.tsx \
   src/shared/recurring-job/usePostDoneChecks.ts \
   src/shared/recurring-job/usePostDoneChecks.test.tsx \
   src/shared/recurring-job/fetchRecurringJobForScheduleCheck.ts \
   src/shared/recurring-job/fetchRecurringJobForScheduleCheck.test.ts
```

23. **Edit `docs/architecture/0025-Recurring-Cleaning-Jobs.md` and `AGENTS.md` to reflect `src/shared/post-done-checks/`.**
    - In `docs/architecture/0025-Recurring-Cleaning-Jobs.md`, find (anchor line `- \`src/shared/recurring-job/\` provides`):
```markdown
- `src/shared/recurring-job/` provides `ScheduleNextCleaningJob` (reusable across features; pre-fills
  `+7 days`, `+14 days`, `+1 month` calendar date in preferred `timeZone`, or blank for
  `recurring`, and links to `/cleaning-jobs/edit/<nextId>`), `ScheduleNextJobModal`, and
  `usePostDoneChecks`.
- When a job transitions into `Done` from `CleaningJobList` (`CleaningJobStatusSelect`) or
  `CleaningJobEdit`, `usePostDoneChecks` checks whether the job is recurring, has no
  `next_cleaning_job_id`, and is still within `effective_period`, opening `ScheduleNextJobModal`
  when all three hold.
```
    - Replace with:
```markdown
- `src/shared/recurring-job/` provides `ScheduleNextCleaningJob` (reusable across features and
  the post-Done stepper modal; pre-fills `+7 days`, `+14 days`, `+1 month` calendar date in
  preferred `timeZone`, or blank for `recurring`, and links to `/cleaning-jobs/edit/<nextId>`).
- `src/shared/post-done-checks/` provides `usePostDoneChecks` and `PostDoneChecksModal` (an Ant
  Design stepper modal). When a job transitions into `Done` from `CleaningJobList`
  (`CleaningJobStatusSelect`) or `CleaningJobEdit`, it prompts to generate an invoice (unless a
  Sent/Paid invoice already exists or the user lacks `invoices:create`) and, when recurring and
  within `effective_period` without a `next_cleaning_job_id`, prompts to schedule the next clean.
```
    - In `AGENTS.md`, find (anchor line `    property/                  PropertyFields`):
```markdown
    property/                  PropertyFields (the property form fields) and propertyForm helpers, shared by Cleaning Jobs and Clients
    search/                    the list search box and filter helper (SearchBar, searchFilters)
```
    - Replace with:
```markdown
    post-done-checks/          multi-step post-Done modal (invoice prompt + recurring schedule) and usePostDoneChecks
    property/                  PropertyFields (the property form fields) and propertyForm helpers, shared by Cleaning Jobs and Clients
    recurring-job/             ScheduleNextCleaningJob, cadence suggestions and scheduleNextCleaningJob RPC caller
    search/                    the list search box and filter helper (SearchBar, searchFilters)
```

**Gate (Phase 3 / Final):**
```bash
pnpm format:check && pnpm lint && pnpm typecheck && VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= pnpm exec vitest run
```
**Expect:** Formatting, ESLint, `tsc -b`, and the full Vitest suite pass with zero failures and no `.env.local` required. (If Prettier complains about formatting in any newly created/edited file, run `pnpm exec prettier --write` only on the touched files and re-run the gate.)

---

## Rollback

- Revert the branch commits (or `git restore` touched files and remove `src/shared/post-done-checks/`, `src/shared/invoice-check/ExistingInvoicesNotice.*`, `src/shared/invoice-check/replaceDraftsUrl.*`) to return to `ScheduleNextJobModal` and `usePostDoneChecks` in `src/shared/recurring-job/`. No database migrations or seed files are changed.

## Conventional commits

- Branch: `feat/T3C-F115-Post-Done-Checks-Modal` (from `main`)
- PR title: `feat(web): add invoice prompt and stepper to post-Done checks modal`

1. `refactor(web): extract existing-invoices notice and schedule post-action slot`
   - Files: `src/shared/invoice-check/replaceDraftsUrl.ts`, `src/shared/invoice-check/replaceDraftsUrl.test.ts`, `src/shared/invoice-check/useInvoiceCreationCheck.ts`, `src/shared/invoice-check/ExistingInvoicesNotice.tsx`, `src/shared/invoice-check/ExistingInvoicesModal.tsx`, `src/shared/recurring-job/ScheduleNextCleaningJob.tsx`, `src/shared/recurring-job/ScheduleNextCleaningJob.test.tsx`
   - Footer: `Refs: T3C-F115`
2. `feat(web): add multi-step post-Done checks modal and hook`
   - Files: `src/shared/post-done-checks/postDoneTypes.ts`, `src/shared/post-done-checks/postDoneTypes.test.ts`, `src/shared/post-done-checks/fetchPostDoneJobContext.ts`, `src/shared/post-done-checks/fetchPostDoneJobContext.test.ts`, `src/shared/post-done-checks/PostDoneInvoiceStep.tsx`, `src/shared/post-done-checks/PostDoneInvoiceStep.test.tsx`, `src/shared/post-done-checks/PostDoneChecksModal.tsx`, `src/shared/post-done-checks/PostDoneChecksModal.test.tsx`, `src/shared/post-done-checks/usePostDoneChecks.ts`, `src/shared/post-done-checks/usePostDoneChecks.test.tsx`
   - Footer: `Refs: T3C-F115`
3. `feat(web): wire multi-step post-Done checks into cleaning job pages`
   - Files: `src/features/cleaning-jobs/pages/CleaningJobList.tsx`, `src/features/cleaning-jobs/pages/CleaningJobList.test.tsx`, `src/features/cleaning-jobs/pages/CleaningJobEdit.tsx`, `src/features/cleaning-jobs/pages/CleaningJobEdit.test.tsx`, plus deleted files `src/shared/recurring-job/ScheduleNextJobModal.tsx`, `src/shared/recurring-job/ScheduleNextJobModal.test.tsx`, `src/shared/recurring-job/usePostDoneChecks.ts`, `src/shared/recurring-job/usePostDoneChecks.test.tsx`, `src/shared/recurring-job/fetchRecurringJobForScheduleCheck.ts`, `src/shared/recurring-job/fetchRecurringJobForScheduleCheck.test.ts`
   - Footer: `Refs: T3C-F115`
4. `docs(agents): document post-Done checks module`
   - Files: `docs/architecture/0025-Recurring-Cleaning-Jobs.md`, `AGENTS.md`
   - Footer: `Refs: T3C-F115`
