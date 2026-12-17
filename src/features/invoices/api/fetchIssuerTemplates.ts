import type { AppSupabaseClient } from '@/shared/supabase'
import { compareVariants } from '@/features/invoices/utils/invoiceVariants'
import { throwIfError } from '@/features/invoices/utils/rpcError'

/** The current template of one style: its highest approved (non-draft) version. */
export interface IssuerTemplate {
  id: string
  variant: string
  version: number
}

/**
 * The styles a company can issue with (0018): for each variant that has an approved row, the row
 * with the highest version. Sorted Classic, Modern, Two-Tone, Bold Header, then any other.
 */
export async function fetchIssuerTemplates(
  client: AppSupabaseClient,
  companyId: string,
): Promise<IssuerTemplate[]> {
  const { data, error } = await client
    .from('invoice_templates')
    .select('id, variant, version')
    .eq('company_id', companyId)
    .eq('draft', false)
    .order('version', { ascending: false })
  throwIfError(error)
  const current = new Map<string, IssuerTemplate>()
  // Highest version first, so the first row of each variant is its current template.
  for (const row of data ?? []) {
    if (!current.has(row.variant)) current.set(row.variant, row)
  }
  return [...current.values()].sort((a, b) => compareVariants(a.variant, b.variant))
}
