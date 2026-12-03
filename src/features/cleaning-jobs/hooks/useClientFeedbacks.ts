import { useQuery } from '@tanstack/react-query'
import { fetchClientFeedbacks } from '@/features/cleaning-jobs/api/fetchClientFeedbacks'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** get_client_feedbacks_for_cleaning_job_id. Does nothing until a job id is given. */
export function useClientFeedbacks(cleaningJobId: string | undefined) {
  return useQuery({
    queryKey: cleaningJobKeys.feedbacks(cleaningJobId),
    queryFn: () => fetchClientFeedbacks(supabase, cleaningJobId ?? ''),
    enabled: cleaningJobId !== undefined,
    staleTime: STALE_TIME_MS,
  })
}
