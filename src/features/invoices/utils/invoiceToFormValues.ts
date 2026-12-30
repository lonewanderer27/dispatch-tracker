import dayjs from 'dayjs'
import type { InvoiceDetail } from '@/features/invoices/api/fetchInvoice'
import type { InvoiceFormValues } from '@/features/invoices/utils/invoiceForm'

/** A saved draft as the invoice form's values, its lines in their saved order and its linked jobs. */
export function invoiceToFormValues(invoice: InvoiceDetail): InvoiceFormValues {
  return {
    issued_by_company_id: invoice.issued_by_company_id,
    bill_to_kind: invoice.client_id ? 'client' : 'company',
    client_id: invoice.client_id ?? undefined,
    bill_to_company_id: invoice.bill_to_company_id ?? undefined,
    cleaning_job_ids: invoice.invoice_cleaning_jobs.map((link) => link.cleaning_job_id),
    variant: invoice.invoice_templates?.variant,
    show_qty: invoice.show_qty,
    show_hours: invoice.show_hours,
    invoice_date: dayjs(invoice.invoice_date),
    due_date: invoice.due_date ? dayjs(invoice.due_date) : null,
    tip: invoice.tip > 0 ? invoice.tip : null,
    notes: invoice.notes ?? '',
    terms_and_conditions: invoice.terms_and_conditions ?? '',
    lines: [...invoice.invoice_lines]
      .sort((a, b) => a.position - b.position)
      .map((line) => ({
        description: line.description ?? '',
        service_date: line.service_date ? dayjs(line.service_date) : null,
        customer_name: line.customer_name ?? '',
        service_address: line.service_address ?? '',
        quantity: line.quantity ?? (invoice.show_qty ? 1 : null),
        hours: line.hours ?? null,
        unit_price: line.unit_price,
      })),
  }
}
