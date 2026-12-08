import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchClients } from '@/features/clients/api/fetchClients'
import { CLIENT_LIST_STALE_TIME_MS, clientListPageKey } from '@/features/clients/utils/clientKeys'
import type { ClientQuery } from '@/features/clients/utils/clientQuery'
import { supabase } from '@/shared/supabase'

/** get_clients for one query. Keeps the previous page on screen while the next one loads. */
export function useClients(query: ClientQuery) {
  return useQuery({
    queryKey: clientListPageKey(query),
    queryFn: () => fetchClients(supabase, query),
    staleTime: CLIENT_LIST_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  })
}
