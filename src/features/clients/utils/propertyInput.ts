import type { PropertyValues } from '@/shared/property/propertyForm'
import type { ClientProperty } from '@/types/db'

/** What the create and update functions take. An empty optional value is `undefined`. */
export interface ClientPropertyInput {
  propertyTypeId: string
  addressLine1: string
  city: string
  provinceState: string
  postalCode: string
  countryCode: string
  sqft?: number
  addressLine2?: string
  parkingInstructions?: string
}

/** The form values as the function input. A cleared number or text becomes undefined. */
export function toPropertyInput(values: PropertyValues): ClientPropertyInput {
  return {
    propertyTypeId: values.property_type_id ?? '',
    addressLine1: values.address_line_1 ?? '',
    city: values.city ?? '',
    provinceState: values.province_state ?? '',
    postalCode: values.postal_code ?? '',
    countryCode: values.country_code ?? '',
    sqft: values.sqft ?? undefined,
    addressLine2: values.address_line_2 ?? undefined,
    parkingInstructions: values.parking_instructions ?? undefined,
  }
}

/** A saved property as form values. A null becomes undefined, which is how the form holds "empty". */
export function toFormValues(property: ClientProperty): PropertyValues {
  return {
    property_type_id: property.property_type_id,
    sqft: property.sqft ?? undefined,
    address_line_1: property.address_line_1,
    address_line_2: property.address_line_2 ?? undefined,
    city: property.city,
    province_state: property.province_state,
    postal_code: property.postal_code,
    country_code: property.country_code,
    parking_instructions: property.parking_instructions ?? undefined,
  }
}
