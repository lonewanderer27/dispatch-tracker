import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import type { Cleaner, CleaningJob } from '@/types/db'

dayjs.extend(utc)
dayjs.extend(timezone)

/** What the Edit Cleaning Job form holds. */
export interface EditJobFormValues {
  schedule?: Dayjs
  cleaning_status_id?: string
  cleaning_type_ids?: string[]
  contact_id?: string
  property_id?: string
  est_hours?: number
  rate?: number
  notes?: string
  pets?: string
  /** The ids of the cleaners assigned to the job. */
  cleaner_ids?: string[]
}

/** The select of the one request that loads a job with its client, cleaning types and cleaners. */
export const EDIT_JOB_SELECT =
  '*, clients(name, company_id, companies(name)), cleaning_job_cleaning_types(cleaning_type_id), cleaning_job_assignments(cleaner_id, cleaners(id, first_name, middle_name, last_name))'

/** A cleaning job as loaded for the edit screen. */
export type EditJobRow = CleaningJob & {
  clients: { name: string; company_id: string; companies: { name: string } | null } | null
  cleaning_job_cleaning_types: { cleaning_type_id: string }[]
  cleaning_job_assignments: { cleaner_id: string; cleaners: Cleaner | null }[]
}

/**
 * The form values of a loaded job. The schedule is shown as a wall-clock time in the time zone the
 * user sees dates in (the reverse of `scheduleToIso`).
 */
export function jobToFormValues(job: EditJobRow, timeZone: string): EditJobFormValues {
  return {
    schedule: dayjs(dayjs(job.schedule).tz(timeZone).format('YYYY-MM-DDTHH:mm:ss')),
    cleaning_status_id: job.cleaning_status_id,
    cleaning_type_ids: job.cleaning_job_cleaning_types.map((row) => row.cleaning_type_id),
    contact_id: job.contact_id ?? undefined,
    property_id: job.property_id,
    est_hours: job.est_hours,
    rate: job.rate,
    notes: job.description ?? undefined,
    pets: job.pets ?? undefined,
    cleaner_ids: job.cleaning_job_assignments.map((row) => row.cleaner_id),
  }
}
