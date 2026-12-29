import type { DashboardDatePairArgs } from '@/features/dashboard/api/getDashboardInvoicedVsCollected'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type RevenueByCompanyRow =
  Database['public']['Functions']['get_dashboard_revenue_by_company']['Returns'][number]

/** Fetches invoiced subtotal grouped by bill-to company vs direct clients. */
export async function getDashboardRevenueByCompany(
  client: AppSupabaseClient,
  args: DashboardDatePairArgs,
): Promise<RevenueByCompanyRow[]> {
  const { data, error } = await client.rpc('get_dashboard_revenue_by_company', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
  })
  if (error) throw new Error(error.message)
  return data
}
