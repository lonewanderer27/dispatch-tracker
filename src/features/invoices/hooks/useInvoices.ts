import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchInvoices } from '@/features/invoices/api/fetchInvoices'
import { INVOICE_LIST_STALE_TIME_MS, invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import type { InvoiceQuery } from '@/features/invoices/utils/invoiceQuery'
import { supabase } from '@/shared/supabase'

/** get_invoices for one query. Keeps the previous page on screen while the next one loads. */
export function useInvoices(query: InvoiceQuery) {
  return useQuery({
    queryKey: invoiceKeys.list(query),
    queryFn: () => fetchInvoices(supabase, query),
    staleTime: INVOICE_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  })
}
