import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import { parseDateRange } from '@/shared/date-range/dateRange'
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
  hours?: number
  /** Flat total rate for the whole job in CAD (not hourly). */
  total_rate?: number
  notes?: string
  pets?: string
  /** The ids of the cleaners assigned to the job. */
  cleaner_ids?: string[]
  recurring_type_id?: string | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

export interface EmbeddedRecurringJob {
  id: string
  recurring_type_id: string
  effective_period: string | null
  next_cleaning_job_id: string | null
  recurring_types: { id: string; code: string; name: string; color_motif: string } | null
}

/** The select of the one request that loads a job with its client, cleaning types, cleaners and recurring settings. */
export const EDIT_JOB_SELECT = [
  '*',
  'clients(name, company_id, companies(name))',
  'cleaning_job_cleaning_types(cleaning_type_id)',
  'cleaning_job_assignments(cleaner_id, cleaners(id, first_name, middle_name, last_name))',
  'recurring_cleaning_jobs!recurring_cleaning_jobs_cleaning_job_id_fkey(id, recurring_type_id, effective_period, next_cleaning_job_id, recurring_types(id, code, name, color_motif))',
].join(', ')

/** A cleaning job as loaded for the edit screen. */
export type EditJobRow = CleaningJob & {
  clients: {
    name: string
    company_id: string
    companies: { name: string; color_motif?: string | null } | null
  } | null
  cleaning_job_cleaning_types: { cleaning_type_id: string }[]
  cleaning_job_assignments: { cleaner_id: string; cleaners: Cleaner | null }[]
  recurring_cleaning_jobs?: EmbeddedRecurringJob | EmbeddedRecurringJob[] | null
}

/** Normalizes PostgREST 1:1 embed (object, single-element array, or null/undefined). */
export function unwrapRecurringJob(
  embedded: EmbeddedRecurringJob | EmbeddedRecurringJob[] | null | undefined,
): EmbeddedRecurringJob | null {
  if (!embedded) return null
  return Array.isArray(embedded) ? (embedded[0] ?? null) : embedded
}

/**
 * The form values of a loaded job. The schedule is shown as a wall-clock time in the time zone the
 * user sees dates in (the reverse of `scheduleToIso`).
 */
export function jobToFormValues(job: EditJobRow, timeZone: string): EditJobFormValues {
  const recurring = unwrapRecurringJob(job.recurring_cleaning_jobs)
  const parsedRange = recurring?.effective_period
    ? parseDateRange(recurring.effective_period)
    : null
  return {
    schedule: dayjs(dayjs(job.schedule).tz(timeZone).format('YYYY-MM-DDTHH:mm:ss')),
    cleaning_status_id: job.cleaning_status_id,
    cleaning_type_ids: job.cleaning_job_cleaning_types.map((row) => row.cleaning_type_id),
    contact_id: job.contact_id ?? undefined,
    property_id: job.property_id,
    hours: job.hours,
    total_rate: job.total_rate,
    notes: job.description ?? undefined,
    pets: job.pets ?? undefined,
    cleaner_ids: job.cleaning_job_assignments.map((row) => row.cleaner_id),
    recurring_type_id: recurring?.recurring_type_id ?? undefined,
    effective_from: parsedRange?.startInclusive ? dayjs(parsedRange.startInclusive) : undefined,
    effective_to: parsedRange?.endInclusive ? dayjs(parsedRange.endInclusive) : undefined,
  }
}
