import type { AppSupabaseClient } from '@/shared/supabase'
import { throwIfError } from '@/features/invoices/utils/rpcError'

export interface MarkInvoicePaidInput {
  invoiceId: string
  /** The status the screen showed; the change is refused (40001) if it has moved on. */
  expectedStatusId: string
  /** `YYYY-MM-DD`, not in the future. */
  paidOn: string
  method: string | null
  reference: string | null
  note?: string | null
}

/** Calls mark_invoice_paid (Sent to Paid). Throws an RpcError with the database message and code. */
export async function markInvoicePaid(
  client: AppSupabaseClient,
  input: MarkInvoicePaidInput,
): Promise<void> {
  const { error } = await client.rpc('mark_invoice_paid', {
    p_invoice_id: input.invoiceId,
    p_expected_status_id: input.expectedStatusId,
    p_paid_on: input.paidOn,
    p_payment_method: input.method ?? undefined,
    p_payment_reference: input.reference ?? undefined,
    p_note: input.note ?? undefined,
  })
  throwIfError(error)
}
