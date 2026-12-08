import { describe, expect, it, vi } from 'vitest'
import { getClientProperties } from '@/features/clients/api/getClientProperties'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getClientProperties', () => {
  it('calls get_client_properties with the client ids and returns the rows', async () => {
    const rows = [{ id: 'p1' }]
    const rpc = vi.fn().mockResolvedValue({ data: rows, error: null })
    const result = await getClientProperties({ rpc } as unknown as AppSupabaseClient, ['c1', 'c2'])
    expect(rpc).toHaveBeenCalledWith('get_client_properties', { p_client_ids: ['c1', 'c2'] })
    expect(result).toBe(rows)
  })

  it('throws the database message', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'No access' } })
    await expect(
      getClientProperties({ rpc } as unknown as AppSupabaseClient, ['c1']),
    ).rejects.toThrow('No access')
  })
})
