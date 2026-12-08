import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Calls delete_client_property: deletes a property. A property that a cleaning job uses is refused,
 * with the database's message.
 */
export async function deleteClientProperty(
  client: AppSupabaseClient,
  propertyId: string,
): Promise<void> {
  const { error } = await client.rpc('delete_client_property', { p_property_id: propertyId })
  if (error) throw new Error(error.message)
}
