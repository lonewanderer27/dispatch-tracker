import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchBillingDetails } from '@/features/invoices/api/fetchBillingDetails'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/** The issuing company's billing details. Nothing is asked until a company is chosen. */
export function useBillingDetails(companyId: string | undefined) {
  return useQuery({
    queryKey: invoiceKeys.billing(companyId ?? ''),
    queryFn: companyId ? () => fetchBillingDetails(supabase, companyId) : skipToken,
  })
}
