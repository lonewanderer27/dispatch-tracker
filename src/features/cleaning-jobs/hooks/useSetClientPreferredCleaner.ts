import { useInvalidate } from '@refinedev/core'
import { useMutation } from '@tanstack/react-query'
import {
  setClientPreferredCleaner,
  type SetClientPreferredCleanerInput,
} from '@/features/cleaning-jobs/api/setClientPreferredCleaner'
import { supabase } from '@/shared/supabase'

/** Marks a cleaner as preferred for a client, and reloads the preferred cleaners so the star fills in. */
export function useSetClientPreferredCleaner() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (input: SetClientPreferredCleanerInput) =>
      setClientPreferredCleaner(supabase, input),
    onSuccess: () => invalidate({ resource: 'preferred_cleaners', invalidates: ['list'] }),
  })
}
