import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'

export type BookedHoursVsCapacityRow =
  Database['public']['Functions']['get_dashboard_booked_hours_vs_capacity']['Returns'][number]

/** Fetches booked cleaner-hours vs total capacity for the next 14 days. */
export async function getDashboardBookedHoursVsCapacity(
  client: AppSupabaseClient,
  timeZone: string,
): Promise<BookedHoursVsCapacityRow[]> {
  const { data, error } = await client.rpc('get_dashboard_booked_hours_vs_capacity', {
    p_time_zone: timeZone,
  })
  if (error) throw new Error(error.message)
  return data
}
