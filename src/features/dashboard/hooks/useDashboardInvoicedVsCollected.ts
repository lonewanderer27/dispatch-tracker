import { useQuery } from '@tanstack/react-query'
import { getDashboardInvoicedVsCollected } from '@/features/dashboard/api/getDashboardInvoicedVsCollected'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries monthly invoiced subtotal vs cash collected. */
export function useDashboardInvoicedVsCollected(dateFrom: string, dateTo: string) {
  return useQuery({
    queryKey: dashboardKeys.chart('invoiced-vs-collected', dateFrom, dateTo),
    queryFn: () => getDashboardInvoicedVsCollected(supabase, { dateFrom, dateTo }),
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
