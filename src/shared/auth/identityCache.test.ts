import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearIdentityCache,
  getCachedIdentity,
  type IdentityInfo,
} from '@/shared/auth/identityCache'

const sampleIdentity: IdentityInfo = {
  id: 'u1',
  email: 'a@b.co',
  name: 'Ada',
  role: 'Admin',
  roleId: '30000000-0000-0000-0000-000000000001',
  companyId: null,
  preferredTimeZone: 'America/Edmonton',
  preferredTheme: 'auto',
}

describe('identityCache', () => {
  beforeEach(() => {
    clearIdentityCache()
  })

  it('reuses a fresh identity without calling loader again', async () => {
    const loader = vi.fn().mockResolvedValue(sampleIdentity)
    expect(await getCachedIdentity(loader)).toEqual(sampleIdentity)
    expect(await getCachedIdentity(loader)).toEqual(sampleIdentity)
    expect(loader).toHaveBeenCalledTimes(1)
  })

  it('calls loader again after clearIdentityCache()', async () => {
    const loader = vi.fn().mockResolvedValue(sampleIdentity)
    await getCachedIdentity(loader)
    clearIdentityCache()
    await getCachedIdentity(loader)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('does not retain a rejected loader promise', async () => {
    const loader = vi
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(sampleIdentity)

    await expect(getCachedIdentity(loader)).rejects.toThrow('network')
    expect(await getCachedIdentity(loader)).toEqual(sampleIdentity)
    expect(loader).toHaveBeenCalledTimes(2)
  })
})
