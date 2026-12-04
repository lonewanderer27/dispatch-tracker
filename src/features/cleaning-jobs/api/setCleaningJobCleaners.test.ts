import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { setCleaningJobCleaners } from '@/features/cleaning-jobs/api/setCleaningJobCleaners'

const input = { jobId: 'j1', expectedCleanerIds: ['k1'], cleanerIds: ['k1', 'k2'] }

describe('setCleaningJobCleaners', () => {
  it('calls the function with the job, the cleaners seen and the cleaners picked', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await setCleaningJobCleaners(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('set_cleaning_job_cleaners', {
      p_job_id: 'j1',
      p_expected_cleaner_ids: ['k1'],
      p_cleaner_ids: ['k1', 'k2'],
    })
  })

  it('throws the database message when the change is refused', async () => {
    const client = {
      rpc: vi
        .fn()
        .mockResolvedValue({ data: null, error: { message: 'does not work for this company' } }),
    }
    await expect(
      setCleaningJobCleaners(client as unknown as AppSupabaseClient, input),
    ).rejects.toThrow('does not work for this company')
  })
})
