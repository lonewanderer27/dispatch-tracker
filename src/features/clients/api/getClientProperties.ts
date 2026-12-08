import type { AppSupabaseClient } from '@/shared/supabase'
import type { ClientProperty } from '@/types/db'

/**
 * Calls get_client_properties: the properties of these clients, ordered by client and address, each
 * with its one-line address. An empty list of ids gives no properties.
 */
export async function getClientProperties(
  client: AppSupabaseClient,
  clientIds: string[],
): Promise<ClientProperty[]> {
  const { data, error } = await client.rpc('get_client_properties', { p_client_ids: clientIds })
  if (error) throw new Error(error.message)
  return data
}
