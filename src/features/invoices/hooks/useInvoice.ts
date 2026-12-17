import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchInvoice } from '@/features/invoices/api/fetchInvoice'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/** One invoice for the Edit and View pages. `data` is null when it does not exist. */
export function useInvoice(invoiceId: string | undefined) {
  return useQuery({
    queryKey: invoiceKeys.detail(invoiceId ?? ''),
    queryFn: invoiceId ? () => fetchInvoice(supabase, invoiceId) : skipToken,
  })
}
