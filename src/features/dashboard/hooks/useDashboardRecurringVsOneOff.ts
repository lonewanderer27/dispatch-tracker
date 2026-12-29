import { useQuery } from '@tanstack/react-query'
import { getDashboardRecurringVsOneOff } from '@/features/dashboard/api/getDashboardRecurringVsOneOff'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries recurring vs one-off job counts. */
export function useDashboardRecurringVsOneOff(
  dateFrom: string,
  dateTo: string,
  timeZone: string,
  enabled = true,
) {
  return useQuery({
    queryKey: dashboardKeys.chart('recurring-vs-one-off', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardRecurringVsOneOff(supabase, { dateFrom, dateTo, timeZone }),
    enabled,
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
