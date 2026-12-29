import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type CancellationsByMonthRow =
  Database['public']['Functions']['get_dashboard_cancellations_by_month']['Returns'][number]

/** Fetches monthly cancelled counts (rescheduled vs not rescheduled) and cancellation rate. */
export async function getDashboardCancellationsByMonth(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<CancellationsByMonthRow[]> {
  const { data, error } = await client.rpc('get_dashboard_cancellations_by_month', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
