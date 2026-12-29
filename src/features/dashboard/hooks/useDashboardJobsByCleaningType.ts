import { useQuery } from '@tanstack/react-query'
import { getDashboardJobsByCleaningType } from '@/features/dashboard/api/getDashboardJobsByCleaningType'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries job counts grouped by cleaning type. */
export function useDashboardJobsByCleaningType(
  dateFrom: string,
  dateTo: string,
  timeZone: string,
  enabled = true,
) {
  return useQuery({
    queryKey: dashboardKeys.chart('jobs-by-cleaning-type', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardJobsByCleaningType(supabase, { dateFrom, dateTo, timeZone }),
    enabled,
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
