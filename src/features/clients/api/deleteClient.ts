import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Calls delete_client: deletes a client with its contacts and preferred cleaners, in one database
 * transaction. A client with cleaning jobs is refused, with the database's message.
 */
export async function deleteClient(client: AppSupabaseClient, clientId: string): Promise<void> {
  const { error } = await client.rpc('delete_client', { p_client_id: clientId })
  if (error) throw new Error(error.message)
}
