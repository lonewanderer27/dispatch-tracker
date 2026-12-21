import type { AppSupabaseClient } from '@/shared/supabase'
import type { CleanerHoursUtilization } from '@/types/db'

export interface GetCleanersHoursParams {
  dateFrom: string
  dateTo: string
  timeZone: string
  cleaningStatusIds?: string[]
}

/** Calls get_cleaners_hours for [dateFrom, dateTo] in timeZone, optionally filtered by statuses. */
export async function getCleanersHours(
  client: AppSupabaseClient,
  params: GetCleanersHoursParams,
): Promise<CleanerHoursUtilization[]> {
  const { data, error } = await client.rpc('get_cleaners_hours', {
    p_date_from: params.dateFrom,
    p_date_to: params.dateTo,
    p_time_zone: params.timeZone,
    ...(params.cleaningStatusIds !== undefined
      ? { p_cleaning_status_ids: params.cleaningStatusIds }
      : {}),
  })
  if (error) throw new Error(error.message)
  return data as CleanerHoursUtilization[]
}
