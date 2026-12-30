import { billingAddressSummary, type AddressParts } from '@/shared/company/billingAddress'
import {
  effectiveJobHours,
  type InvoiceJobPrefillSource,
} from '@/shared/invoice-prefill/invoicePrefill'
import type { AppSupabaseClient } from '@/shared/supabase'

/** Fixed ID of the Done status (supabase/seeds/04_cleaning_statuses.sql). */
const DONE_STATUS_ID = '10000000-0000-0000-0000-000000000004'

const DONE_JOBS_SELECT =
  'id, schedule, total_rate, hours, description, client_id, clients(name), ' +
  'properties(address_line_1, address_line_2, city, province_state, postal_code, country_code), ' +
  'cleaning_job_cleaning_types(cleaning_types(name)), ' +
  'cleaning_jobs_hour_durations(id, new_hours, created_at)'

interface RawDoneJob {
  id: string
  schedule: string
  total_rate: number
  hours?: number | null
  description: string | null
  client_id: string
  clients?: { name: string } | null
  properties?: AddressParts | null
  cleaning_job_cleaning_types: { cleaning_types: { name: string } | null }[]
  cleaning_jobs_hour_durations?: { id?: string; new_hours: number; created_at?: string }[] | null
}

/**
 * Fetches all Done cleaning jobs for `clientId` (oldest first) so the Clients list can invoice
 * them together and check whether any already have an existing invoice.
 */
export async function fetchDoneJobsForClient(
  client: AppSupabaseClient,
  clientId: string,
  companyId: string,
): Promise<InvoiceJobPrefillSource[]> {
  const { data, error } = await client
    .from('cleaning_jobs')
    .select(DONE_JOBS_SELECT)
    .eq('client_id', clientId)
    .eq('cleaning_status_id', DONE_STATUS_ID)
    .order('schedule', { ascending: true })
  if (error) throw new Error(error.message)

  return (data as unknown as RawDoneJob[]).map((row) => ({
    id: row.id,
    company_id: companyId,
    client_id: row.client_id,
    client_name: row.clients?.name ?? null,
    address: billingAddressSummary(row.properties),
    description: row.description,
    total_rate: row.total_rate,
    effective_hours: effectiveJobHours(row.hours, row.cleaning_jobs_hour_durations),
    schedule: row.schedule,
    cleaning_types: row.cleaning_job_cleaning_types.flatMap((link) =>
      link.cleaning_types ? [link.cleaning_types] : [],
    ),
  }))
}
