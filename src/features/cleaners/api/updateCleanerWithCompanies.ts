import type { AppSupabaseClient } from '@/shared/supabase'
import type { CleanerUpdateInput } from '@/features/cleaners/api/types'

/**
 * Calls update_cleaner_and_companies: changes the cleaner's names and makes their company links
 * match company_ids, in one database transaction. The database rejects anyone who is not allowed
 * to change the cleaner, and then nothing is changed.
 */
export async function updateCleanerWithCompanies(
  client: AppSupabaseClient,
  input: CleanerUpdateInput,
): Promise<void> {
  const { error } = await client.rpc('update_cleaner_and_companies', {
    p_cleaner_id: input.id,
    p_first_name: input.first_name,
    p_last_name: input.last_name,
    // An omitted middle name becomes null in the database.
    p_middle_name: input.middle_name ?? undefined,
    p_company_ids: input.company_ids,
    p_hours: input.hours ?? undefined,
    p_effective_from: input.effectiveFrom ?? undefined,
    p_effective_to: input.effectiveTo ?? undefined,
    p_company_started_at: input.company_started_at ?? undefined,
  })
  if (error) throw new Error(error.message)
}
