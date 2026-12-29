import type { DashboardDatePairArgs } from '@/features/dashboard/api/getDashboardInvoicedVsCollected'
import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type PaymentMethodMixRow =
  Database['public']['Functions']['get_dashboard_payment_method_mix']['Returns'][number]

/** Fetches payment totals grouped by payment_method over [dateFrom, dateTo]. */
export async function getDashboardPaymentMethodMix(
  client: AppSupabaseClient,
  args: DashboardDatePairArgs,
): Promise<PaymentMethodMixRow[]> {
  const { data, error } = await client.rpc('get_dashboard_payment_method_mix', {
    p_date_from: args.dateFrom,
    p_date_to: args.dateTo,
  })
  if (error) throw new Error(error.message)
  return data
}
