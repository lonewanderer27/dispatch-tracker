import { effectiveJobHours } from '@/shared/invoice-prefill/invoicePrefill'
import type { PostDoneJobContext } from '@/shared/post-done-checks/postDoneTypes'
import type { RecurringTypeInfo } from '@/shared/recurring-job/recurringTypes'
import type { AppSupabaseClient } from '@/shared/supabase'

const SELECT = [
  'id',
  'schedule',
  'total_rate',
  'hours',
  'description',
  'client_id',
  'property_id',
  'clients(name, company_id)',
  'cleaning_job_cleaning_types(cleaning_types(name))',
  'cleaning_jobs_hour_durations(id, new_hours, created_at)',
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
  total_rate: number
  hours?: number | null
  description: string | null
  client_id: string
  property_id: string
  clients: { name: string; company_id: string } | null
  cleaning_job_cleaning_types: { cleaning_types: { name: string } | null }[]
  cleaning_jobs_hour_durations?: { id?: string; new_hours: number; created_at?: string }[] | null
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
    total_rate: row.total_rate,
    effective_hours: effectiveJobHours(row.hours, row.cleaning_jobs_hour_durations),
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
