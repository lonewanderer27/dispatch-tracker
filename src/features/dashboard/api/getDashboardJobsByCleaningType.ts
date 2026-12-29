import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type JobsByCleaningTypeRow =
  Database['public']['Functions']['get_dashboard_jobs_by_cleaning_type']['Returns'][number]

/** Fetches active job counts per cleaning type over [dateFrom, dateTo]. */
export async function getDashboardJobsByCleaningType(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<JobsByCleaningTypeRow[]> {
  const { data, error } = await client.rpc('get_dashboard_jobs_by_cleaning_type', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
