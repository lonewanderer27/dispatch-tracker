import type { AppSupabaseClient } from '@/shared/supabase'

export interface AssignWorksForCompaniesInput {
  companyId: string
  /** The full set of parent companies this company works for. An empty list unlinks every one. */
  parentCompanyIds: string[]
}

/**
 * Calls assign_works_for_companies. Throws the database message when the user may not change
 * companies, a company is gone, or a rule is broken (a company with subcontractors, or a parent
 * that works for another company).
 */
export async function assignWorksForCompanies(
  client: AppSupabaseClient,
  { companyId, parentCompanyIds }: AssignWorksForCompaniesInput,
): Promise<void> {
  const { error } = await client.rpc('assign_works_for_companies', {
    p_company_id: companyId,
    p_parent_company_ids: parentCompanyIds,
  })
  if (error) throw new Error(error.message)
}
