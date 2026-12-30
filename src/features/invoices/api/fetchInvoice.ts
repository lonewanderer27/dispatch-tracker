import type { AppSupabaseClient } from '@/shared/supabase'
import type { Tables } from '@/types/db'
import { throwIfError } from '@/features/invoices/utils/rpcError'

/**
 * One invoice with its lines, its style, and the names of who issued it and who is billed. The
 * two company links need the foreign key name, because both point at `companies`.
 */
const INVOICE_SELECT =
  '*, invoice_lines(position, description, service_date, customer_name, service_address, quantity, hours, unit_price), invoice_templates(variant, company_billed_to_id), ' +
  'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
  'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name), ' +
  'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, cleaning_status_id, created_at, schedule, description, total_rate, clients(name)))'

export interface InvoiceLinkedCleaningJob {
  cleaning_job_id: string
  cleaning_jobs: {
    id: string
    cleaning_status_id: string
    created_at: string
    schedule: string
    description: string | null
    total_rate: number
    clients: { name: string } | null
  } | null
}

export type InvoiceDetail = Tables<'invoices'> & {
  invoice_lines: Pick<
    Tables<'invoice_lines'>,
    | 'position'
    | 'description'
    | 'service_date'
    | 'customer_name'
    | 'service_address'
    | 'quantity'
    | 'hours'
    | 'unit_price'
  >[]
  invoice_templates: { variant: string; company_billed_to_id?: string | null } | null
  issuer: { name: string } | null
  bill_to_company: { name: string } | null
  clients: { name: string } | null
  invoice_cleaning_jobs: InvoiceLinkedCleaningJob[]
}

/** Reads one invoice for the Edit and View pages; null when it does not exist (or is hidden). */
export async function fetchInvoice(
  client: AppSupabaseClient,
  invoiceId: string,
): Promise<InvoiceDetail | null> {
  const { data, error } = await client
    .from('invoices')
    .select(INVOICE_SELECT)
    .eq('id', invoiceId)
    .order('position', { referencedTable: 'invoice_lines' })
    .maybeSingle()
  throwIfError(error)
  return data as InvoiceDetail | null
}
