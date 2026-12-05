import type { AppSupabaseClient } from '@/shared/supabase'

export interface SetClientPreferredCleanerInput {
  clientId: string
  cleanerId: string
  /** True marks the cleaner as preferred for the client; false removes the mark. */
  preferred: boolean
}

/**
 * Calls set_client_preferred_cleaner. Throws the database message when the user may not change
 * preferred cleaners, when the client is gone, or when the cleaner does not work for the client's company.
 */
export async function setClientPreferredCleaner(
  client: AppSupabaseClient,
  { clientId, cleanerId, preferred }: SetClientPreferredCleanerInput,
): Promise<void> {
  const { error } = await client.rpc('set_client_preferred_cleaner', {
    p_client_id: clientId,
    p_cleaner_id: cleanerId,
    p_preferred: preferred,
  })
  if (error) throw new Error(error.message)
}
