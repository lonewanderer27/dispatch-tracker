import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type LostVsSavedRevenueRow =
  Database['public']['Functions']['get_dashboard_lost_vs_saved_revenue']['Returns'][number]

/** Fetches monthly cancelled job rates split into rescheduled (saved) vs lost revenue. */
export async function getDashboardLostVsSavedRevenue(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<LostVsSavedRevenueRow[]> {
  const { data, error } = await client.rpc('get_dashboard_lost_vs_saved_revenue', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
