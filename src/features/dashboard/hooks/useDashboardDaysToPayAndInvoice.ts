import { useQuery } from '@tanstack/react-query'
import { getDashboardDaysToPayAndInvoice } from '@/features/dashboard/api/getDashboardDaysToPayAndInvoice'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries monthly average days to pay and days to invoice. */
export function useDashboardDaysToPayAndInvoice(
  dateFrom: string,
  dateTo: string,
  timeZone: string,
  enabled = true,
) {
  return useQuery({
    queryKey: dashboardKeys.chart('days-to-pay-and-invoice', dateFrom, dateTo, timeZone),
    queryFn: () => getDashboardDaysToPayAndInvoice(supabase, { dateFrom, dateTo, timeZone }),
    enabled,
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
