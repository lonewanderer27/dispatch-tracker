import type { AppSupabaseClient } from '@/shared/supabase'

const CLIENT_INVOICES_SELECT =
  'id, invoice_number, invoice_date, due_date, total, paid_amount, invoice_status_id, ' +
  'issuer:companies!invoices_issued_by_company_id_fkey(name, color_motif)'

export interface ClientInvoiceRow {
  id: string
  invoice_number: string
  invoice_date: string
  due_date: string | null
  total: number
  paid_amount: number
  invoice_status_id: string
  issuer: { name: string; color_motif: string } | null
}

/** Fetches every invoice billed to one client, newest first. */
export async function fetchClientInvoices(
  client: AppSupabaseClient,
  clientId: string,
): Promise<ClientInvoiceRow[]> {
  const { data, error } = await client
    .from('invoices')
    .select(CLIENT_INVOICES_SELECT)
    .eq('client_id', clientId)
    .order('invoice_date', { ascending: false })
    .order('invoice_number', { ascending: false })
  if (error) throw new Error(error.message)
  return data as unknown as ClientInvoiceRow[]
}
