import type { AppSupabaseClient } from '@/shared/supabase'
import type { JobCleaner } from '@/types/db'

/** Calls get_cleaners_for_cleaning_job_id. Empty array when nobody is assigned. */
export async function fetchCleanersForCleaningJob(
  client: AppSupabaseClient,
  cleaningJobId: string,
): Promise<JobCleaner[]> {
  const { data, error } = await client.rpc('get_cleaners_for_cleaning_job_id', {
    p_cleaning_job_id: cleaningJobId,
  })
  if (error) throw new Error(error.message)
  return data
}
