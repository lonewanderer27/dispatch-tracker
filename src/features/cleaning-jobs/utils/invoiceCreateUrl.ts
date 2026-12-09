// The Create invoice link of a finished cleaning job. The job's client, issuing company, rate and a
// line description travel in the URL as prefill params (shared/invoice-prefill), so the invoice form
// opens ready to save. Pure.
import { buildInvoicePrefillParams } from '@/shared/invoice-prefill/invoicePrefill'
import type { CleaningJobListRow } from '@/types/db'

type FinishedJob = Pick<
  CleaningJobListRow,
  'company_id' | 'client_id' | 'cleaning_types' | 'description' | 'rate'
>

/** The line description: the job's notes, or its cleaning type names when it has none. */
function lineDescription(job: FinishedJob): string {
  const notes = job.description.trim()
  if (notes !== '') return notes
  return job.cleaning_types.map((type) => type.name).join(', ')
}

/**
 * The Create invoice URL prefilled from a Done job: the job's company issues it, its client is
 * billed, and one line charges the job's rate (quantity 1).
 */
export function invoiceCreateUrl(job: FinishedJob): string {
  const params = buildInvoicePrefillParams({
    issuerId: job.company_id,
    clientId: job.client_id,
    description: lineDescription(job),
    amount: job.rate,
  })
  const query = params.toString()
  return query === '' ? '/invoices/create' : `/invoices/create?${query}`
}
