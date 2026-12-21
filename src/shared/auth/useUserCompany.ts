import { useGetIdentity, useOne } from '@refinedev/core'
import type { Profile } from '@/types/db'

/**
 * Reads profiles.company_id for the signed-in user (the company this profile works for).
 * Shares React Query's `profiles` detail cache with theme/time-zone hooks and uses liveMode: 'off'
 * so mounting it on any page never opens a duplicate realtime channel.
 */
export function useUserCompany() {
  const { data: identity } = useGetIdentity<{ id: string }>()
  const userId = identity?.id
  const { result: profile } = useOne<Profile>({
    resource: 'profiles',
    id: userId,
    liveMode: 'off',
    queryOptions: { enabled: userId !== undefined },
  })

  return {
    isLoaded: profile !== undefined,
    companyId: profile?.company_id ?? null,
  }
}
