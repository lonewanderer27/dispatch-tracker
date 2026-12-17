import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchClientJobContact } from '@/features/invoices/api/fetchClientJobContact'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/** The billed client's latest job contact and address. Nothing is asked until a client is chosen. */
export function useClientJobContact(clientId: string | undefined) {
  return useQuery({
    queryKey: invoiceKeys.clientJob(clientId ?? ''),
    queryFn: clientId ? () => fetchClientJobContact(supabase, clientId) : skipToken,
  })
}
