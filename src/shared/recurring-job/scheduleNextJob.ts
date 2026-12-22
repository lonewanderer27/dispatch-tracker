import type { AppSupabaseClient } from '@/shared/supabase'

export interface ScheduleNextCleaningJobInput {
  sourceJobId: string
  schedule: string
  timeZone?: string
}

/**
 * Calls schedule_next_cleaning_job: duplicates the recurring cleaning job to `schedule` with
 * cleaners left unassigned, extending `effective_period` if `schedule` goes past the current bounds,
 * and returns the newly created cleaning job id.
 */
export async function scheduleNextCleaningJob(
  client: AppSupabaseClient,
  { sourceJobId, schedule, timeZone }: ScheduleNextCleaningJobInput,
): Promise<string> {
  const { data, error } = await client.rpc('schedule_next_cleaning_job', {
    p_source_job_id: sourceJobId,
    p_schedule: schedule,
    ...(timeZone ? { p_time_zone: timeZone } : {}),
  })
  if (error) throw new Error(error.message)
  return data
}
