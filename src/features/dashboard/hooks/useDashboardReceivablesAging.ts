import { useQuery } from '@tanstack/react-query'
import { getDashboardReceivablesAging } from '@/features/dashboard/api/getDashboardReceivablesAging'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries live open receivables aging buckets. */
export function useDashboardReceivablesAging(timeZone: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('receivables-aging', timeZone),
    queryFn: () => getDashboardReceivablesAging(supabase, timeZone),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
