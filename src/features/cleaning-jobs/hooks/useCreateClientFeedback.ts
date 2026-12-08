import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  createClientFeedback,
  type CreateClientFeedbackInput,
} from '@/features/cleaning-jobs/api/createClientFeedback'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** Creates a feedback and refreshes every cleaning-jobs query, so the modal and the list show it. */
export function useCreateClientFeedback() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateClientFeedbackInput) => createClientFeedback(supabase, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all }),
  })
}
