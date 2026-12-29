import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type DashboardKpisRow =
  Database['public']['Functions']['get_dashboard_kpis']['Returns'][number]

export interface DashboardRangeArgs {
  dateFrom: string
  dateTo: string
  timeZone: string
}

/** Fetches the 6 top KPI values and prior-period comparison totals. */
export async function getDashboardKpis(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<DashboardKpisRow> {
  const { data, error } = await client.rpc('get_dashboard_kpis', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  const first = data[0]
  if (!first) throw new Error('Dashboard KPIs returned no rows')
  return first
}
