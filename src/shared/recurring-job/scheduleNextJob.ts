import type { AppSupabaseClient } from '@/shared/supabase'

export interface ScheduleNextCleaningJobInput {
  sourceJobId: string
  schedule: string
}

/**
 * Calls schedule_next_cleaning_job: duplicates the recurring cleaning job to `schedule` with
 * cleaners left unassigned and returns the newly created cleaning job id.
 */
export async function scheduleNextCleaningJob(
  client: AppSupabaseClient,
  { sourceJobId, schedule }: ScheduleNextCleaningJobInput,
): Promise<string> {
  const { data, error } = await client.rpc('schedule_next_cleaning_job', {
    p_source_job_id: sourceJobId,
    p_schedule: schedule,
  })
  if (error) throw new Error(error.message)
  return data
}
