import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Atomically switches the default company via set_default_company (0084).
 * Throws the database message when the caller lacks permission or the company does not exist.
 */
export async function setDefaultCompany(
  client: AppSupabaseClient,
  companyId: string,
): Promise<void> {
  const { error } = await client.rpc('set_default_company', {
    p_company_id: companyId,
  })
  if (error) throw new Error(error.message)
}
