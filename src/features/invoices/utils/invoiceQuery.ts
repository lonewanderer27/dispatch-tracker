// The Invoices list's query model (search, status filter, voided, sort, page). Pure data.
export type InvoiceSortKey = 'date' | 'number' | 'client' | 'issuer' | 'total' | 'status'
export type InvoiceSortDirection = 'asc' | 'desc'

export interface InvoiceQuery {
  /**
   * Words typed in the search box. Each word must match the invoice number, the bill-to name or
   * the client of a linked cleaning job.
   */
  search: string
  /** Statuses the list is limited to. Empty means every status (Void only with `showVoid`). */
  statusIds: string[]
  /** Issuing companies (Bill From) the list is limited to. Empty means every company. */
  issuerIds: string[]
  /** Recipients (Billed To: clients or companies) the list is limited to. Empty means every recipient. */
  billToIds: string[]
  /** Voided invoices are hidden unless this is on. */
  showVoid: boolean
  sortBy: InvoiceSortKey
  sortDir: InvoiceSortDirection
  page: number
  pageSize: number
}

export const INVOICE_SORT_KEYS: readonly InvoiceSortKey[] = [
  'date',
  'number',
  'client',
  'issuer',
  'total',
  'status',
]

export const INVOICE_PAGE_SIZES: readonly number[] = [10, 25, 50]

export const DEFAULT_INVOICE_QUERY: InvoiceQuery = {
  search: '',
  statusIds: [],
  issuerIds: [],
  billToIds: [],
  showVoid: false,
  sortBy: 'date',
  sortDir: 'desc',
  page: 1,
  pageSize: 10,
}
