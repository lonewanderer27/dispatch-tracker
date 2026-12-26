import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchInvoicesUpdates } from '@/shared/status-stepper/fetchInvoicesUpdates'
import { supabase } from '@/shared/supabase'

/**
 * Loads `invoices_updates` for 1 or N invoices under `['invoices', ...]` so invoice and payment
 * mutations automatically invalidate and refresh the stepper.
 */
export function useInvoicesUpdates(
  invoiceIds: readonly string[],
  options: { enabled?: boolean } = {},
) {
  const uniqueIds = [...new Set(invoiceIds.filter((id) => id.trim() !== ''))].sort()
  const enabled = (options.enabled ?? true) && uniqueIds.length > 0

  return useQuery({
    queryKey: ['invoices', 'updates', uniqueIds] as const,
    queryFn: enabled ? () => fetchInvoicesUpdates(supabase, uniqueIds) : skipToken,
  })
}
