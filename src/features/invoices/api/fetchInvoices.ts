import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'
import type { InvoiceQuery } from '@/features/invoices/utils/invoiceQuery'
import { throwIfError } from '@/features/invoices/utils/rpcError'

type InvoicePageRow = Database['public']['Functions']['get_invoices']['Returns'][number]

/**
 * One row of the Invoices list. The generated type says every column is always set; the due and
 * paid dates are optional, so they can be null.
 */
export type InvoiceListRow = Omit<InvoicePageRow, 'total_count' | 'due_date' | 'paid_on'> & {
  due_date: string | null
  paid_on: string | null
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
  }))
  return { rows, total: pageRows[0]?.total_count ?? 0 }
}
