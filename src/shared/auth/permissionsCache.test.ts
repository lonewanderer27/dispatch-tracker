import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearIdentityCache,
  getCachedIdentity,
  type IdentityInfo,
} from '@/shared/auth/identityCache'
import {
  clearPermissionsCache,
  getCachedPermissions,
  type PermissionMap,
} from '@/shared/auth/permissionsCache'

const sampleMap: PermissionMap = new Map([
  ['companies', { read: true, create: false, update: false, delete: false }],
])

const sampleIdentity: IdentityInfo = {
  id: 'u1',
  email: 'a@b.co',
  name: 'Ada',
  role: 'User',
  roleId: '30000000-0000-0000-0000-000000000002',
  companyId: null,
  preferredTimeZone: 'America/Edmonton',
  preferredTheme: 'auto',
}

describe('permissionsCache', () => {
  beforeEach(() => {
    clearIdentityCache()
    clearPermissionsCache()
  })

  it('reuses a fresh permissions map without calling loader again', async () => {
    const loader = vi.fn().mockResolvedValue(sampleMap)
    expect(await getCachedPermissions(loader)).toBe(sampleMap)
    expect(await getCachedPermissions(loader)).toBe(sampleMap)
    expect(loader).toHaveBeenCalledTimes(1)
  })

  it('clears cached permissions when clearIdentityCache() is called', async () => {
    const loader = vi.fn().mockResolvedValue(sampleMap)
    const idLoader = vi.fn().mockResolvedValue(sampleIdentity)
    await getCachedIdentity(idLoader)
    await getCachedPermissions(loader)

    clearIdentityCache()
    await getCachedPermissions(loader)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('does not retain a rejected loader promise', async () => {
    const loader = vi
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(sampleMap)

    await expect(getCachedPermissions(loader)).rejects.toThrow('network')
    expect(await getCachedPermissions(loader)).toBe(sampleMap)
    expect(loader).toHaveBeenCalledTimes(2)
  })
})
