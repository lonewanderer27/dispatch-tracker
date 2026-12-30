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
  /** Flat total rate for the whole job in CAD (not hourly). */
  total_rate: number
  effective_hours?: number | null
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
