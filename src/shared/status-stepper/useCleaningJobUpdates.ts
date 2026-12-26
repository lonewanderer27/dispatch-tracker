import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchCleaningJobUpdates } from '@/shared/status-stepper/fetchCleaningJobUpdates'
import { supabase } from '@/shared/supabase'

/**
 * Loads `cleaning_job_updates` for 1 or N jobs under `['cleaning-jobs', ...]` so job and invoice
 * mutations automatically invalidate and refresh the stepper.
 */
export function useCleaningJobUpdates(
  cleaningJobIds: readonly string[],
  options: { enabled?: boolean } = {},
) {
  const uniqueIds = [...new Set(cleaningJobIds.filter((id) => id.trim() !== ''))].sort()
  const enabled = (options.enabled ?? true) && uniqueIds.length > 0

  return useQuery({
    queryKey: ['cleaning-jobs', 'updates', uniqueIds] as const,
    queryFn: enabled ? () => fetchCleaningJobUpdates(supabase, uniqueIds) : skipToken,
  })
}
