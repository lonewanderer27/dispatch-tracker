import { formatInvoiceDate } from '@/shared/invoice-check/invoiceFormat'
import {
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'

export const BOOKED_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000001'
export const CONFIRMED_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000002'
export const IN_PROGRESS_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000003'
export const DONE_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000004'
export const CANCELLED_CLEANING_STATUS_ID = '10000000-0000-0000-0000-000000000005'

const CLEANING_STEP_IDS = [
  BOOKED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
] as const

const CLEANING_STEP_NAMES: Record<string, number> = {
  Booked: 0,
  Confirmed: 1,
  'In Progress': 2,
  Done: 3,
}

export type LifecycleStepKey =
  | 'booked'
  | 'confirmed'
  | 'in_progress'
  | 'done'
  | 'cancelled'
  | 'awaiting_payment'
  | 'partially_paid'
  | 'fully_paid'

export type LifecycleStepState = 'finish' | 'process' | 'wait' | 'error'

export interface LifecycleStepView {
  key: LifecycleStepKey
  title: string
  status: LifecycleStepState
  dateText?: string
}

export interface CleaningJobUpdateRecord {
  id: string
  cleaning_job_id: string
  old_status_id: string | null
  new_status_id: string
  changed_by: string | null
  created_at: string
}

export interface InvoiceUpdateRecord {
  id: string
  invoice_id: string
  old_status_id: string | null
  new_status_id: string
  changed_by: string | null
  created_at: string
}

export interface LifecycleJobSummary {
  id: string
  cleaning_status_id?: string | null
  status_name?: string | null
  created_at?: string | null
}

export interface LifecycleInvoiceSummary {
  id: string
  status_id: string
  paid_on?: string | null
  paid_amount?: number | null
  total?: number | null
  invoice_date?: string | null
}

const BASE_CLEANING_STEPS: readonly { key: LifecycleStepKey; title: string }[] = [
  { key: 'booked', title: 'Booked' },
  { key: 'confirmed', title: 'Confirmed' },
  { key: 'in_progress', title: 'In Progress' },
  { key: 'done', title: 'Done' },
]

/** Formats a timestamptz value as a calendar date in the user's time zone, e.g. "Dec 26, 2026". */
export function formatTimestampDate(timestamp: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(timestamp))
}

function resolveCleaningStepIndex(job: LifecycleJobSummary): number | null {
  if (job.cleaning_status_id) {
    const byId = CLEANING_STEP_IDS.indexOf(
      job.cleaning_status_id as (typeof CLEANING_STEP_IDS)[number],
    )
    if (byId >= 0) return byId
  }
  if (job.status_name && job.status_name in CLEANING_STEP_NAMES) {
    return CLEANING_STEP_NAMES[job.status_name] ?? null
  }
  return null
}

/** Picks the primary non-void invoice for a job (Paid > Partially Paid > Sent > Draft, newest first). */
export function pickActiveInvoice<T extends LifecycleInvoiceSummary>(
  invoices: readonly T[],
): T | null {
  const rank = (statusId: string) => {
    if (statusId === PAID_STATUS_ID) return 1
    if (statusId === PARTIALLY_PAID_STATUS_ID) return 2
    if (statusId === SENT_STATUS_ID) return 3
    if (statusId === VOID_STATUS_ID) return 5
    return 4
  }
  const active = invoices.filter((inv) => inv.status_id !== VOID_STATUS_ID)
  if (active.length === 0) return null
  return (
    [...active].sort((a, b) => {
      const rankDiff = rank(a.status_id) - rank(b.status_id)
      if (rankDiff !== 0) return rankDiff
      const dateDiff = (b.invoice_date ?? '').localeCompare(a.invoice_date ?? '')
      if (dateDiff !== 0) return dateDiff
      return b.id.localeCompare(a.id)
    })[0] ?? null
  )
}

/** Latest created_at per (jobId, cleaningStepIndex) from chronological cleaning_job_updates. */
function latestCleaningTimestampsByJob(
  updates: readonly CleaningJobUpdateRecord[],
): Map<string, Map<number, string>> {
  const byJob = new Map<string, Map<number, string>>()
  for (const row of updates) {
    const stepIndex = CLEANING_STEP_IDS.indexOf(
      row.new_status_id as (typeof CLEANING_STEP_IDS)[number],
    )
    if (stepIndex < 0) continue
    let jobMap = byJob.get(row.cleaning_job_id)
    if (!jobMap) {
      jobMap = new Map<number, string>()
      byJob.set(row.cleaning_job_id, jobMap)
    }
    const existing = jobMap.get(stepIndex)
    if (!existing || new Date(row.created_at).getTime() >= new Date(existing).getTime()) {
      jobMap.set(stepIndex, row.created_at)
    }
  }
  return byJob
}

function aggregateCleaningTimestamp(
  jobs: readonly LifecycleJobSummary[],
  byJob: Map<string, Map<number, string>>,
  stepIndex: number,
): string | undefined {
  let latest: string | undefined
  for (const job of jobs) {
    const ts = byJob.get(job.id)?.get(stepIndex)
    if (!ts) continue
    if (!latest || new Date(ts).getTime() > new Date(latest).getTime()) {
      latest = ts
    }
  }
  return latest
}

/** Latest created_at per invoice status id from chronological invoices_updates. */
function latestInvoiceStatusTimestamps(
  updates: readonly InvoiceUpdateRecord[],
): Map<string, string> {
  const byStatus = new Map<string, string>()
  for (const row of updates) {
    const existing = byStatus.get(row.new_status_id)
    if (!existing || new Date(row.created_at).getTime() >= new Date(existing).getTime()) {
      byStatus.set(row.new_status_id, row.created_at)
    }
  }
  return byStatus
}

export interface BuildLifecycleStepsInput {
  jobs: readonly LifecycleJobSummary[]
  jobUpdates: readonly CleaningJobUpdateRecord[]
  invoice?: LifecycleInvoiceSummary | null
  invoiceUpdates?: readonly InvoiceUpdateRecord[]
  timeZone: string
}

/**
 * Computes the lifecycle steps (`Booked`, `Confirmed`, `In Progress`, `Done`, `Awaiting Payment`,
 * optional `Partially Paid`, and `Fully Paid`) and transition dates for View Cleaning Job and
 * View Invoice.
 */
function isCancelledJob(job: LifecycleJobSummary): boolean {
  return job.cleaning_status_id === CANCELLED_CLEANING_STATUS_ID || job.status_name === 'Cancelled'
}

export function buildJobLifecycleSteps({
  jobs,
  jobUpdates,
  invoice,
  invoiceUpdates = [],
  timeZone,
}: BuildLifecycleStepsInput): { current: number; steps: LifecycleStepView[] } {
  const byJob = latestCleaningTimestampsByJob(jobUpdates)
  const cancelledJob = jobs.find(isCancelledJob)

  if (cancelledJob) {
    const cancelUpdates = jobUpdates
      .filter(
        (row) =>
          row.cleaning_job_id === cancelledJob.id &&
          row.new_status_id === CANCELLED_CLEANING_STATUS_ID,
      )
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    const latestCancel = cancelUpdates[0]
    const priorFromUpdate = latestCancel?.old_status_id
      ? CLEANING_STEP_IDS.indexOf(latestCancel.old_status_id as (typeof CLEANING_STEP_IDS)[number])
      : -1
    const recordedSteps = [...(byJob.get(cancelledJob.id)?.keys() ?? [])]
    const priorStepIndex =
      priorFromUpdate >= 0
        ? priorFromUpdate
        : recordedSteps.length > 0
          ? Math.max(...recordedSteps)
          : 0

    const steps: LifecycleStepView[] = BASE_CLEANING_STEPS.slice(0, priorStepIndex + 1).map(
      (step, index) => {
        const ts = byJob.get(cancelledJob.id)?.get(index)
        return {
          ...step,
          status: 'finish' as const,
          dateText: ts ? formatTimestampDate(ts, timeZone) : undefined,
        }
      },
    )
    steps.push({
      key: 'cancelled',
      title: 'Cancelled',
      status: 'error',
      dateText: latestCancel ? formatTimestampDate(latestCancel.created_at, timeZone) : undefined,
    })
    return { current: steps.length - 1, steps }
  }

  const jobIndices = jobs
    .map(resolveCleaningStepIndex)
    .filter((index): index is number => index !== null)
  const minJobStep = jobIndices.length > 0 ? Math.min(...jobIndices) : null
  const invByStatus = latestInvoiceStatusTimestamps(invoiceUpdates)

  const isPaid =
    invoice?.status_id === PAID_STATUS_ID ||
    (invoice !== null &&
      invoice !== undefined &&
      (invoice.status_id === SENT_STATUS_ID || invoice.status_id === PARTIALLY_PAID_STATUS_ID) &&
      (invoice.total ?? 0) > 0 &&
      (invoice.paid_amount ?? 0) >= (invoice.total ?? 0))

  const isPartiallyPaid =
    !isPaid &&
    (invoice?.status_id === PARTIALLY_PAID_STATUS_ID ||
      (invoice?.status_id === SENT_STATUS_ID && (invoice.paid_amount ?? 0) > 0))

  const isSent = !isPaid && !isPartiallyPaid && invoice?.status_id === SENT_STATUS_ID
  const isVoid = invoice?.status_id === VOID_STATUS_ID

  const sentTs = invByStatus.get(SENT_STATUS_ID)
  const partialTs = invByStatus.get(PARTIALLY_PAID_STATUS_ID)
  const paidTs = invByStatus.get(PAID_STATUS_ID)

  const sentDateText = sentTs ? formatTimestampDate(sentTs, timeZone) : undefined
  const partialDateText = partialTs ? formatTimestampDate(partialTs, timeZone) : undefined
  const paidDateText = paidTs
    ? formatTimestampDate(paidTs, timeZone)
    : invoice?.paid_on
      ? formatInvoiceDate(invoice.paid_on)
      : undefined

  // Include the Partially Paid milestone whenever the invoice is currently Partially Paid OR
  // passed through Partially Paid on its way to Paid.
  const showPartiallyPaidStep = isPartiallyPaid || (isPaid && partialTs !== undefined)

  const definitions: { key: LifecycleStepKey; title: string }[] = [
    ...BASE_CLEANING_STEPS,
    { key: 'awaiting_payment', title: 'Awaiting Payment' },
    ...(showPartiallyPaidStep ? [{ key: 'partially_paid' as const, title: 'Partially Paid' }] : []),
    { key: 'fully_paid', title: 'Fully Paid' },
  ]

  if (isVoid) {
    const steps: LifecycleStepView[] = definitions.map((step, index) => {
      if (index <= 3) {
        const reached = minJobStep !== null && index <= minJobStep
        const ts = reached ? aggregateCleaningTimestamp(jobs, byJob, index) : undefined
        return {
          ...step,
          status: reached ? 'finish' : 'wait',
          dateText: ts ? formatTimestampDate(ts, timeZone) : undefined,
        }
      }
      if (step.key === 'awaiting_payment') {
        return {
          ...step,
          status: 'error',
          dateText: sentDateText ? `${sentDateText} (Voided)` : 'Voided',
        }
      }
      return { ...step, status: 'wait' }
    })
    return { current: 4, steps }
  }

  const fullyPaidIndex = definitions.length - 1
  const partiallyPaidIndex = showPartiallyPaidStep ? 5 : -1
  const effectiveIndex = isPaid
    ? fullyPaidIndex
    : isPartiallyPaid
      ? partiallyPaidIndex
      : isSent
        ? 4
        : (minJobStep ?? -1)

  const steps: LifecycleStepView[] = definitions.map((step, index) => {
    let status: LifecycleStepState
    if (effectiveIndex < 0) {
      status = 'wait'
    } else if (isPaid || index < effectiveIndex) {
      status = 'finish'
    } else if (index === effectiveIndex) {
      status = 'process'
    } else {
      status = 'wait'
    }

    let dateText: string | undefined
    if (index <= 3 && effectiveIndex >= index) {
      const ts = aggregateCleaningTimestamp(jobs, byJob, index)
      if (ts) dateText = formatTimestampDate(ts, timeZone)
    } else if (step.key === 'awaiting_payment' && (isSent || isPartiallyPaid || isPaid)) {
      dateText = sentDateText
    } else if (step.key === 'partially_paid' && (isPartiallyPaid || isPaid)) {
      dateText = partialDateText
    } else if (step.key === 'fully_paid' && isPaid) {
      dateText = paidDateText
    }

    return { ...step, status, dateText }
  })

  return { current: effectiveIndex, steps }
}
