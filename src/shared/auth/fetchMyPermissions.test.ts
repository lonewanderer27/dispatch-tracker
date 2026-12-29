import { describe, expect, it, vi } from 'vitest'
import { fetchMyPermissions } from '@/shared/auth/fetchMyPermissions'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchMyPermissions', () => {
  it('calls get_my_permissions and indexes rows by resource', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: [
          { resource: 'companies', read: true, create: false, update: false, delete: false },
          { resource: 'profiles', read: true, create: false, update: true, delete: false },
        ],
        error: null,
      }),
    }

    const map = await fetchMyPermissions(client as unknown as AppSupabaseClient)
    expect(client.rpc).toHaveBeenCalledWith('get_my_permissions')
    expect(map.get('companies')).toEqual({
      read: true,
      create: false,
      update: false,
      delete: false,
    })
    expect(map.get('profiles')).toEqual({
      read: true,
      create: false,
      update: true,
      delete: false,
    })
  })

  it('throws when the RPC returns an error', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'permission denied' } }),
    }
    await expect(fetchMyPermissions(client as unknown as AppSupabaseClient)).rejects.toThrow(
      'permission denied',
    )
  })
})
