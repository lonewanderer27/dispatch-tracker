import { useQuery } from '@tanstack/react-query'
import { getDashboardRevenueByCompany } from '@/features/dashboard/api/getDashboardRevenueByCompany'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries invoiced revenue grouped by bill-to company. */
export function useDashboardRevenueByCompany(dateFrom: string, dateTo: string, enabled = true) {
  return useQuery({
    queryKey: dashboardKeys.chart('revenue-by-company', dateFrom, dateTo),
    queryFn: () => getDashboardRevenueByCompany(supabase, { dateFrom, dateTo }),
    enabled,
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
