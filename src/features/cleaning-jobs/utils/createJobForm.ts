import type { Dayjs } from 'dayjs'
import type { PropertyValues } from '@/shared/property/propertyForm'

// The property fields moved to src/shared/property so the Clients page can use them too. These names
// stay, so the rest of this feature keeps its imports.
export {
  propertyAddress as newPropertyAddress,
  propertyMapUrl as newPropertyMapUrl,
} from '@/shared/property/propertyForm'

/** The client typed in for someone who is not in the system yet. Also the new contact's name. */
export interface NewClientValues {
  first_name?: string
  last_name?: string
}

/**
 * A contact typed in for a new contact under an existing client, or the contact number typed in for
 * a new client (then the contact is named after the client, so only contact_no is used).
 */
export interface NewContactValues {
  first_name?: string
  last_name?: string
  contact_no?: string
  /** Optional. Blank is saved as null. */
  messenger_link?: string
  /** Optional. Blank is saved as null. */
  whatsapp?: string
}

/** The property typed in for a client who is not in the system yet. */
export type NewPropertyValues = PropertyValues

/** What the Create Cleaning Job form holds. Every field starts empty. */
export interface CleaningJobFormValues {
  schedule?: Dayjs
  company_id?: string
  cleaning_type_ids?: string[]
  client_id?: string
  contact_id?: string
  property_id?: string
  /** Set only in new-client mode: the first and last name of the client being enrolled. */
  new_client?: NewClientValues
  new_contact?: NewContactValues
  new_property?: NewPropertyValues
  hours?: number
  /** Flat total rate for the whole job in CAD (not an hourly rate). */
  total_rate?: number
  notes?: string
  pets?: string
  /** Optional. The ids of the cleaners assigned to the job. */
  cleaner_ids?: string[]
  recurring_type_id?: string | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

/** The most hours one job can be estimated at (the form and the database both enforce it). */
export const MAX_HOURS = 24
/** The largest total rate the database column (numeric(10,2)) can hold. */
export const MAX_TOTAL_RATE = 99999999.99
/** The most characters the pets text can hold (the form and the database both enforce it). */
export const MAX_PETS = 500

/** Column span for each field: three across from lg, two from md, one below. */
export const FIELD_COL = { xs: 24, md: 12, lg: 8 } as const

/** A contact's name: the first and last name, skipping a missing or blank part. */
export function contactName(contact: { first_name: string; last_name: string | null }): string {
  return [contact.first_name, contact.last_name]
    .filter((part): part is string => part !== null && part.trim() !== '')
    .map((part) => part.trim())
    .join(' ')
}

/** A contact's name and phone number as shown in a select. The number is skipped when blank or missing. */
export function contactLabel(contact: {
  first_name: string
  last_name: string | null
  contact_no: string | null
}): string {
  const name = contactName(contact)
  const phone = contact.contact_no?.trim() ?? ''
  return phone === '' ? name : `${name} · ${phone}`
}

/** A contact's name with the number in brackets, as shown on the job screen. Skips a missing number. */
export function contactSummary(contact: {
  first_name: string
  last_name: string | null
  contact_no: string | null
}): string {
  const name = contactName(contact)
  const phone = contact.contact_no?.trim() ?? ''
  return phone === '' ? name : `${name} (${phone})`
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

/** Splits what was typed in the Client search at the first space into a first and last name. */
export function splitClientSearch(text: string): NewClientValues {
  const [first = '', ...rest] = text.trim().split(/\s+/)
  return { first_name: first, last_name: rest.join(' ') }
}

/**
 * The fields that must be emptied when `changed` is edited, so a contact or property never belongs
 * to a different client than the one on screen. `current` is the whole form, read after the change.
 * Pass the result to `form.setFieldsValue`.
 */
export function dependentFieldsToClear(
  changed: Partial<CleaningJobFormValues>,
  current: Partial<CleaningJobFormValues>,
): Partial<CleaningJobFormValues> {
  if ('company_id' in changed) {
    const cleared = {
      client_id: undefined,
      contact_id: undefined,
      property_id: undefined,
      cleaner_ids: undefined,
    }
    // A new company keeps typed-in new client details. A typed-in new contact or property under an
    // existing client belongs to the old company's client, so it goes too.
    if (current.new_client !== undefined) return cleared
    return { ...cleared, new_contact: undefined, new_property: undefined }
  }
  // Picking an existing client leaves new-client mode and drops what was typed for the new client.
  if ('client_id' in changed) {
    return {
      contact_id: undefined,
      property_id: undefined,
      new_client: undefined,
      new_contact: undefined,
      new_property: undefined,
    }
  }
  if ('recurring_type_id' in changed && !changed.recurring_type_id) {
    return { effective_from: undefined, effective_to: undefined }
  }
  return {}
}
