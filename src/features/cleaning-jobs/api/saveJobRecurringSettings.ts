import { JobSaveError, jobSaveErrorMessage } from '@/features/cleaning-jobs/utils/jobSaveError'
import { formatDateRangeInput } from '@/shared/date-range/dateRange'
import type { AppSupabaseClient } from '@/shared/supabase'

export interface SaveJobRecurringSettingsInput {
  jobId: string
  recurringTypeId: string | null
  effectiveFrom: string | null
  effectiveTo: string | null
}

/** Formats inclusive YYYY-MM-DD bounds into a PostgreSQL daterange literal, or null if both are unset. */
export const toEffectivePeriod = formatDateRangeInput

/**
 * Updates or clears a cleaning job's `recurring_cleaning_jobs` link via the validated RPC
 * `set_cleaning_job_recurring_settings` (works on any status, including Done, while preserving
 * existing `series_id` and `next_cleaning_job_id`).
 */
export async function saveJobRecurringSettings(
  client: AppSupabaseClient,
  { jobId, recurringTypeId, effectiveFrom, effectiveTo }: SaveJobRecurringSettingsInput,
): Promise<void> {
  if (recurringTypeId) {
    // Run client-side date validation before hitting the network (rejects impossible dates & from > to).
    formatDateRangeInput(effectiveFrom, effectiveTo)
  } else if (effectiveFrom || effectiveTo) {
    throw new Error('Choose a recurring type when setting an effective period')
  }

  const { error } = await client.rpc('set_cleaning_job_recurring_settings', {
    p_job_id: jobId,
    p_recurring_type_id: recurringTypeId ?? undefined,
    p_effective_from: recurringTypeId ? (effectiveFrom ?? undefined) : undefined,
    p_effective_to: recurringTypeId ? (effectiveTo ?? undefined) : undefined,
  })
  if (error) {
    throw new Error(jobSaveErrorMessage(new JobSaveError(error.message, error.code), 'change'))
  }
}
