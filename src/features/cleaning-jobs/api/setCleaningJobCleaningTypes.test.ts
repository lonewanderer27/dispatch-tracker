import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { setCleaningJobCleaningTypes } from '@/features/cleaning-jobs/api/setCleaningJobCleaningTypes'

const input = { jobId: 'j1', expectedTypeIds: ['t1'], typeIds: ['t2'] }

describe('setCleaningJobCleaningTypes', () => {
  it('calls the function with the job, the types seen and the types picked', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await setCleaningJobCleaningTypes(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('set_cleaning_job_cleaning_types', {
      p_job_id: 'j1',
      p_expected_type_ids: ['t1'],
      p_type_ids: ['t2'],
    })
  })

  it('throws the database message when the change is refused', async () => {
    const client = {
      rpc: vi
        .fn()
        .mockResolvedValue({ data: null, error: { message: 'Choose at least one cleaning type' } }),
    }
    await expect(
      setCleaningJobCleaningTypes(client as unknown as AppSupabaseClient, input),
    ).rejects.toThrow('Choose at least one cleaning type')
  })
})
