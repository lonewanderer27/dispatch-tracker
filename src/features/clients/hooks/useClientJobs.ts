import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchClientJobs } from '@/features/clients/api/fetchClientJobs'
import { clientJobsKey } from '@/features/clients/utils/clientKeys'
import { supabase } from '@/shared/supabase'

/** All cleaning jobs for one client, newest first. */
export function useClientJobs(clientId: string | undefined) {
  return useQuery({
    queryKey: clientJobsKey(clientId ?? ''),
    queryFn: clientId ? () => fetchClientJobs(supabase, clientId) : skipToken,
  })
}
