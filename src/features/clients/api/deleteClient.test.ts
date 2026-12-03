import { describe, expect, it, vi } from 'vitest'
import { deleteClient } from '@/features/clients/api/deleteClient'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('deleteClient', () => {
  it('calls delete_client with the client id', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null })
    await deleteClient({ rpc } as unknown as AppSupabaseClient, 'd1')
    expect(rpc).toHaveBeenCalledWith('delete_client', { p_client_id: 'd1' })
  })

  it('throws the database message when the client has cleaning jobs', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'This client has cleaning jobs, so it cannot be deleted' },
    })
    await expect(deleteClient({ rpc } as unknown as AppSupabaseClient, 'd1')).rejects.toThrow(
      'This client has cleaning jobs, so it cannot be deleted',
    )
  })
})
