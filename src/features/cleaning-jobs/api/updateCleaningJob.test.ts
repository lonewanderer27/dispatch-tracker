import { describe, expect, it, vi } from 'vitest'
import { updateCleaningJob } from '@/features/cleaning-jobs/api/updateCleaningJob'
import { JobSaveError } from '@/features/cleaning-jobs/utils/jobSaveError'
import type { UpdateCleaningJobPayload } from '@/features/cleaning-jobs/utils/editJobPayload'
import type { AppSupabaseClient } from '@/shared/supabase'

const payload: UpdateCleaningJobPayload = {
  schedule: '2026-02-01T15:30:00.000Z',
  cleaning_status_id: 's1',
  cleaning_type_ids: ['t1'],
  hours: 4,
  total_rate: 75.5,
  notes: null,
  pets: null,
  cleaner_ids: ['k1'],
  contact_id: 'c1',
  property_id: 'p1',
}

describe('updateCleaningJob', () => {
  it('calls update_cleaning_job with the job id and payload and returns the id', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'j1', error: null })
    const id = await updateCleaningJob({ rpc } as unknown as AppSupabaseClient, 'j1', payload)
    expect(rpc).toHaveBeenCalledWith('update_cleaning_job', { p_job_id: 'j1', p_payload: payload })
    expect(id).toBe('j1')
  })

  it('throws a JobSaveError with the database message and code when refused', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'That cleaning job no longer exists', code: '23503' },
    })
    const result = updateCleaningJob({ rpc } as unknown as AppSupabaseClient, 'j1', payload)
    await expect(result).rejects.toBeInstanceOf(JobSaveError)
    await expect(result).rejects.toMatchObject({
      message: 'That cleaning job no longer exists',
      code: '23503',
    })
  })
})
