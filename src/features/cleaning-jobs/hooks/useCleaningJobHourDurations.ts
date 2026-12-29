import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchCleaningJobHourDurations } from '@/features/cleaning-jobs/api/fetchCleaningJobHourDurations'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/**
 * Loads `cleaning_jobs_hour_durations` for one cleaning job under `cleaningJobKeys.hourDurations`.
 */
export function useCleaningJobHourDurations(cleaningJobId: string | undefined, enabled = true) {
  const active = Boolean(enabled && cleaningJobId)
  return useQuery({
    queryKey: cleaningJobKeys.hourDurations(cleaningJobId),
    queryFn:
      active && cleaningJobId
        ? () => fetchCleaningJobHourDurations(supabase, cleaningJobId)
        : skipToken,
    staleTime: STALE_TIME_MS,
  })
}
