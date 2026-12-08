import type { ClientPropertyInput } from '@/features/clients/utils/propertyInput'
import type { AppSupabaseClient } from '@/shared/supabase'

/** Calls update_client_property: replaces every editable field of a property. Returns its id. */
export async function updateClientProperty(
  client: AppSupabaseClient,
  propertyId: string,
  input: ClientPropertyInput,
): Promise<string> {
  const { data, error } = await client.rpc('update_client_property', {
    p_property_id: propertyId,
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
