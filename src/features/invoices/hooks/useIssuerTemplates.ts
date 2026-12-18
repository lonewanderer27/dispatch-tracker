import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchIssuerTemplates } from '@/features/invoices/api/fetchIssuerTemplates'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/**
 * The styles the issuing company can use, taking `billToCompanyId` overrides into account.
 * Nothing is asked until a company is chosen.
 */
export function useIssuerTemplates(companyId: string | undefined, billToCompanyId?: string) {
  return useQuery({
    queryKey: invoiceKeys.templates(companyId ?? '', billToCompanyId),
    queryFn: companyId
      ? () => fetchIssuerTemplates(supabase, companyId, billToCompanyId)
      : skipToken,
  })
}
