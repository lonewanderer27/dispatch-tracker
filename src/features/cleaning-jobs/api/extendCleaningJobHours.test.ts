import { describe, expect, it, vi } from 'vitest'
import { extendCleaningJobHours } from '@/features/cleaning-jobs/api/extendCleaningJobHours'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('extendCleaningJobHours', () => {
  it('calls extend_cleaning_job_hours with expectedHours and returns the new id', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'ext-1', error: null })
    const id = await extendCleaningJobHours({ rpc } as unknown as AppSupabaseClient, {
      jobId: 'j1',
      extendBy: 1.5,
      reason: 'Heavy buildup',
      expectedHours: 4,
    })

    expect(id).toBe('ext-1')
    expect(rpc).toHaveBeenCalledWith('extend_cleaning_job_hours', {
      p_job_id: 'j1',
      p_extend_by: 1.5,
      p_reason: 'Heavy buildup',
      p_expected_hours: 4,
    })
  })

  it('throws the database error message when refused', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'Hours can only be extended while the cleaning job is In Progress' },
    })

    await expect(
      extendCleaningJobHours({ rpc } as unknown as AppSupabaseClient, {
        jobId: 'j1',
        extendBy: 1,
        reason: 'Extra room',
      }),
    ).rejects.toThrow('Hours can only be extended while the cleaning job is In Progress')
  })
})
