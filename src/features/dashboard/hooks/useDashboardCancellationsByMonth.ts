import { useQuery } from '@tanstack/react-query'
import { getDashboardCancellationsByMonth } from '@/features/dashboard/api/getDashboardCancellationsByMonth'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries monthly cancellations and cancellation rate. */
export function useDashboardCancellationsByMonth(
  dateFrom: string,
  dateTo: string,
  timeZone: string,
) {
  return useQuery({
    queryKey: dashboardKeys.chart('cancellations-by-month', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardCancellationsByMonth(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
