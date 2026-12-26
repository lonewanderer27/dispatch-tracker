import type { InvoiceUpdateRecord } from '@/shared/status-stepper/lifecycleStatus'
import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Fetches chronological invoice status changes from `invoices_updates` for 1 or N invoices.
 * Short-circuits to `[]` when `invoiceIds` is empty.
 */
export async function fetchInvoicesUpdates(
  client: AppSupabaseClient,
  invoiceIds: readonly string[],
): Promise<InvoiceUpdateRecord[]> {
  const uniqueIds = [...new Set(invoiceIds.filter((id) => id.trim() !== ''))]
  if (uniqueIds.length === 0) return []

  const { data, error } = await client
    .from('invoices_updates')
    .select('id, invoice_id, old_status_id, new_status_id, changed_by, created_at')
    .in('invoice_id', uniqueIds)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw new Error(error.message)
  return data
}
