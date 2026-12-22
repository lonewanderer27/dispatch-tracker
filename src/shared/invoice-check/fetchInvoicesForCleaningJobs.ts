import type { AppSupabaseClient } from '@/shared/supabase'

/** An existing invoice linked to one or more of the checked cleaning jobs. */
export interface ExistingJobInvoice {
  id: string
  invoice_number: string
  invoice_date: string
  due_date: string | null
  bill_to_name: string
  bill_to_kind: 'client' | 'company'
  issued_by_name: string
  total: number
  status_id: string
  status_name: string
  cleaning_job_ids: string[]
  /** Total cleaning jobs linked to this invoice (including any outside the current selection). */
  total_job_count: number
  /** Accumulated payments recorded against this invoice. */
  paid_amount?: number
}

export interface FetchInvoicesForCleaningJobsOptions {
  /** Include Void invoices too. Defaults to false (Draft, Sent and Paid only). */
  includeVoid?: boolean
}

/**
 * Finds existing invoices linked to any of `cleaningJobIds` (deduplicated per invoice).
 * Short-circuits to an empty array when `cleaningJobIds` is empty.
 */
export async function fetchInvoicesForCleaningJobs(
  client: AppSupabaseClient,
  cleaningJobIds: readonly string[],
  options: FetchInvoicesForCleaningJobsOptions = {},
): Promise<ExistingJobInvoice[]> {
  const uniqueIds = [...new Set(cleaningJobIds.filter((id) => id.trim() !== ''))]
  if (uniqueIds.length === 0) return []

  const { data, error } = await client.rpc('get_invoices_for_cleaning_jobs', {
    p_cleaning_job_ids: uniqueIds,
    p_include_void: options.includeVoid ?? false,
  })
  if (error) throw new Error(error.message)

  return data.map((row) => ({
    id: row.id,
    invoice_number: row.invoice_number,
    invoice_date: row.invoice_date,
    due_date: row.due_date,
    bill_to_name: row.bill_to_name,
    bill_to_kind: row.bill_to_kind === 'company' ? 'company' : 'client',
    issued_by_name: row.issued_by_name,
    total: row.total,
    status_id: row.status_id,
    status_name: row.status_name,
    cleaning_job_ids: row.cleaning_job_ids,
    total_job_count: row.total_job_count,
    paid_amount: row.paid_amount,
  }))
}
