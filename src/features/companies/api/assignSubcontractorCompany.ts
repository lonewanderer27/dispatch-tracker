import type { AppSupabaseClient } from '@/shared/supabase'

export interface AssignSubcontractorCompanyInput {
  parentCompanyId: string
  /** The full set of companies that work for the parent. An empty list unlinks every one. */
  childCompanyIds: string[]
}

/**
 * Calls assign_subcontractor_company. Throws the database message when the user may not change
 * companies, a company is gone, or a rule is broken (a company that already works for another
 * company, or a subcontractor with subcontractors).
 */
export async function assignSubcontractorCompany(
  client: AppSupabaseClient,
  { parentCompanyId, childCompanyIds }: AssignSubcontractorCompanyInput,
): Promise<void> {
  const { error } = await client.rpc('assign_subcontractor_company', {
    p_parent_company_id: parentCompanyId,
    p_child_company_ids: childCompanyIds,
  })
  if (error) throw new Error(error.message)
}
