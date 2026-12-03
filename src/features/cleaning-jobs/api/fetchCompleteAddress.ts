import type { AppSupabaseClient } from '@/shared/supabase'

/** Calls get_complete_address_for_property_id. Null when the property is missing or not visible. */
export async function fetchCompleteAddress(
  client: AppSupabaseClient,
  propertyId: string,
): Promise<string | null> {
  const { data, error } = await client.rpc('get_complete_address_for_property_id', {
    p_property_id: propertyId,
  })
  if (error) throw new Error(error.message)
  return data
}
