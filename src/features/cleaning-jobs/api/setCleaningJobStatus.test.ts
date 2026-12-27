import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { setCleaningJobStatus } from '@/features/cleaning-jobs/api/setCleaningJobStatus'

const input = { jobId: 'j1', expectedStatusId: 's1', newStatusId: 's2' }

describe('setCleaningJobStatus', () => {
  it('calls the function with the job, the status seen and the new status', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await setCleaningJobStatus(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('set_cleaning_job_status', {
      p_job_id: 'j1',
      p_expected_status_id: 's1',
      p_new_status_id: 's2',
    })
  })

  it('throws the database message when the change is refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'changed by someone else' } }),
    }
    await expect(
      setCleaningJobStatus(client as unknown as AppSupabaseClient, input),
    ).rejects.toThrow('changed by someone else')
  })

  it('passes p_cancellation_reason when provided', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await setCleaningJobStatus(client as unknown as AppSupabaseClient, {
      ...input,
      cancellationReason: 'Client out of town',
    })
    expect(client.rpc).toHaveBeenCalledWith('set_cleaning_job_status', {
      p_job_id: 'j1',
      p_expected_status_id: 's1',
      p_new_status_id: 's2',
      p_cancellation_reason: 'Client out of town',
    })
  })
})
