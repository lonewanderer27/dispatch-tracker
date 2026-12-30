import type { AppSupabaseClient } from '@/shared/supabase'
import { compareVariants } from '@/features/invoices/utils/invoiceVariants'
import { throwIfError } from '@/features/invoices/utils/rpcError'

/** The current template of one style: its highest approved (non-draft) version. */
export interface IssuerTemplate {
  id: string
  variant: string
  version: number
  company_billed_to_id: string | null
  default_show_qty: boolean
  default_show_hours: boolean
}

/**
 * The styles a company can issue with (0018): for each variant that has an approved row, the row
 * with the highest version. When `billToCompanyId` is given, a matching `company_billed_to_id`
 * template overrides the general (`null`) template of that variant. Sorted Classic, Modern,
 * Two-Tone, Bold Header, then any other.
 */
export async function fetchIssuerTemplates(
  client: AppSupabaseClient,
  companyId: string,
  billToCompanyId?: string,
): Promise<IssuerTemplate[]> {
  const { data, error } = await client
    .from('invoice_templates')
    .select('id, variant, version, company_billed_to_id, default_show_qty, default_show_hours')
    .eq('company_id', companyId)
    .eq('draft', false)
    .order('version', { ascending: false })
  throwIfError(error)

  const general = new Map<string, IssuerTemplate>()
  const specific = new Map<string, IssuerTemplate>()

  // Rows arrive newest version first, so the first row seen per variant/scope wins.
  for (const row of data ?? []) {
    if (row.company_billed_to_id === null) {
      if (!general.has(row.variant)) general.set(row.variant, row)
    } else if (billToCompanyId && row.company_billed_to_id === billToCompanyId) {
      if (!specific.has(row.variant)) specific.set(row.variant, row)
    }
  }

  const merged = new Map<string, IssuerTemplate>(general)
  for (const [variant, row] of specific) {
    merged.set(variant, row)
  }

  return [...merged.values()].sort((a, b) => compareVariants(a.variant, b.variant))
}
