import { describe, expect, it, vi } from 'vitest'
import { updateOwnDisplayName } from '@/features/profile/api/updateOwnDisplayName'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('updateOwnDisplayName', () => {
  it('trims displayName and updates the signed-in user profile row', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn().mockReturnValue({ eq })
    const from = vi.fn().mockReturnValue({ update })
    const client = { from } as unknown as AppSupabaseClient

    await updateOwnDisplayName(client, { id: 'u1', displayName: '  Tidy Ops  ' })

    expect(from).toHaveBeenCalledWith('profiles')
    expect(update).toHaveBeenCalledWith({ display_name: 'Tidy Ops' })
    expect(eq).toHaveBeenCalledWith('id', 'u1')
  })

  it('throws the database error message when update fails', async () => {
    const eq = vi
      .fn()
      .mockResolvedValue({ error: { message: 'new row violates check constraint' } })
    const update = vi.fn().mockReturnValue({ eq })
    const from = vi.fn().mockReturnValue({ update })
    const client = { from } as unknown as AppSupabaseClient

    await expect(updateOwnDisplayName(client, { id: 'u1', displayName: 'x' })).rejects.toThrow(
      'new row violates check constraint',
    )
  })
})
