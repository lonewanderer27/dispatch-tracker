import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  updateClientFeedback,
  type UpdateClientFeedbackInput,
} from '@/features/cleaning-jobs/api/updateClientFeedback'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** Updates a feedback and refreshes every cleaning-jobs query, so the modal and the list show it. */
export function useUpdateClientFeedback() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateClientFeedbackInput) => updateClientFeedback(supabase, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all }),
  })
}
