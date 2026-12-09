// Turns a Create invoice prefill into the invoice form's starting values. Pure.
import type { InvoicePrefill } from '@/shared/invoice-prefill/invoicePrefill'
import { newInvoiceValues, type InvoiceFormValues } from '@/features/invoices/utils/invoiceForm'

/**
 * A new invoice (billed to a client, dated today, one empty line) with the prefill's values where
 * they are present: the issuing company, the billed client, and one line for the job's work.
 */
export function invoicePrefillValues(prefill: InvoicePrefill): InvoiceFormValues {
  const values = newInvoiceValues()
  const description = prefill.description?.trim() ?? ''
  const amount = prefill.amount
  return {
    ...values,
    ...(prefill.issuerId ? { issued_by_company_id: prefill.issuerId } : {}),
    ...(prefill.clientId ? { client_id: prefill.clientId } : {}),
    ...(description !== '' || amount !== undefined
      ? { lines: [{ description, quantity: 1, unit_price: amount ?? null }] }
      : {}),
  }
}
