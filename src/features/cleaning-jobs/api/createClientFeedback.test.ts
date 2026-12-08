import { describe, expect, it, vi } from 'vitest'
import { createClientFeedback } from '@/features/cleaning-jobs/api/createClientFeedback'
import type { AppSupabaseClient } from '@/shared/supabase'

function fakeClient(result: unknown) {
  const single = vi.fn().mockResolvedValue(result)
  const select = vi.fn().mockReturnValue({ single })
  const insert = vi.fn().mockReturnValue({ select })
  const from = vi.fn().mockReturnValue({ insert })
  return { client: { from } as unknown as AppSupabaseClient, from, insert }
}

describe('createClientFeedback', () => {
  it('inserts the feedback for the job', async () => {
    const { client, from, insert } = fakeClient({ data: { id: 'f1' }, error: null })
    await createClientFeedback(client, { cleaningJobId: 'j1', rating: 4, feedback: 'Nice' })
    expect(from).toHaveBeenCalledWith('cleaning_feedbacks')
    expect(insert).toHaveBeenCalledWith({ cleaning_job_id: 'j1', rating: 4, feedback: 'Nice' })
  })

  it('throws the database message', async () => {
    const { client } = fakeClient({ data: null, error: { message: 'denied' } })
    await expect(
      createClientFeedback(client, { cleaningJobId: 'j1', rating: 4, feedback: null }),
    ).rejects.toThrow('denied')
  })
})
