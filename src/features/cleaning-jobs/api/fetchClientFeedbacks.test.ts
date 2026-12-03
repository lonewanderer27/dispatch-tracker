import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchClientFeedbacks } from '@/features/cleaning-jobs/api/fetchClientFeedbacks'

describe('fetchClientFeedbacks', () => {
  it('calls the function with the job id and returns the rows', async () => {
    const rows = [
      { id: 'f1', rating: 5, feedback: 'Great', created_at: '2026-12-05T10:00:00+00:00' },
    ]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const result = await fetchClientFeedbacks(client as unknown as AppSupabaseClient, 'j1')
    expect(client.rpc).toHaveBeenCalledWith('get_client_feedbacks_for_cleaning_job_id', {
      p_cleaning_job_id: 'j1',
    })
    expect(result).toEqual(rows)
  })

  it('throws the database message when the call fails', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'denied' } }) }
    await expect(
      fetchClientFeedbacks(client as unknown as AppSupabaseClient, 'j1'),
    ).rejects.toThrow('denied')
  })
})
