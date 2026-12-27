import { useInvalidate } from '@refinedev/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  rescheduleCleaningJob,
  type RescheduleCleaningJobInput,
} from '@/features/cleaning-jobs/api/rescheduleCleaningJob'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** Reschedules a cancelled cleaning job into a new Booked job and refreshes cleaning job queries. */
export function useRescheduleCleaningJob() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (input: RescheduleCleaningJobInput) => rescheduleCleaningJob(supabase, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
    },
  })
}
