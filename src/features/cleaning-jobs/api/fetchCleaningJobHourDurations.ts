import type { AppSupabaseClient } from '@/shared/supabase'
import type { CleaningJobHourDuration } from '@/types/db'

/**
 * Fetches chronological hour extension records for one cleaning job
 * (`created_at asc, new_hours asc, id asc`).
 */
export async function fetchCleaningJobHourDurations(
  client: AppSupabaseClient,
  cleaningJobId: string,
): Promise<CleaningJobHourDuration[]> {
  const { data, error } = await client
    .from('cleaning_jobs_hour_durations')
    .select('id, cleaning_job_id, new_hours, reason, changed_by, created_at')
    .eq('cleaning_job_id', cleaningJobId)
    .order('created_at', { ascending: true })
    .order('new_hours', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw new Error(error.message)
  return data
}
