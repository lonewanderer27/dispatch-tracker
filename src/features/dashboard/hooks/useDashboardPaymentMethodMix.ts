import { useQuery } from '@tanstack/react-query'
import { getDashboardPaymentMethodMix } from '@/features/dashboard/api/getDashboardPaymentMethodMix'
import { DASHBOARD_STALE_TIME_MS, dashboardKeys } from '@/features/dashboard/utils/dashboardKeys'
import { supabase } from '@/shared/supabase'

/** Queries payment totals grouped by payment_method. */
export function useDashboardPaymentMethodMix(dateFrom: string, dateTo: string, enabled = true) {
  return useQuery({
    queryKey: dashboardKeys.chart('payment-method-mix', dateFrom, dateTo),
    queryFn: () => getDashboardPaymentMethodMix(supabase, { dateFrom, dateTo }),
    enabled,
    staleTime: DASHBOARD_STALE_TIME_MS,
  })
}
