// Turns a Create invoice prefill into the invoice form's starting values. Pure.
import type { InvoicePrefill } from '@/shared/invoice-prefill/invoicePrefill'
import { newInvoiceValues, type InvoiceFormValues } from '@/features/invoices/utils/invoiceForm'

/**
 * A new invoice (billed to a client, dated today, one empty line) with the prefill's values where
 * they are present: the issuing company, the billed client, linked cleaning jobs, and one or more
 * lines for the jobs' work.
 */
export function invoicePrefillValues(prefill: InvoicePrefill): InvoiceFormValues {
  const values = newInvoiceValues()
  const description = prefill.description?.trim() ?? ''
  const amount = prefill.amount
  const prefillLines =
    prefill.lines && prefill.lines.length > 0
      ? prefill.lines.map((line) => ({
          description: line.description.trim(),
          quantity: 1,
          unit_price: line.amount ?? null,
        }))
      : description !== '' || amount !== undefined
        ? [{ description, quantity: 1, unit_price: amount ?? null }]
        : undefined
  return {
    ...values,
    ...(prefill.issuerId ? { issued_by_company_id: prefill.issuerId } : {}),
    bill_to_kind: prefill.billToKind ?? 'client',
    ...(prefill.clientId ? { client_id: prefill.clientId } : {}),
    ...(prefill.billToCompanyId ? { bill_to_company_id: prefill.billToCompanyId } : {}),
    cleaning_job_ids: prefill.cleaningJobIds ?? [],
    ...(prefillLines ? { lines: prefillLines } : {}),
  }
}
