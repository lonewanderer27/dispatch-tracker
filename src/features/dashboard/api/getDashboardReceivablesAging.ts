import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type ReceivablesAgingRow =
  Database['public']['Functions']['get_dashboard_receivables_aging']['Returns'][number]

/** Fetches live open receivables bucketed by overdue days. */
export async function getDashboardReceivablesAging(
  client: AppSupabaseClient,
  timeZone: string,
): Promise<ReceivablesAgingRow[]> {
  const { data, error } = await client.rpc('get_dashboard_receivables_aging', {
    p_time_zone: timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
