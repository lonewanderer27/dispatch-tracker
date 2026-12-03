import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchCleaningJobs } from '@/features/cleaning-jobs/api/fetchCleaningJobs'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import type { CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { supabase } from '@/shared/supabase'

/** get_cleaning_jobs. Keeps the previous page on screen while the next one loads. */
export function useCleaningJobs(query: CleaningJobQuery, timeZone: string, enabled = true) {
  return useQuery({
    queryKey: cleaningJobKeys.list(query, timeZone),
    queryFn: () => fetchCleaningJobs(supabase, query, timeZone),
    enabled,
    staleTime: STALE_TIME_MS,
    placeholderData: keepPreviousData,
  })
}
