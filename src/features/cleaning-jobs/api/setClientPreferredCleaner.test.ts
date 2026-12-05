import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { setClientPreferredCleaner } from '@/features/cleaning-jobs/api/setClientPreferredCleaner'

const input = { clientId: 'cl1', cleanerId: 'k1', preferred: true }

describe('setClientPreferredCleaner', () => {
  it('calls the function with the client, the cleaner and the mark', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await setClientPreferredCleaner(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('set_client_preferred_cleaner', {
      p_client_id: 'cl1',
      p_cleaner_id: 'k1',
      p_preferred: true,
    })
  })

  it('throws the database message when the change is refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'no permission' } }),
    }
    await expect(
      setClientPreferredCleaner(client as unknown as AppSupabaseClient, input),
    ).rejects.toThrow('no permission')
  })
})
