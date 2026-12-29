import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

type GeneratedCleanerUtilizationRow =
  Database['public']['Functions']['get_dashboard_cleaner_utilization']['Returns'][number]

export type CleanerUtilizationRow = Omit<
  GeneratedCleanerUtilizationRow,
  'capacity_hours' | 'utilization_percent'
> & {
  capacity_hours: number | null
  utilization_percent: number | null
}

/** Fetches uncapped cleaner utilization percentages over [dateFrom, dateTo]. */
export async function getDashboardCleanerUtilization(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<CleanerUtilizationRow[]> {
  const { data, error } = await client.rpc('get_dashboard_cleaner_utilization', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
