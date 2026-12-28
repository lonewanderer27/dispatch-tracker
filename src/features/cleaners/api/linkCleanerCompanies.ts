import type { AppSupabaseClient } from '@/shared/supabase'
import type { LinkCleanerCompaniesInput } from '@/features/cleaners/api/types'

/**
 * Calls link_cleaner_companies (0086): links a cleaner to the chosen companies and optionally
 * updates capacity hours in one database transaction.
 */
export async function linkCleanerCompanies(
  client: AppSupabaseClient,
  input: LinkCleanerCompaniesInput,
): Promise<void> {
  const { error } = await client.rpc('link_cleaner_companies', {
    p_cleaner_id: input.cleanerId,
    p_company_ids: input.companyIds,
    p_hours: input.hours ?? undefined,
    p_effective_from: input.effectiveFrom ?? undefined,
    p_effective_to: input.effectiveTo ?? undefined,
    p_company_started_at: input.companyStartedAt ?? undefined,
  })
  if (error) throw new Error(error.message)
}
