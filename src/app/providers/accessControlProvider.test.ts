import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PermissionMap } from '@/shared/auth/permissionsCache'

const getIdentity = vi.fn<() => Promise<{ id: string; roleId: string | null } | null>>()
const fetchMyPermissions = vi.fn<() => Promise<PermissionMap>>()

vi.mock('@/app/providers/authProvider', () => ({
  authProvider: { getIdentity: () => getIdentity() },
}))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/shared/auth/fetchMyPermissions', () => ({
  fetchMyPermissions: () => fetchMyPermissions(),
}))

const { clearPermissionsCache } = await import('@/shared/auth/permissionsCache')
const { accessControlProvider } = await import('@/app/providers/accessControlProvider')

describe('accessControlProvider', () => {
  beforeEach(() => {
    clearPermissionsCache()
    vi.clearAllMocks()
  })

  it('allows checks with no resource without calling identity or permissions', async () => {
    const res = await accessControlProvider.can({ action: 'list' })
    expect(res).toEqual({ can: true })
    expect(getIdentity).not.toHaveBeenCalled()
    expect(fetchMyPermissions).not.toHaveBeenCalled()
  })

  it.each(['dashboard', 'profile'])(
    'allows read actions on UI-only resource %s',
    async (resource) => {
      expect(await accessControlProvider.can({ resource, action: 'list' })).toEqual({ can: true })
      expect(await accessControlProvider.can({ resource, action: 'show' })).toEqual({ can: true })
      expect((await accessControlProvider.can({ resource, action: 'edit' })).can).toBe(false)
      expect(fetchMyPermissions).not.toHaveBeenCalled()
    },
  )

  it('denies signed-out visitors and users without a role', async () => {
    getIdentity.mockResolvedValue(null)
    expect((await accessControlProvider.can({ resource: 'companies', action: 'list' })).can).toBe(
      false,
    )

    getIdentity.mockResolvedValue({ id: 'u0', roleId: null })
    expect((await accessControlProvider.can({ resource: 'companies', action: 'list' })).can).toBe(
      false,
    )
    expect(fetchMyPermissions).not.toHaveBeenCalled()
  })

  it('maps Refine actions to app_permissions columns and caches the lookup', async () => {
    getIdentity.mockResolvedValue({ id: 'u1', roleId: 'role-a' })
    fetchMyPermissions.mockResolvedValue(
      new Map([
        ['companies', { read: true, create: false, update: false, delete: false }],
        ['invoices', { read: true, create: true, update: true, delete: false }],
        ['profiles', { read: true, create: false, update: true, delete: false }],
      ]),
    )

    expect(await accessControlProvider.can({ resource: 'companies', action: 'list' })).toEqual({
      can: true,
    })
    expect(await accessControlProvider.can({ resource: 'companies', action: 'show' })).toEqual({
      can: true,
    })
    expect((await accessControlProvider.can({ resource: 'companies', action: 'create' })).can).toBe(
      false,
    )
    expect((await accessControlProvider.can({ resource: 'companies', action: 'edit' })).can).toBe(
      false,
    )
    expect((await accessControlProvider.can({ resource: 'companies', action: 'delete' })).can).toBe(
      false,
    )

    expect(await accessControlProvider.can({ resource: 'invoices', action: 'create' })).toEqual({
      can: true,
    })
    expect(await accessControlProvider.can({ resource: 'invoices', action: 'edit' })).toEqual({
      can: true,
    })
    expect((await accessControlProvider.can({ resource: 'invoices', action: 'delete' })).can).toBe(
      false,
    )

    expect(await accessControlProvider.can({ resource: 'profiles', action: 'list' })).toEqual({
      can: true,
    })
    expect(await accessControlProvider.can({ resource: 'profiles', action: 'edit' })).toEqual({
      can: true,
    })

    // Unknown resources and unsupported actions fail closed.
    expect(
      (await accessControlProvider.can({ resource: 'unknown_table', action: 'list' })).can,
    ).toBe(false)
    expect((await accessControlProvider.can({ resource: 'invoices', action: 'clone' })).can).toBe(
      false,
    )

    expect(fetchMyPermissions).toHaveBeenCalledTimes(1)
  })
})
