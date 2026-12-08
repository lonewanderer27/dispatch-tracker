import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchIssuerTemplates } from '@/features/invoices/api/fetchIssuerTemplates'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/** The styles the issuing company can use. Nothing is asked until a company is chosen. */
export function useIssuerTemplates(companyId: string | undefined) {
  return useQuery({
    queryKey: invoiceKeys.templates(companyId ?? ''),
    queryFn: companyId ? () => fetchIssuerTemplates(supabase, companyId) : skipToken,
  })
}
