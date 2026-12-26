import type { CleaningJobUpdateRecord } from '@/shared/status-stepper/lifecycleStatus'
import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Fetches chronological cleaning job status changes from `cleaning_job_updates` for 1 or N jobs.
 * Short-circuits to `[]` when `cleaningJobIds` is empty.
 */
export async function fetchCleaningJobUpdates(
  client: AppSupabaseClient,
  cleaningJobIds: readonly string[],
): Promise<CleaningJobUpdateRecord[]> {
  const uniqueIds = [...new Set(cleaningJobIds.filter((id) => id.trim() !== ''))]
  if (uniqueIds.length === 0) return []

  const { data, error } = await client
    .from('cleaning_job_updates')
    .select('id, cleaning_job_id, old_status_id, new_status_id, changed_by, created_at')
    .in('cleaning_job_id', uniqueIds)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw new Error(error.message)
  return data
}
