import type { DashboardRangeArgs } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

type GeneratedDaysToPayAndInvoiceRow =
  Database['public']['Functions']['get_dashboard_days_to_pay_and_invoice']['Returns'][number]

export type DaysToPayAndInvoiceRow = Omit<
  GeneratedDaysToPayAndInvoiceRow,
  'avg_days_to_pay' | 'avg_days_to_invoice'
> & {
  avg_days_to_pay: number | null
  avg_days_to_invoice: number | null
}

/** Fetches monthly average days from Sent -> Paid and Done -> Sent. */
export async function getDashboardDaysToPayAndInvoice(
  client: AppSupabaseClient,
  args: DashboardRangeArgs,
): Promise<DaysToPayAndInvoiceRow[]> {
  const { data, error } = await client.rpc('get_dashboard_days_to_pay_and_invoice', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
    p_time_zone: args.timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
