import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  setCleaningJobCleaningTypes,
  type SetCleaningJobCleaningTypesInput,
} from '@/features/cleaning-jobs/api/setCleaningJobCleaningTypes'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** Changes a job's cleaning types and refreshes every cleaning-jobs query, so the list shows the change. */
export function useSetCleaningJobCleaningTypes() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SetCleaningJobCleaningTypesInput) =>
      setCleaningJobCleaningTypes(supabase, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all }),
  })
}
