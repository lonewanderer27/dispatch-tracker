import type { AppSupabaseClient } from '@/shared/supabase'

/** What the assignee popup sends: the cleaners the user saw, and the cleaners they picked. */
export interface SetCleaningJobCleanersInput {
  jobId: string
  expectedCleanerIds: string[]
  cleanerIds: string[]
}

/**
 * Calls set_cleaning_job_cleaners. Throws the database message when the user may not change the job,
 * when a cleaner does not work for the company, or when the job's cleaners changed since they were loaded.
 */
export async function setCleaningJobCleaners(
  client: AppSupabaseClient,
  { jobId, expectedCleanerIds, cleanerIds }: SetCleaningJobCleanersInput,
): Promise<void> {
  const { error } = await client.rpc('set_cleaning_job_cleaners', {
    p_job_id: jobId,
    p_expected_cleaner_ids: expectedCleanerIds,
    p_cleaner_ids: cleanerIds,
  })
  if (error) throw new Error(error.message)
}
