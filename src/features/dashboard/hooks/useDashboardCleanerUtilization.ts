import { useQuery } from '@tanstack/react-query'
import { getDashboardCleanerUtilization } from '@/features/dashboard/api/getDashboardCleanerUtilization'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries uncapped cleaner utilization for the selected period. */
export function useDashboardCleanerUtilization(dateFrom: string, dateTo: string, timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('cleaner-utilization', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardCleanerUtilization(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
