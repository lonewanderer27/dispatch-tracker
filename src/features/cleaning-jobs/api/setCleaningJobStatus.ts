import type { AppSupabaseClient } from '@/shared/supabase'

/** What the status dropdown sends: the status the user saw, and the one picked. */
export interface SetCleaningJobStatusInput {
  jobId: string
  expectedStatusId: string
  newStatusId: string
}

/**
 * Calls set_cleaning_job_status. Throws the database message when the user may not change the job,
 * or when the job was changed by someone else since it was loaded.
 */
export async function setCleaningJobStatus(
  client: AppSupabaseClient,
  { jobId, expectedStatusId, newStatusId }: SetCleaningJobStatusInput,
): Promise<void> {
  const { error } = await client.rpc('set_cleaning_job_status', {
    p_job_id: jobId,
    p_expected_status_id: expectedStatusId,
    p_new_status_id: newStatusId,
  })
  if (error) throw new Error(error.message)
}
