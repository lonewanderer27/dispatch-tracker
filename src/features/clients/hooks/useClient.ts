import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchClient } from '@/features/clients/api/fetchClient'
import { clientDetailKey } from '@/features/clients/utils/clientKeys'
import { supabase } from '@/shared/supabase'

/** One client for the View page. `data` is null when it does not exist. */
export function useClient(clientId: string | undefined) {
  return useQuery({
    queryKey: clientDetailKey(clientId ?? ''),
    queryFn: clientId ? () => fetchClient(supabase, clientId) : skipToken,
  })
}
