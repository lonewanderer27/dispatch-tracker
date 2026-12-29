import { useQuery } from '@tanstack/react-query'
import { getDashboardJobsWeekByStatus } from '@/features/dashboard/api/getDashboardJobsWeekByStatus'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries current week jobs by status for the Jobs This Week chart. */
export function useDashboardJobsWeekByStatus(timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('jobs-week-by-status', timeZone),
    queryFn: () => getDashboardJobsWeekByStatus(supabase, timeZone),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
