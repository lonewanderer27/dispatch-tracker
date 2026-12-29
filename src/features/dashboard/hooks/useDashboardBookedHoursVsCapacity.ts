import { useQuery } from '@tanstack/react-query'
import { getDashboardBookedHoursVsCapacity } from '@/features/dashboard/api/getDashboardBookedHoursVsCapacity'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries booked cleaner-hours vs capacity for the next 14 days. */
export function useDashboardBookedHoursVsCapacity(timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('booked-hours-vs-capacity', timeZone),
    queryFn: () => getDashboardBookedHoursVsCapacity(supabase, timeZone),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
