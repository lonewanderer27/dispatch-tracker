export const PERMISSIONS_TTL_MS = 30_000

export interface ResourcePermissions {
  read: boolean
  create: boolean
  update: boolean
  delete: boolean
}

export type PermissionMap = ReadonlyMap<string, ResourcePermissions>

let permissionsCache: { until: number; promise: Promise<PermissionMap> } | null = null

/** Forgets the cached permissions map so the next check fetches from app_permissions again. */
export function clearPermissionsCache() {
  permissionsCache = null
}

/**
 * Returns a cached permissions map while fresh, or runs `loader` and caches its result for
 * PERMISSIONS_TTL_MS. Failed lookups are never kept so the next check retries.
 */
export function getCachedPermissions(loader: () => Promise<PermissionMap>): Promise<PermissionMap> {
  const now = Date.now()
  if (permissionsCache && permissionsCache.until > now) return permissionsCache.promise
  const promise = loader()
  permissionsCache = { until: now + PERMISSIONS_TTL_MS, promise }
  promise.catch(() => {
    permissionsCache = null
  })
  return promise
}
