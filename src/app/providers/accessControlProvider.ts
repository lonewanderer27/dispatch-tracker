import type { AccessControlProvider } from '@refinedev/core'
import { authProvider } from '@/app/providers/authProvider'
import { fetchMyPermissions } from '@/shared/auth/fetchMyPermissions'
import { getCachedPermissions, type ResourcePermissions } from '@/shared/auth/permissionsCache'
import { supabase } from '@/shared/supabase'

// UI-only routes with no backing table in app_permissions.
const UI_ONLY_RESOURCES = new Set(['dashboard', 'profile'])

type PermissionColumn = keyof ResourcePermissions

function mapAction(action: string): PermissionColumn | null {
  switch (action) {
    case 'list':
    case 'show':
    case 'read':
      return 'read'
    case 'create':
      return 'create'
    case 'edit':
    case 'update':
      return 'update'
    case 'delete':
      return 'delete'
    default:
      return null
  }
}

export const accessControlProvider: AccessControlProvider = {
  can: async ({ resource, action }) => {
    if (!resource) return { can: true }

    const column = mapAction(action)
    if (!column) return { can: false, reason: 'Unsupported action' }

    if (UI_ONLY_RESOURCES.has(resource)) {
      return column === 'read' ? { can: true } : { can: false, reason: 'Read-only UI resource' }
    }

    const identity = await authProvider.getIdentity()
    if (!identity?.roleId) {
      return { can: false, reason: 'No role assigned' }
    }

    const permissions = await getCachedPermissions(() => fetchMyPermissions(supabase))
    const allowed = permissions.get(resource)?.[column] === true
    return allowed
      ? { can: true }
      : { can: false, reason: 'You do not have permission to perform this action' }
  },
}
