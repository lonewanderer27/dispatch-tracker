import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type RecurringVsOneOffRow =
  Database['public']['Functions']['get_dashboard_recurring_vs_one_off']['Returns'][number]

/** Fetches active job counts grouped into One-off and recurring cadences. */
export async function getDashboardRecurringVsOneOff(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<RecurringVsOneOffRow[]> {
  const { data, error } = await client.rpc('get_dashboard_recurring_vs_one_off', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
