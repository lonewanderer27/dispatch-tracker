import { useQuery } from '@tanstack/react-query'
import { fetchInvoiceJobOptions } from '@/features/invoices/api/fetchInvoiceJobOptions'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/** Selectable cleaning jobs for the Invoice form, keyed by bill-to target and selected ids. */
export function useInvoiceJobOptions(
  billToKind: 'client' | 'company',
  clientId: string | undefined,
  billToCompanyId: string | undefined,
  selectedIds: readonly string[],
) {
  return useQuery({
    queryKey: invoiceKeys.jobOptions(billToKind, clientId, billToCompanyId, selectedIds),
    queryFn: () =>
      fetchInvoiceJobOptions(supabase, { billToKind, clientId, billToCompanyId, selectedIds }),
  })
}
