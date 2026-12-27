import type { AppSupabaseClient } from '@/shared/supabase'

export interface RescheduleCleaningJobInput {
  sourceJobId: string
  schedule: string
  timeZone?: string
}

/**
 * Calls reschedule_cancelled_cleaning_job: duplicates a Cancelled cleaning job into a new Booked
 * job at `schedule` with cleaners left unassigned, links `rescheduled_to_job_id`, and returns the
 * new cleaning job id.
 */
export async function rescheduleCleaningJob(
  client: AppSupabaseClient,
  { sourceJobId, schedule, timeZone }: RescheduleCleaningJobInput,
): Promise<string> {
  const { data, error } = await client.rpc('reschedule_cancelled_cleaning_job', {
    p_source_job_id: sourceJobId,
    p_schedule: schedule,
    ...(timeZone ? { p_time_zone: timeZone } : {}),
  })
  if (error) throw new Error(error.message)
  return data
}
