import { useInvalidate } from '@refinedev/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  extendCleaningJobHours,
  type ExtendCleaningJobHoursInput,
} from '@/features/cleaning-jobs/api/extendCleaningJobHours'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/**
 * Extends an In Progress cleaning job's hours and invalidates cleaning job queries and Refine details.
 */
export function useExtendCleaningJobHours() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (input: ExtendCleaningJobHoursInput) => extendCleaningJobHours(supabase, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
    },
  })
}
