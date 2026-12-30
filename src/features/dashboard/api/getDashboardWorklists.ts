import type { AppSupabaseClient } from '@/shared/supabase'

export interface UnderstaffedJobItem {
  id: string
  schedule: string
  client_name: string
  assigned_count: number
  cleaners_needed: number
}

export interface PastNotDoneJobItem {
  id: string
  schedule: string
  client_name: string
  status_name: string
  status_color: string
}

export interface DoneNotInvoicedJobItem {
  id: string
  schedule: string
  client_name: string
  total_rate: number
}

export interface CancelledNotRescheduledItem {
  id: string
  schedule: string
  client_name: string
  cancellation_reason: string | null
  total_rate: number
}

export interface DashboardWorklistsData {
  understaffed_count: number
  understaffed_items: UnderstaffedJobItem[]
  past_not_done_count: number
  past_not_done_items: PastNotDoneJobItem[]
  done_not_invoiced_count: number
  done_not_invoiced_total: number
  done_not_invoiced_items: DoneNotInvoicedJobItem[]
  cancelled_not_rescheduled_count: number
  cancelled_not_rescheduled_items: CancelledNotRescheduledItem[]
}

/** Fetches all 4 live operational worklist queues and counts. */
export async function getDashboardWorklists(
  client: AppSupabaseClient,
  timeZone: string,
  limit = 5,
): Promise<DashboardWorklistsData> {
  const { data, error } = await client.rpc('get_dashboard_worklists', {
    p_time_zone: timeZone,
    p_limit: limit,
  })
  if (error) throw new Error(error.message)
  const first = data[0]
  if (!first) throw new Error('Dashboard worklists returned no rows')
  return first as unknown as DashboardWorklistsData
}
