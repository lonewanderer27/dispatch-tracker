import { googleMapsSearchUrl } from '@/shared/maps/googleMapsUrl'

/** The property fields of a form. Every field starts empty. */
export interface PropertyValues {
  property_type_id?: string
  sqft?: number
  address_line_1?: string
  address_line_2?: string
  city?: string
  province_state?: string
  postal_code?: string
  country_code?: string
  parking_instructions?: string
}

/** Column span for each field: three across from lg, two from md, one below. */
export const PROPERTY_FIELD_COL = { xs: 24, md: 12, lg: 8 } as const
/** Four across from lg. For the property fields on the Edit Client page. */
export const PROPERTY_FIELD_COL_FOUR = { xs: 24, lg: 6 } as const

/** The address on one line, in the order the database builds it. Blank parts are skipped. */
export function propertyAddress(property: PropertyValues | undefined): string {
  if (!property) return ''
  return [
    property.address_line_1,
    property.address_line_2,
    property.city,
    property.province_state,
    property.postal_code,
    property.country_code,
  ]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(', ')
}

/**
 * The Google Maps link for the address, or null until it is complete: address line 1, city,
 * province / state, postal code and country code must all have a value.
 */
export function propertyMapUrl(property: PropertyValues | undefined): string | null {
  const complete = [
    property?.address_line_1,
    property?.city,
    property?.province_state,
    property?.postal_code,
    property?.country_code,
  ].every((part) => (part?.trim() ?? '') !== '')
  return complete ? googleMapsSearchUrl(propertyAddress(property)) : null
}

const COMPARED_FIELDS: (keyof PropertyValues)[] = [
  'property_type_id',
  'sqft',
  'address_line_1',
  'address_line_2',
  'city',
  'province_state',
  'postal_code',
  'country_code',
  'parking_instructions',
]

/**
 * True when `current` differs from `initial` in any field. A missing value and an empty one count
 * as the same. `current` is undefined before the form has any values.
 */
export function hasPropertyChanges(
  initial: PropertyValues,
  current: PropertyValues | undefined,
): boolean {
  if (!current) return false
  return COMPARED_FIELDS.some(
    (field) => String(initial[field] ?? '') !== String(current[field] ?? ''),
  )
}
