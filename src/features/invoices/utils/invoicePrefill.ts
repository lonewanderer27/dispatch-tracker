// Turns a Create invoice prefill into the invoice form's starting values. Pure.
import dayjs from 'dayjs'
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
  const hasSingleExtras =
    prefill.serviceDate !== undefined ||
    prefill.customerName !== undefined ||
    prefill.serviceAddress !== undefined
  const prefillLines =
    prefill.lines && prefill.lines.length > 0
      ? prefill.lines.map((line) => ({
          description: line.description.trim(),
          service_date: line.serviceDate ? dayjs(line.serviceDate) : null,
          customer_name: line.customerName ?? '',
          service_address: line.serviceAddress ?? '',
          quantity: 1,
          hours: line.hours ?? null,
          unit_price: line.amount ?? null,
        }))
      : description !== '' || amount !== undefined || prefill.hours !== undefined || hasSingleExtras
        ? [
            {
              description,
              service_date: prefill.serviceDate ? dayjs(prefill.serviceDate) : null,
              customer_name: prefill.customerName ?? '',
              service_address: prefill.serviceAddress ?? '',
              quantity: 1,
              hours: prefill.hours ?? null,
              unit_price: amount ?? null,
            },
          ]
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
