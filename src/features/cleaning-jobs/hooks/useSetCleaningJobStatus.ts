import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  setCleaningJobStatus,
  type SetCleaningJobStatusInput,
} from '@/features/cleaning-jobs/api/setCleaningJobStatus'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** Changes a job's status and refreshes every cleaning-jobs query, so the list shows the change. */
export function useSetCleaningJobStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SetCleaningJobStatusInput) => setCleaningJobStatus(supabase, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all }),
  })
}
