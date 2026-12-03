import type { AppSupabaseClient } from '@/shared/supabase'
import { CreateJobError } from '@/features/cleaning-jobs/utils/createJobError'
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'

/**
 * Calls create_cleaning_job: saves the job (and, for a new client, the client, contact and
 * property) in one database transaction, so either all of it is saved or none. Returns the new job's
 * id. The database rejects anyone who is not allowed to create cleaning jobs.
 */
export async function createCleaningJob(
  client: AppSupabaseClient,
  payload: CreateCleaningJobPayload,
): Promise<string> {
  const { data, error } = await client.rpc('create_cleaning_job', { p_payload: payload })
  if (error) throw new CreateJobError(error.message, error.code)
  return data
}
