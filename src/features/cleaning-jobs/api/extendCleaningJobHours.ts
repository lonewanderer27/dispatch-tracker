import type { AppSupabaseClient } from '@/shared/supabase'

export interface ExtendCleaningJobHoursInput {
  jobId: string
  extendBy: number
  reason: string
  expectedHours?: number
}

/**
 * Calls `extend_cleaning_job_hours` to append a new row in `cleaning_jobs_hour_durations`
 * while the job is In Progress. Returns the created duration record id.
 */
export async function extendCleaningJobHours(
  client: AppSupabaseClient,
  { jobId, extendBy, reason, expectedHours }: ExtendCleaningJobHoursInput,
): Promise<string> {
  const { data, error } = await client.rpc('extend_cleaning_job_hours', {
    p_job_id: jobId,
    p_extend_by: extendBy,
    p_reason: reason,
    ...(expectedHours !== undefined ? { p_expected_hours: expectedHours } : {}),
  })
  if (error) throw new Error(error.message)
  return data
}
