import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchInvoicePayments } from '@/features/invoices/api/fetchInvoicePayments'
import { INVOICE_LIST_STALE_TIME_MS, invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/** Recorded payments for one invoice, ordered chronologically. */
export function useInvoicePayments(invoiceId: string | undefined) {
  return useQuery({
    queryKey: invoiceKeys.payments(invoiceId ?? ''),
    queryFn: invoiceId ? () => fetchInvoicePayments(supabase, invoiceId) : skipToken,
    staleTime: INVOICE_LIST_STALE_TIME_MS,
  })
}
