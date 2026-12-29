import { useQuery } from '@tanstack/react-query'
import { getDashboardLostVsSavedRevenue } from '@/features/dashboard/api/getDashboardLostVsSavedRevenue'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries monthly cancelled revenue split into saved (rescheduled) vs lost. */
export function useDashboardLostVsSavedRevenue(
  dateFrom: string,
  dateTo: string,
  timeZone: string,
  enabled = true,
) {
  return useQuery({
    queryKey: dashboardKeys.chart('lost-vs-saved-revenue', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardLostVsSavedRevenue(supabase, { dateFrom, dateTo, timeZone }),
    enabled,
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
