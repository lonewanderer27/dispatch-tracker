import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

/** Calls issue_invoice: Draft to Sent, which locks the template it uses. */
export async function issueInvoice(client: AppSupabaseClient, invoiceId: string): Promise<void> {
  const { error } = await client.rpc('issue_invoice', { p_invoice_id: invoiceId })
  throwIfError(error)
}
