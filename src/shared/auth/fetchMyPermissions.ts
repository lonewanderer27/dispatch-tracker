import type { PermissionMap, ResourcePermissions } from '@/shared/auth/permissionsCache'
import type { AppSupabaseClient } from '@/shared/supabase'

/**
 * Fetches the signed-in user's permissions from `app_permissions` via `get_my_permissions()`.
 * Returns an empty map when the user has no role or the query returns an error (fail closed).
 */
export async function fetchMyPermissions(client: AppSupabaseClient): Promise<PermissionMap> {
  const { data, error } = await client.rpc('get_my_permissions')
  if (error) throw new Error(error.message)

  const map = new Map<string, ResourcePermissions>()
  for (const row of data) {
    map.set(row.resource, {
      read: row.read,
      create: row.create,
      update: row.update,
      delete: row.delete,
    })
  }
  return map
}
