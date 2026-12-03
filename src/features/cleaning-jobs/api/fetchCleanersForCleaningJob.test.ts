import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchCleanersForCleaningJob } from '@/features/cleaning-jobs/api/fetchCleanersForCleaningJob'

describe('fetchCleanersForCleaningJob', () => {
  it('calls the function with the job id and returns the rows', async () => {
    const rows = [{ cleaner_id: 'c1', full_name: 'Zed Adams' }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const result = await fetchCleanersForCleaningJob(client as unknown as AppSupabaseClient, 'j1')
    expect(client.rpc).toHaveBeenCalledWith('get_cleaners_for_cleaning_job_id', {
      p_cleaning_job_id: 'j1',
    })
    expect(result).toEqual(rows)
  })

  it('throws the database message when the call fails', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'denied' } }) }
    await expect(
      fetchCleanersForCleaningJob(client as unknown as AppSupabaseClient, 'j1'),
    ).rejects.toThrow('denied')
  })
})
