import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type InvoicedVsCollectedRow =
  Database['public']['Functions']['get_dashboard_invoiced_vs_collected']['Returns'][number]

export interface DashboardDatePairArgs {
  dateFrom: string
  dateTo: string
}

/** Fetches monthly invoiced subtotal vs cash collected over [dateFrom, dateTo]. */
export async function getDashboardInvoicedVsCollected(
  client: AppSupabaseClient,
  args: DashboardDatePairArgs,
): Promise<InvoicedVsCollectedRow[]> {
  const { data, error } = await client.rpc('get_dashboard_invoiced_vs_collected', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
  })
  if (error) throw new Error(error.message)
  return data
}
