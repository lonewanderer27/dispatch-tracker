import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

export interface VoidInvoiceInput {
  invoiceId: string
  /** The status the screen showed (Draft or Sent); refused (40001) if it has moved on. */
  expectedStatusId: string
  reason: string | null
}

/** Calls void_invoice (Draft or Sent to Void, final). Throws an RpcError with the message and code. */
export async function voidInvoice(
  client: AppSupabaseClient,
  input: VoidInvoiceInput,
): Promise<void> {
  const { error } = await client.rpc('void_invoice', {
    p_invoice_id: input.invoiceId,
    p_expected_status_id: input.expectedStatusId,
    p_reason: input.reason ?? undefined,
  })
  throwIfError(error)
}
