import type { ClientPropertyInput } from '@/features/clients/utils/propertyInput'
import type { AppSupabaseClient } from '@/shared/supabase'

/** Calls create_client_property: adds a property to a client. Returns the new property id. */
export async function createClientProperty(
  client: AppSupabaseClient,
  clientId: string,
  input: ClientPropertyInput,
): Promise<string> {
  const { data, error } = await client.rpc('create_client_property', {
    p_client_id: clientId,
    p_property_type_id: input.propertyTypeId,
    p_address_line_1: input.addressLine1,
    p_city: input.city,
    p_province_state: input.provinceState,
    p_postal_code: input.postalCode,
    p_country_code: input.countryCode,
    p_sqft: input.sqft,
    p_address_line_2: input.addressLine2,
    p_parking_instructions: input.parkingInstructions,
  })
  if (error) throw new Error(error.message)
  return data
}
