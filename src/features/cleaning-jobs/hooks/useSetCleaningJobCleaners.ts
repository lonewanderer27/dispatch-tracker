import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  setCleaningJobCleaners,
  type SetCleaningJobCleanersInput,
} from '@/features/cleaning-jobs/api/setCleaningJobCleaners'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** Changes a job's cleaners and refreshes every cleaning-jobs query, so the list shows the change. */
export function useSetCleaningJobCleaners() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SetCleaningJobCleanersInput) => setCleaningJobCleaners(supabase, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all }),
  })
}
