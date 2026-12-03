import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createCleaningJob } from '@/features/cleaning-jobs/api/createCleaningJob'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import type { CreateCleaningJobPayload } from '@/features/cleaning-jobs/utils/createJobPayload'
import { supabase } from '@/shared/supabase'

/** create_cleaning_job. After a save, every cached list of cleaning jobs is refreshed. */
export function useCreateCleaningJob() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateCleaningJobPayload) => createCleaningJob(supabase, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all }),
  })
}
