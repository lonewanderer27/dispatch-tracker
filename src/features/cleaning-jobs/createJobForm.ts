import type { Dayjs } from 'dayjs'

/** What the Create Cleaning Job form holds. Every field starts empty. */
export interface CleaningJobFormValues {
  schedule?: Dayjs
  company_id?: string
  cleaning_type_ids?: string[]
  client_id?: string
  contact_id?: string
  property_id?: string
  est_hours?: number
  rate?: number
  notes?: string
}

/** Column span for each field: three across from lg, two from md, one below. */
export const FIELD_COL = { xs: 24, md: 12, lg: 8 } as const

/** A contact's name and phone number as shown in a select. The number is skipped when blank. */
export function contactLabel(contact: {
  first_name: string
  last_name: string
  contact_no: string
}): string {
  const name = `${contact.first_name} ${contact.last_name}`
  const phone = contact.contact_no.trim()
  return phone === '' ? name : `${name} · ${phone}`
}

/** A property's address as shown in a select. Blank parts are skipped. */
export function propertyLabel(property: {
  address_line_1: string
  address_line_2: string | null
  city: string
  province_state: string
}): string {
  return [property.address_line_1, property.address_line_2, property.city, property.province_state]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .join(', ')
}

/**
 * The fields that must be emptied when `changed` is edited, so a contact or property never belongs
 * to a different client than the one on screen. Pass the result to `form.setFieldsValue`.
 */
export function dependentFieldsToClear(
  changed: Partial<CleaningJobFormValues>,
): Partial<CleaningJobFormValues> {
  if ('company_id' in changed) {
    return { client_id: undefined, contact_id: undefined, property_id: undefined }
  }
  if ('client_id' in changed) {
    return { contact_id: undefined, property_id: undefined }
  }
  return {}
}
