import type { EditJobFormValues } from '@/features/cleaning-jobs/utils/editJobForm'
import { scheduleToIso } from '@/features/cleaning-jobs/utils/createJobPayload'

// A `type`, not an `interface`, so it can be sent where the generated Json type is expected.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type UpdateCleaningJobPayload = {
  schedule: string
  cleaning_status_id: string
  cleaning_type_ids: string[]
  est_hours: number
  rate: number
  notes: string | null
  pets: string | null
  cleaner_ids: string[]
  contact_id: string
  property_id: string
  recurring_type_id?: string | null
  effective_from?: string | null
  effective_to?: string | null
}

function need<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Missing ${label}`)
  return value
}

/**
 * Turns the validated form values into the payload of update_cleaning_job. Throws if a required
 * value is missing, which the form's validation should already have stopped.
 */
export function buildUpdateJobPayload(
  values: EditJobFormValues,
  timeZone: string,
): UpdateCleaningJobPayload {
  const notes = values.notes?.trim() ?? ''
  const pets = values.pets?.trim() ?? ''
  return {
    schedule: scheduleToIso(need(values.schedule, 'date and time'), timeZone),
    cleaning_status_id: need(values.cleaning_status_id, 'status'),
    cleaning_type_ids: need(values.cleaning_type_ids, 'cleaning type'),
    est_hours: need(values.est_hours, 'estimated hours'),
    rate: need(values.rate, 'rate'),
    notes: notes === '' ? null : notes,
    pets: pets === '' ? null : pets,
    cleaner_ids: values.cleaner_ids ?? [],
    contact_id: need(values.contact_id, 'contact'),
    property_id: need(values.property_id, 'property'),
    ...(values.recurring_type_id
      ? {
          recurring_type_id: values.recurring_type_id,
          effective_from: values.effective_from ? values.effective_from.format('YYYY-MM-DD') : null,
          effective_to: values.effective_to ? values.effective_to.format('YYYY-MM-DD') : null,
        }
      : {}),
  }
}
