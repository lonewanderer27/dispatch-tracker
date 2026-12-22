import type { RecurringJobCheckRecord } from '@/shared/recurring-job/recurringTypes'
import type { AppSupabaseClient } from '@/shared/supabase'

const SELECT = [
  'id',
  'cleaning_job_id',
  'recurring_type_id',
  'effective_period',
  'next_cleaning_job_id',
  'recurring_types(id, code, name, color_motif)',
  'cleaning_jobs!recurring_cleaning_jobs_cleaning_job_id_fkey(id, schedule, clients(name))',
].join(', ')

/**
 * Fetches recurring metadata and source job summary for one cleaning job, or null if not recurring.
 */
export async function fetchRecurringJobForScheduleCheck(
  client: AppSupabaseClient,
  cleaningJobId: string,
): Promise<RecurringJobCheckRecord | null> {
  const { data, error } = await client
    .from('recurring_cleaning_jobs')
    .select(SELECT)
    .eq('cleaning_job_id', cleaningJobId)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data as unknown as RecurringJobCheckRecord | null
}
