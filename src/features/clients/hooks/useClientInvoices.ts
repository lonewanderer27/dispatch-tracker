import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchClientInvoices } from '@/features/clients/api/fetchClientInvoices'
import { clientInvoicesKey } from '@/features/clients/utils/clientKeys'
import { supabase } from '@/shared/supabase'

/** All invoices billed directly to one client, newest first. */
export function useClientInvoices(clientId: string | undefined) {
  return useQuery({
    queryKey: clientInvoicesKey(clientId ?? ''),
    queryFn: clientId ? () => fetchClientInvoices(supabase, clientId) : skipToken,
  })
}
