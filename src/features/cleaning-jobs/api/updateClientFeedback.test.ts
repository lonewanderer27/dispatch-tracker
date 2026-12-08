import { describe, expect, it, vi } from 'vitest'
import { updateClientFeedback } from '@/features/cleaning-jobs/api/updateClientFeedback'
import type { AppSupabaseClient } from '@/shared/supabase'

function fakeClient(result: unknown) {
  const single = vi.fn().mockResolvedValue(result)
  const select = vi.fn().mockReturnValue({ single })
  const eq = vi.fn().mockReturnValue({ select })
  const update = vi.fn().mockReturnValue({ eq })
  const from = vi.fn().mockReturnValue({ update })
  return { client: { from } as unknown as AppSupabaseClient, from, update, eq }
}

describe('updateClientFeedback', () => {
  it('updates the rating and comment of the row', async () => {
    const { client, from, update, eq } = fakeClient({ data: { id: 'f1' }, error: null })
    await updateClientFeedback(client, { id: 'f1', rating: 2, feedback: 'Late' })
    expect(from).toHaveBeenCalledWith('cleaning_feedbacks')
    expect(update).toHaveBeenCalledWith({ rating: 2, feedback: 'Late' })
    expect(eq).toHaveBeenCalledWith('id', 'f1')
  })

  it('throws when no row comes back', async () => {
    const { client } = fakeClient({ data: null, error: { message: 'no rows' } })
    await expect(
      updateClientFeedback(client, { id: 'f1', rating: 2, feedback: null }),
    ).rejects.toThrow('no rows')
  })
})
