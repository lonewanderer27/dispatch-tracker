import { useQuery } from '@tanstack/react-query'
import { getDashboardKpis } from '@/features/dashboard/api/getDashboardKpis'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries the 6 dashboard KPIs and previous-period deltas. */
export function useDashboardKpis(dateFrom: string, dateTo: string, timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.kpis(dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardKpis(supabase, { dateFrom, dateTo, timeZone }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
