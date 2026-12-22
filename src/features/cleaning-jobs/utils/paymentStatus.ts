import type { ColorMotif } from '@/shared/color-motif/colorMotif'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import type { CleaningJobListRow } from '@/types/db'

export interface PaymentStatusBadge {
  label: string
  motif: ColorMotif
  tooltip: string | null
}

type PaymentStatusInput = Pick<
  CleaningJobListRow,
  | 'payment_status'
  | 'payment_percent'
  | 'payment_invoice_number'
  | 'payment_invoice_total'
  | 'payment_paid_amount'
>

/** Maps a cleaning job's database payment status into its display label, pill colour, and tooltip. */
export function formatJobPaymentStatus(row: PaymentStatusInput): PaymentStatusBadge {
  const invoiceNo = row.payment_invoice_number
  const total = row.payment_invoice_total
  const paid = row.payment_paid_amount ?? 0
  const invoiceTooltip =
    invoiceNo && total !== null
      ? paid > 0 && paid < total
        ? `${invoiceNo} · ${formatCad(paid)} / ${formatCad(total)} paid`
        : `${invoiceNo} · ${formatCad(total)}`
      : null

  switch (row.payment_status) {
    case 'draft':
      return { label: 'Draft Invoice', motif: 'gold', tooltip: invoiceTooltip }
    case 'awaiting_payment':
      return { label: 'Awaiting Payment', motif: 'blue', tooltip: invoiceTooltip }
    case 'partial':
      return {
        label: `${String(row.payment_percent ?? 0)}% Downpayment`,
        motif: 'orange',
        tooltip: invoiceTooltip,
      }
    case 'paid':
      return { label: 'Fully Paid', motif: 'green', tooltip: invoiceTooltip }
    case 'no_invoice':
    default:
      return { label: 'No Invoice', motif: 'default', tooltip: null }
  }
}
