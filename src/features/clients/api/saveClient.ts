import type { AppSupabaseClient } from '@/shared/supabase'

export interface SaveClientInput {
  /** The client to update; omitted to create one. */
  id?: string
  companyId: string
  name: string
  /** The full chosen set of preferred cleaners. */
  preferredCleanerIds: string[]
}

/**
 * Calls save_client: creates or updates a client and sets its preferred cleaners in one database
 * transaction. Returns the client id. The database rejects anyone who may not write clients.
 */
export async function saveClient(
  client: AppSupabaseClient,
  input: SaveClientInput,
): Promise<string> {
  const { data, error } = await client.rpc('save_client', {
    p_company_id: input.companyId,
    p_name: input.name,
    p_preferred_cleaner_ids: input.preferredCleanerIds,
    p_client_id: input.id,
  })
  if (error) throw new Error(error.message)
  return data
}
