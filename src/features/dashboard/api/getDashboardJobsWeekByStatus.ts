import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type JobsWeekByStatusRow =
  Database['public']['Functions']['get_dashboard_jobs_week_by_status']['Returns'][number]

/** Fetches current week daily job counts broken down by cleaning status. */
export async function getDashboardJobsWeekByStatus(
  client: AppSupabaseClient,
  timeZone: string,
): Promise<JobsWeekByStatusRow[]> {
  const { data, error } = await client.rpc('get_dashboard_jobs_week_by_status', {
    p_time_zone: timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
