import { useGetIdentity, useInvalidateAuthStore, useUpdate } from '@refinedev/core'
import { clearIdentityCache, type IdentityInfo } from '@/shared/auth/identityCache'
import { DEFAULT_TIME_ZONE } from '@/shared/time-zone/timeZone'
import type { Profile } from '@/types/db'

/** Reads and saves profiles.preferred_time_zone for the signed-in user. */
export function usePreferredTimeZone() {
  const { data: identity } = useGetIdentity<IdentityInfo | null>()
  const userId = identity?.id
  const invalidateAuthStore = useInvalidateAuthStore()
  const { mutate, mutation } = useUpdate<Profile>()

  return {
    /** False until the identity (with saved zone) has loaded, so lists do not fetch twice. */
    isLoaded: identity !== undefined,
    timeZone: identity?.preferredTimeZone ?? DEFAULT_TIME_ZONE,
    isSaving: mutation.isPending,
    save: (timeZone: string) => {
      if (userId === undefined) return
      mutate(
        {
          resource: 'profiles',
          id: userId,
          values: { preferred_time_zone: timeZone },
          successNotification: { type: 'success', message: `Time zone set to ${timeZone}` },
        },
        {
          onSuccess: () => {
            clearIdentityCache()
            void invalidateAuthStore()
          },
        },
      )
    },
  }
}
