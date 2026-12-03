import { useQuery } from '@tanstack/react-query'
import { fetchCleanersForCleaningJob } from '@/features/cleaning-jobs/api/fetchCleanersForCleaningJob'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** get_cleaners_for_cleaning_job_id. Does nothing until a job id is given. */
export function useCleanersForCleaningJob(cleaningJobId: string | undefined) {
  return useQuery({
    queryKey: cleaningJobKeys.cleaners(cleaningJobId),
    queryFn: () => fetchCleanersForCleaningJob(supabase, cleaningJobId ?? ''),
    enabled: cleaningJobId !== undefined,
    staleTime: STALE_TIME_MS,
  })
}
