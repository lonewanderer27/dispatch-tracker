import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'
import type { InvoiceQuery } from '@/features/invoices/utils/invoiceQuery'
import type { InvoiceListJob } from '@/features/invoices/utils/invoiceJobLabel'
import { throwIfError } from '@/features/invoices/utils/rpcError'

type InvoicePageRow = Database['public']['Functions']['get_invoices']['Returns'][number]

/**
 * One row of the Invoices list. The generated type says every column is always set; the due and
 * paid dates are optional and a client-billed invoice has no bill-to colour, so they can be null.
 * The linked jobs come back as jsonb; this is the shape get_invoices builds.
 */
export type InvoiceListRow = Omit<
  InvoicePageRow,
  'total_count' | 'due_date' | 'paid_on' | 'bill_to_color' | 'linked_jobs'
> & {
  due_date: string | null
  paid_on: string | null
  /** The billed company's colour; null when a client is billed. */
  bill_to_color: string | null
  /** The cleaning jobs the invoice covers, oldest first. */
  linked_jobs: InvoiceListJob[]
}

/** One page of the Invoices list, with the total of every match. */
export interface InvoicePage {
  rows: InvoiceListRow[]
  total: number
}

/** Calls get_invoices: one page of invoices, searched, filtered and sorted in the database. */
export async function fetchInvoices(
  client: AppSupabaseClient,
  query: InvoiceQuery,
): Promise<InvoicePage> {
  const { data, error } = await client.rpc('get_invoices', {
    p_search: query.search.trim() === '' ? undefined : query.search,
    p_status_ids: query.statusIds.length > 0 ? query.statusIds : undefined,
    p_include_void: query.showVoid,
    p_sort_by: query.sortBy,
    p_sort_dir: query.sortDir,
    p_page: query.page,
    p_page_size: query.pageSize,
    p_issuer_ids: query.issuerIds.length > 0 ? query.issuerIds : undefined,
    p_bill_to_ids: query.billToIds.length > 0 ? query.billToIds : undefined,
  })
  throwIfError(error)
  const pageRows = data ?? []
  const rows: InvoiceListRow[] = pageRows.map((row) => ({
    id: row.id,
    invoice_number: row.invoice_number,
    invoice_date: row.invoice_date,
    due_date: row.due_date,
    bill_to_name: row.bill_to_name,
    bill_to_kind: row.bill_to_kind,
    issued_by_name: row.issued_by_name,
    total: row.total,
    status_id: row.status_id,
    status_name: row.status_name,
    paid_on: row.paid_on,
    updated_at: row.updated_at,
    issued_by_color: row.issued_by_color,
    bill_to_color: row.bill_to_color,
    linked_jobs: row.linked_jobs as unknown as InvoiceListJob[],
    paid_amount: row.paid_amount,
  }))
  return { rows, total: pageRows[0]?.total_count ?? 0 }
}
