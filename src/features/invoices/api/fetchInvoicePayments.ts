import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'
import { throwIfError } from '@/features/invoices/utils/rpcError'

type PaymentRow = Database['public']['Functions']['get_invoice_payments']['Returns'][number]

/** One recorded payment against an invoice, ordered chronologically. */
export type InvoicePayment = Omit<PaymentRow, 'payment_method' | 'payment_reference' | 'note'> & {
  payment_method: string | null
  payment_reference: string | null
  note: string | null
}

/** Calls get_invoice_payments: returns all payments recorded for one invoice. */
export async function fetchInvoicePayments(
  client: AppSupabaseClient,
  invoiceId: string,
): Promise<InvoicePayment[]> {
  const { data, error } = await client.rpc('get_invoice_payments', {
    p_invoice_id: invoiceId,
  })
  throwIfError(error)
  return (data ?? []).map((row) => ({
    id: row.id,
    invoice_id: row.invoice_id,
    amount: row.amount,
    paid_on: row.paid_on,
    payment_method: row.payment_method,
    payment_reference: row.payment_reference,
    note: row.note,
    created_at: row.created_at,
  }))
}
