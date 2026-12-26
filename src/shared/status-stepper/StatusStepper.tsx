import { Card, Steps } from 'antd'
import { useMemo, type CSSProperties } from 'react'
import {
  buildJobLifecycleSteps,
  type CleaningJobUpdateRecord,
  type InvoiceUpdateRecord,
  type LifecycleInvoiceSummary,
  type LifecycleJobSummary,
} from '@/shared/status-stepper/lifecycleStatus'
import { useCleaningJobUpdates } from '@/shared/status-stepper/useCleaningJobUpdates'
import { useInvoicesUpdates } from '@/shared/status-stepper/useInvoicesUpdates'
import { DEFAULT_TIME_ZONE } from '@/shared/time-zone/timeZone'

export interface StatusStepperProps {
  /** Cleaning job(s) represented by the current screen (1 on View Cleaning Job, 0..N on View Invoice). */
  jobs: readonly LifecycleJobSummary[]
  /** Active invoice summary (from View Invoice or the job's active invoice). */
  invoice?: LifecycleInvoiceSummary | null
  /** Optional preloaded cleaning job updates; when omitted, fetched automatically for `jobs`. */
  jobUpdates?: readonly CleaningJobUpdateRecord[]
  /** Optional preloaded invoice updates; when omitted, fetched automatically for `invoice`. */
  invoiceUpdates?: readonly InvoiceUpdateRecord[]
  /** IANA time zone for formatting timestamp transition dates. */
  timeZone?: string
  /** Optional style overrides for the outer container. */
  style?: CSSProperties
  /** Omit the outer Card wrapper when embedded inside an existing card. */
  bare?: boolean
}

/**
 * Reusable lifecycle stepper (`Booked` -> `Confirmed` -> `In Progress` -> `Done` ->
 * `Awaiting Payment` -> optional `Partially Paid` -> `Fully Paid`) with transition dates.
 * Displayed at the top of the View Cleaning Job and View Invoice screens.
 */
export function StatusStepper({
  jobs,
  invoice,
  jobUpdates,
  invoiceUpdates,
  timeZone = DEFAULT_TIME_ZONE,
  style,
  bare = false,
}: StatusStepperProps) {
  const jobIds = jobs.map((job) => job.id)
  const invoiceIds = invoice?.id ? [invoice.id] : []

  const jobUpdatesQuery = useCleaningJobUpdates(jobIds, {
    enabled: jobUpdates === undefined && jobIds.length > 0,
  })
  const invoiceUpdatesQuery = useInvoicesUpdates(invoiceIds, {
    enabled: invoiceUpdates === undefined && invoiceIds.length > 0,
  })

  const resolvedJobUpdates = jobUpdates ?? jobUpdatesQuery.data ?? []
  const resolvedInvoiceUpdates = invoiceUpdates ?? invoiceUpdatesQuery.data ?? []

  const { current, steps } = useMemo(
    () =>
      buildJobLifecycleSteps({
        jobs,
        jobUpdates: resolvedJobUpdates,
        invoice,
        invoiceUpdates: resolvedInvoiceUpdates,
        timeZone,
      }),
    [jobs, resolvedJobUpdates, invoice, resolvedInvoiceUpdates, timeZone],
  )

  const stepsNode = (
    <div style={{ overflowX: 'auto' }}>
      <Steps
        size="small"
        current={current}
        items={steps.map((step) => ({
          key: step.key,
          title: step.title,
          status: step.status,
          description: step.dateText,
        }))}
      />
    </div>
  )

  if (bare) {
    return (
      <div aria-label="Status progress" style={style}>
        {stepsNode}
      </div>
    )
  }

  return (
    <Card size="small" style={{ marginBottom: 16, ...style }} aria-label="Status progress">
      {stepsNode}
    </Card>
  )
}
