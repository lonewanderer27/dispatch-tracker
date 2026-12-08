import { useQuery } from '@tanstack/react-query'
import { getClientProperties } from '@/features/clients/api/getClientProperties'
import { clientPropertiesKey } from '@/features/clients/utils/clientPropertyKeys'
import { supabase } from '@/shared/supabase'
import type { ClientProperty } from '@/types/db'

const NO_PROPERTIES: ClientProperty[] = []

/**
 * The properties of these clients (get_client_properties), in one call. `isLoaded` is false until
 * they have loaded. Nothing loads without a client id.
 */
export function useClientProperties(clientIds: string[]): {
  properties: ClientProperty[]
  isLoaded: boolean
  error: Error | null
} {
  const query = useQuery({
    queryKey: clientPropertiesKey(clientIds),
    queryFn: () => getClientProperties(supabase, clientIds),
    enabled: clientIds.length > 0,
  })
  return {
    properties: query.data ?? NO_PROPERTIES,
    isLoaded: query.isSuccess,
    error: query.error,
  }
}
