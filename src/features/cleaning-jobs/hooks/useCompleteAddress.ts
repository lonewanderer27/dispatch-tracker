import { useQuery } from '@tanstack/react-query'
import { fetchCompleteAddress } from '@/features/cleaning-jobs/api/fetchCompleteAddress'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** get_complete_address_for_property_id. Does nothing until a property id is given. */
export function useCompleteAddress(propertyId: string | undefined) {
  return useQuery({
    queryKey: cleaningJobKeys.address(propertyId),
    queryFn: () => fetchCompleteAddress(supabase, propertyId ?? ''),
    enabled: propertyId !== undefined,
    staleTime: STALE_TIME_MS,
  })
}
