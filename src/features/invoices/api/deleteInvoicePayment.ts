import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

export interface DeleteInvoicePaymentInput {
  paymentId: string
}

/** Removes one payment row via delete_invoice_payment. Throws RpcError on failure. */
export async function deleteInvoicePayment(
  client: AppSupabaseClient,
  input: DeleteInvoicePaymentInput,
): Promise<void> {
  const { error } = await client.rpc('delete_invoice_payment', {
    p_payment_id: input.paymentId,
  })
  throwIfError(error)
}
