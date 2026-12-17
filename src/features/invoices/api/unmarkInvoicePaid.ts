import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

export interface UnmarkInvoicePaidInput {
  invoiceId: string
  /** The status the screen showed; the change is refused (40001) if it has moved on. */
  expectedStatusId: string
}

/** Calls unmark_invoice_paid (Paid back to Sent). Throws an RpcError with the message and code. */
export async function unmarkInvoicePaid(
  client: AppSupabaseClient,
  input: UnmarkInvoicePaidInput,
): Promise<void> {
  const { error } = await client.rpc('unmark_invoice_paid', {
    p_invoice_id: input.invoiceId,
    p_expected_status_id: input.expectedStatusId,
  })
  throwIfError(error)
}
