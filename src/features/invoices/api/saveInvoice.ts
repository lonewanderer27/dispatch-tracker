import type { AppSupabaseClient } from '@/shared/supabase'
import type { Database } from '@/types/database.types'
import type { InvoiceLineInput } from '@/features/invoices/api/renderInvoice'
import { RpcError, throwIfError } from '@/features/invoices/utils/rpcError'

type SaveInvoiceArgs = Database['public']['Functions']['save_invoice']['Args']

export interface SaveInvoiceInput {
  /** null to create a draft. */
  invoiceId: string | null
  /** The draft's updated_at exactly as loaded (never through Date: it has microseconds); null to create. */
  expectedUpdatedAt: string | null
  issuedByCompanyId: string
  /** Exactly one of clientId and billToCompanyId is set. */
  clientId: string | null
  billToCompanyId: string | null
  templateId: string
  /** `YYYY-MM-DD` */
  invoiceDate: string
  dueDate: string | null
  notes: string | null
  termsAndConditions: string | null
  tip?: number
  showQty: boolean
  showHours: boolean
  lines: InvoiceLineInput[]
  /** Cleaning jobs covered by this invoice; null leaves existing links unchanged. */
  cleaningJobIds?: string[] | null
  /** Draft invoice IDs to discard (void) atomically when creating this invoice. */
  replaceDraftIds?: string[] | null
}

/**
 * Calls save_invoice: creates a draft (the database gives it its number) or replaces a draft's dates,
 * notes, terms and conditions, tip and lines, compare-and-set on updated_at (40001 when it changed).
 * Returns the invoice id.
 */
export async function saveInvoice(
  client: AppSupabaseClient,
  input: SaveInvoiceInput,
): Promise<string> {
  const args = {
    p_invoice_id: input.invoiceId,
    p_expected_updated_at: input.expectedUpdatedAt,
    p_issued_by_company_id: input.issuedByCompanyId,
    p_client_id: input.clientId,
    p_bill_to_company_id: input.billToCompanyId,
    p_invoice_template_id: input.templateId,
    p_invoice_date: input.invoiceDate,
    p_due_date: input.dueDate,
    p_notes: input.notes,
    p_lines: input.lines,
    p_terms_and_conditions: input.termsAndConditions,
    p_cleaning_job_ids: input.cleaningJobIds ?? null,
    p_replace_draft_invoice_ids: input.replaceDraftIds ?? null,
    p_tip: input.tip ?? 0,
    p_show_qty: input.showQty,
    p_show_hours: input.showHours,
  }
  // Every argument of save_invoice is sent, null included: PostgREST finds the function by its
  // argument names. The generated type has no `| null` for arguments without a default.
  const { data, error } = await client.rpc('save_invoice', args as unknown as SaveInvoiceArgs)
  throwIfError(error)
  if (typeof data !== 'string') throw new RpcError('The invoice was not saved')
  return data
}
