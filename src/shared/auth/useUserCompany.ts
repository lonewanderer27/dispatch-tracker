import { useGetIdentity } from '@refinedev/core'
import type { IdentityInfo } from '@/shared/auth/identityCache'

/**
 * Reads profiles.company_id for the signed-in user from the cached auth identity so every page
 * avoids an extra `profiles` query.
 */
export function useUserCompany() {
  const { data: identity } = useGetIdentity<IdentityInfo | null>()

  return {
    isLoaded: identity !== undefined,
    companyId: identity?.companyId ?? null,
  }
}
