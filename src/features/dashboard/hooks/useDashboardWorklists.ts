import { useQuery } from '@tanstack/react-query'
import { getDashboardWorklists } from '@/features/dashboard/api/getDashboardWorklists'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries the 4 live operational worklist queues. */
export function useDashboardWorklists(timeZone: string, limit = 5) {
  return useQuery({
    queryKey: dashboardKeys.worklists(timeZone, limit),
    queryFn: () => getDashboardWorklists(supabase, timeZone, limit),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
