import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

export interface RecordInvoicePaymentInput {
  invoiceId: string
  /** The status the screen showed; refused (40001) if it changed. */
  expectedStatusId: string
  amount: number
  /** `YYYY-MM-DD`, not in the future. */
  paidOn: string
  method: string | null
  reference: string | null
  note: string | null
}

/**
 * Calls record_invoice_payment for a partial or settling payment against a Sent invoice.
 * Throws RpcError with the database message and code.
 */
export async function recordInvoicePayment(
  client: AppSupabaseClient,
  input: RecordInvoicePaymentInput,
): Promise<void> {
  const { error } = await client.rpc('record_invoice_payment', {
    p_invoice_id: input.invoiceId,
    p_expected_status_id: input.expectedStatusId,
    p_amount: input.amount,
    p_paid_on: input.paidOn,
    p_payment_method: input.method ?? undefined,
    p_payment_reference: input.reference ?? undefined,
    p_note: input.note ?? undefined,
  })
  throwIfError(error)
}
