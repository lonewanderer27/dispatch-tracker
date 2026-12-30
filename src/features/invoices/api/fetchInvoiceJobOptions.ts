import { throwIfError } from '@/features/invoices/utils/rpcError'
import { billingAddressSummary, type AddressParts } from '@/shared/company/billingAddress'
import { fetchInvoicesForCleaningJobs } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import { effectiveJobHours } from '@/shared/invoice-prefill/invoicePrefill'
import type { AppSupabaseClient } from '@/shared/supabase'

/** Fixed ID of the Done status (supabase/seeds/04_cleaning_statuses.sql). */
const DONE_STATUS_ID = '10000000-0000-0000-0000-000000000004'

export interface InvoiceJobOption {
  id: string
  schedule: string
  /** Flat total rate from `cleaning_jobs.total_rate` (not hourly). */
  total_rate: number
  effective_hours: number | null
  description: string | null
  client_id: string
  client_name: string | null
  address: string | null
  cleaning_types: { name: string }[]
  existing_invoice: {
    id: string
    invoice_number: string
    status_id: string
    status_name: string
  } | null
}

interface QueryOptions {
  billToKind: 'client' | 'company'
  clientId: string | undefined
  billToCompanyId: string | undefined
  selectedIds: readonly string[]
}

const JOB_OPTION_SELECT =
  'id, schedule, total_rate, hours, description, client_id, clients!inner(name, company_id), ' +
  'properties(address_line_1, address_line_2, city, province_state, postal_code, country_code), ' +
  'cleaning_job_cleaning_types(cleaning_types(name)), ' +
  'cleaning_jobs_hour_durations(id, new_hours, created_at)'

interface RawJobOption {
  id: string
  schedule: string
  total_rate: number
  hours?: number | null
  description: string | null
  client_id: string
  clients: { name: string; company_id?: string } | null
  properties?: AddressParts | null
  cleaning_job_cleaning_types?: { cleaning_types: { name: string } | null }[]
  cleaning_jobs_hour_durations?: { id?: string; new_hours: number; created_at?: string }[] | null
}

function mapRow(
  row: RawJobOption,
  existing: InvoiceJobOption['existing_invoice'],
): InvoiceJobOption {
  return {
    id: row.id,
    schedule: row.schedule,
    total_rate: row.total_rate,
    effective_hours: effectiveJobHours(row.hours, row.cleaning_jobs_hour_durations),
    description: row.description,
    client_id: row.client_id,
    client_name: row.clients?.name ?? null,
    address: billingAddressSummary(row.properties),
    cleaning_types: (row.cleaning_job_cleaning_types ?? []).flatMap((link) =>
      link.cleaning_types ? [link.cleaning_types] : [],
    ),
    existing_invoice: existing,
  }
}

/**
 * Loads selectable Done cleaning jobs for the Invoice form's Cleaning jobs picker (scoped to the
 * billed client or billed company), plus any already-linked `selectedIds` and their invoice status.
 */
export async function fetchInvoiceJobOptions(
  client: AppSupabaseClient,
  options: QueryOptions,
): Promise<InvoiceJobOption[]> {
  let baseQuery = client
    .from('cleaning_jobs')
    .select(JOB_OPTION_SELECT)
    .eq('cleaning_status_id', DONE_STATUS_ID)
    .order('schedule', { ascending: false })
    .limit(100)

  if (options.billToKind === 'client' && options.clientId) {
    baseQuery = baseQuery.eq('client_id', options.clientId)
  } else if (options.billToKind === 'company' && options.billToCompanyId) {
    baseQuery = baseQuery.eq('clients.company_id', options.billToCompanyId)
  }

  const { data: primaryRows, error } = await baseQuery
  throwIfError(error)

  const rawById = new Map<string, RawJobOption>()
  for (const row of primaryRows as unknown as RawJobOption[]) {
    rawById.set(row.id, row)
  }

  const missingIds = [...new Set(options.selectedIds)].filter((id) => !rawById.has(id))
  if (missingIds.length > 0) {
    const { data: extraRows, error: extraError } = await client
      .from('cleaning_jobs')
      .select(JOB_OPTION_SELECT)
      .in('id', missingIds)
    throwIfError(extraError)
    for (const row of extraRows as unknown as RawJobOption[]) {
      rawById.set(row.id, row)
    }
  }

  const allIds = [...rawById.keys()]
  const invoiceByJob = new Map<string, InvoiceJobOption['existing_invoice']>()
  if (allIds.length > 0) {
    const existing = await fetchInvoicesForCleaningJobs(client, allIds)
    for (const inv of existing) {
      for (const jobId of inv.cleaning_job_ids) {
        const current = invoiceByJob.get(jobId)
        if (
          !current ||
          (current.status_id === DRAFT_STATUS_ID && inv.status_id !== DRAFT_STATUS_ID)
        ) {
          invoiceByJob.set(jobId, {
            id: inv.id,
            invoice_number: inv.invoice_number,
            status_id: inv.status_id,
            status_name: inv.status_name,
          })
        }
      }
    }
  }

  return [...rawById.values()]
    .map((row) => mapRow(row, invoiceByJob.get(row.id) ?? null))
    .sort((a, b) => b.schedule.localeCompare(a.schedule))
}
