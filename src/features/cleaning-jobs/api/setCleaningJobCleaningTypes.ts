import type { AppSupabaseClient } from '@/shared/supabase'

/** What the cleaning type popup sends: the types the user saw, and the types they picked. */
export interface SetCleaningJobCleaningTypesInput {
  jobId: string
  expectedTypeIds: string[]
  typeIds: string[]
}

/**
 * Calls set_cleaning_job_cleaning_types. Throws the database message when the user may not change the job,
 * when no type is picked, or when the job's types changed since they were loaded.
 */
export async function setCleaningJobCleaningTypes(
  client: AppSupabaseClient,
  { jobId, expectedTypeIds, typeIds }: SetCleaningJobCleaningTypesInput,
): Promise<void> {
  const { error } = await client.rpc('set_cleaning_job_cleaning_types', {
    p_job_id: jobId,
    p_expected_type_ids: expectedTypeIds,
    p_type_ids: typeIds,
  })
  if (error) throw new Error(error.message)
}
