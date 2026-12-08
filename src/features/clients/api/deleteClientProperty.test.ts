import { describe, expect, it, vi } from 'vitest'
import { deleteClientProperty } from '@/features/clients/api/deleteClientProperty'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('deleteClientProperty', () => {
  it('calls delete_client_property with the property id', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null })
    await deleteClientProperty({ rpc } as unknown as AppSupabaseClient, 'p1')
    expect(rpc).toHaveBeenCalledWith('delete_client_property', { p_property_id: 'p1' })
  })

  it('throws the database message when the property has cleaning jobs', async () => {
    const rpc = vi.fn().mockResolvedValue({
      error: { message: 'This property has cleaning jobs, so it cannot be deleted' },
    })
    await expect(
      deleteClientProperty({ rpc } as unknown as AppSupabaseClient, 'p1'),
    ).rejects.toThrow('This property has cleaning jobs, so it cannot be deleted')
  })
})
