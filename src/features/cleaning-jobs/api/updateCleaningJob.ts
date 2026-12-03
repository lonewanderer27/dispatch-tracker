import type { AppSupabaseClient } from '@/shared/supabase'
import { JobSaveError } from '@/features/cleaning-jobs/utils/jobSaveError'
import type { UpdateCleaningJobPayload } from '@/features/cleaning-jobs/utils/editJobPayload'

/**
 * Calls update_cleaning_job: saves the job, its cleaning types and its assigned cleaners in one
 * database transaction, so either all of it is saved or none. Returns the job id. The database
 * rejects anyone who may not change cleaning jobs.
 */
export async function updateCleaningJob(
  client: AppSupabaseClient,
  jobId: string,
  payload: UpdateCleaningJobPayload,
): Promise<string> {
  const { data, error } = await client.rpc('update_cleaning_job', {
    p_job_id: jobId,
    p_payload: payload,
  })
  if (error) throw new JobSaveError(error.message, error.code)
  return data
}
