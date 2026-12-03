import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchCompleteAddress } from '@/features/cleaning-jobs/api/fetchCompleteAddress'

describe('fetchCompleteAddress', () => {
  it('calls the function with the property id and returns the text', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: '1 Test St, Edmonton', error: null }) }
    const result = await fetchCompleteAddress(client as unknown as AppSupabaseClient, 'p1')
    expect(client.rpc).toHaveBeenCalledWith('get_complete_address_for_property_id', {
      p_property_id: 'p1',
    })
    expect(result).toBe('1 Test St, Edmonton')
  })

  it('throws the database message when the call fails', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'denied' } }) }
    await expect(
      fetchCompleteAddress(client as unknown as AppSupabaseClient, 'p1'),
    ).rejects.toThrow('denied')
  })
})
