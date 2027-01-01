import { clearPermissionsCache } from '@/shared/auth/permissionsCache'

/**
 * How long a signed-in user's identity (id, name, role) is reused. Access checks ask for it on every
 * button of a list, so it must not cost a request each time. A role change shows after this delay.
 */
export const IDENTITY_TTL_MS = 30_000

export interface IdentityInfo {
  id: string
  email: string | undefined
  name: string | undefined
  role: string | null
  roleId: string | null
  companyId: string | null
  preferredTimeZone: string | null
  preferredTheme: string | null
}

let identityCache: { until: number; promise: Promise<IdentityInfo | null> } | null = null

/** Forgets the cached identity and permissions, so the next check reads them again (on sign-in, sign-out, or profile save). */
export function clearIdentityCache() {
  identityCache = null
  clearPermissionsCache()
}

/** Returns a cached identity promise while fresh, or runs `loader` and caches its result for IDENTITY_TTL_MS. */
export function getCachedIdentity(
  loader: () => Promise<IdentityInfo | null>,
): Promise<IdentityInfo | null> {
  const now = Date.now()
  if (identityCache && identityCache.until > now) return identityCache.promise
  const promise = loader()
  identityCache = { until: now + IDENTITY_TTL_MS, promise }
  // A failed lookup is not kept: the next check asks again.
  promise.catch(() => {
    identityCache = null
  })
  return promise
}
