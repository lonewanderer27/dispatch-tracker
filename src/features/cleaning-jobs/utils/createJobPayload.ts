import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import type {
  CleaningJobFormValues,
  NewContactValues,
  NewPropertyValues,
} from '@/features/cleaning-jobs/utils/createJobForm'

dayjs.extend(utc)
dayjs.extend(timezone)

// A `type`, not an `interface`, so it can be sent where the generated Json type is expected: an
// interface has no index signature and is not assignable to Json.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type CreateCleaningJobPayload = {
  schedule: string
  company_id: string
  cleaning_type_ids: string[]
  hours: number
  /** Flat total rate for the whole job in CAD (not hourly). */
  total_rate: number
  notes: string | null
  pets: string | null
  cleaner_ids: string[]
  recurring_type_id?: string | null
  effective_from?: string | null
  effective_to?: string | null
  client: { id: string } | { name: string }
  contact:
    | { id: string }
    | {
        first_name: string
        last_name: string
        contact_no: string | null
        messenger_link?: string | null
        whatsapp?: string | null
      }
  property:
    | { id: string }
    | {
        property_type_id: string
        sqft: number | null
        address_line_1: string
        address_line_2: string | null
        city: string
        province_state: string
        postal_code: string
        country_code: string
        parking_instructions: string | null
      }
}

/**
 * The picked date and time is a wall-clock time, read in the time zone the user sees dates in.
 * Returns the matching instant as an ISO string (UTC).
 */
export function scheduleToIso(schedule: Dayjs, timeZone: string): string {
  return dayjs.tz(schedule.format('YYYY-MM-DD HH:mm:ss'), timeZone).toISOString()
}

function need<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Missing ${label}`)
  return value
}

function trimmed(value: string | undefined, label: string): string {
  return need(value, label).trim()
}

function blankToNull(value: string | undefined): string | null {
  const text = value?.trim() ?? ''
  return text === '' ? null : text
}

function formatEffectiveDate(value: Dayjs | null | undefined, label: string): string | null {
  if (!value) return null
  if (!value.isValid()) throw new Error(`Invalid ${label}`)
  return value.format('YYYY-MM-DD')
}

export function buildRecurringPayloadFields(
  recurringTypeId: string | null | undefined,
  effectiveFrom: Dayjs | null | undefined,
  effectiveTo: Dayjs | null | undefined,
): {
  recurring_type_id?: string
  effective_from?: string | null
  effective_to?: string | null
} {
  if (!recurringTypeId) return {}
  const fromStr = formatEffectiveDate(effectiveFrom, 'effective start date')
  const toStr = formatEffectiveDate(effectiveTo, 'effective end date')
  if (fromStr && toStr && fromStr > toStr) {
    throw new Error('Effective end date cannot be before start date')
  }
  return {
    recurring_type_id: recurringTypeId,
    effective_from: fromStr,
    effective_to: toStr,
  }
}

/**
 * Turns the validated form values into the payload of create_cleaning_job. Existing client: ids
 * only. New client: the typed-in first and last name (the client's name and the contact's name),
 * contact number and property. Throws if a required value is
 * missing, which the form's validation should already have stopped.
 */
export function buildCreateJobPayload(
  values: CleaningJobFormValues,
  timeZone: string,
): CreateCleaningJobPayload {
  const base = {
    schedule: scheduleToIso(need(values.schedule, 'date and time'), timeZone),
    company_id: need(values.company_id, 'company'),
    cleaning_type_ids: need(values.cleaning_type_ids, 'cleaning type'),
    hours: need(values.hours, 'hours'),
    total_rate: need(values.total_rate, 'total rate'),
    notes: blankToNull(values.notes),
    pets: blankToNull(values.pets),
    cleaner_ids: values.cleaner_ids ?? [],
    ...buildRecurringPayloadFields(
      values.recurring_type_id,
      values.effective_from,
      values.effective_to,
    ),
  }

  if (values.new_client === undefined) {
    // Existing client. A typed-in contact or property (New contact / New property) is created under
    // the client; otherwise the chosen one is sent by id.
    return {
      ...base,
      client: { id: need(values.client_id, 'client') },
      contact:
        values.new_contact === undefined
          ? { id: need(values.contact_id, 'contact') }
          : contactDetails(values.new_contact),
      property:
        values.new_property === undefined
          ? { id: need(values.property_id, 'property') }
          : propertyDetails(values.new_property),
    }
  }

  const newClient = need(values.new_client, 'client name')
  const contact = need(values.new_contact, 'contact details')
  const property = need(values.new_property, 'property details')
  // The client's name and the contact's name are the same first and last name.
  const firstName = trimmed(newClient.first_name, 'first name')
  const lastName = trimmed(newClient.last_name, 'last name')
  return {
    ...base,
    client: { name: `${firstName} ${lastName}` },
    contact: {
      first_name: firstName,
      last_name: lastName,
      contact_no: trimmed(contact.contact_no, 'contact number'),
    },
    property: propertyDetails(property),
  }
}

/** A typed-in contact's name, optional number and optional channels, trimmed; blanks become null. */
function contactDetails(contact: NewContactValues): {
  first_name: string
  last_name: string
  contact_no: string | null
  messenger_link: string | null
  whatsapp: string | null
} {
  return {
    first_name: trimmed(contact.first_name, 'first name'),
    last_name: trimmed(contact.last_name, 'last name'),
    contact_no: blankToNull(contact.contact_no),
    messenger_link: blankToNull(contact.messenger_link),
    whatsapp: blankToNull(contact.whatsapp),
  }
}

/** A typed-in property's address and details, trimmed; blanks become null where optional. */
function propertyDetails(property: NewPropertyValues): {
  property_type_id: string
  sqft: number | null
  address_line_1: string
  address_line_2: string | null
  city: string
  province_state: string
  postal_code: string
  country_code: string
  parking_instructions: string | null
} {
  return {
    property_type_id: need(property.property_type_id, 'property type'),
    sqft: property.sqft ?? null,
    address_line_1: trimmed(property.address_line_1, 'address line 1'),
    address_line_2: blankToNull(property.address_line_2),
    city: trimmed(property.city, 'city'),
    province_state: trimmed(property.province_state, 'province or state'),
    postal_code: trimmed(property.postal_code, 'postal code'),
    country_code: trimmed(property.country_code, 'country code').toUpperCase(),
    parking_instructions: blankToNull(property.parking_instructions),
  }
}
