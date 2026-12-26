// The five invoice statuses: fixed ids from supabase/seeds/20_invoice_statuses.sql (see 0022, 0100).
export const DRAFT_STATUS_ID = '20000000-0000-0000-0000-000000000001'
export const SENT_STATUS_ID = '20000000-0000-0000-0000-000000000002'
export const PAID_STATUS_ID = '20000000-0000-0000-0000-000000000003'
export const VOID_STATUS_ID = '20000000-0000-0000-0000-000000000004'
export const PARTIALLY_PAID_STATUS_ID = '20000000-0000-0000-0000-000000000005'

export interface InvoiceStatus {
  id: string
  name: string
  /** A colour of src/shared/color-motif, for the status pill. */
  motif: string
}

/** The invoice an action works on: its id, its number (for messages) and the status on screen. */
export interface InvoiceRef {
  id: string
  invoice_number: string
  status_id: string
  total?: number
  paid_amount?: number
}

/** Every status, in life-cycle order (the order of the status filter). */
export const INVOICE_STATUSES: readonly InvoiceStatus[] = [
  { id: DRAFT_STATUS_ID, name: 'Draft', motif: 'default' },
  { id: SENT_STATUS_ID, name: 'Sent', motif: 'blue' },
  { id: PARTIALLY_PAID_STATUS_ID, name: 'Partially Paid', motif: 'orange' },
  { id: PAID_STATUS_ID, name: 'Paid', motif: 'green' },
  { id: VOID_STATUS_ID, name: 'Void', motif: 'red' },
]

/** The status with this id, or undefined for an unknown id. */
export function invoiceStatus(id: string | null | undefined): InvoiceStatus | undefined {
  return INVOICE_STATUSES.find((status) => status.id === id)
}
