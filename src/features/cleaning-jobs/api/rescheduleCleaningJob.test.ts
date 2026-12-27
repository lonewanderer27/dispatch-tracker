import { describe, expect, it, vi } from 'vitest'
import { rescheduleCleaningJob } from '@/features/cleaning-jobs/api/rescheduleCleaningJob'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('rescheduleCleaningJob', () => {
  it('calls reschedule_cancelled_cleaning_job and returns the new job id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'new-job-id', error: null }) }
    const result = await rescheduleCleaningJob(client as unknown as AppSupabaseClient, {
      sourceJobId: 'old-job-id',
      schedule: '2027-01-10T16:00:00.000Z',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('reschedule_cancelled_cleaning_job', {
      p_source_job_id: 'old-job-id',
      p_schedule: '2027-01-10T16:00:00.000Z',
      p_time_zone: 'America/Edmonton',
    })
    expect(result).toBe('new-job-id')
  })

  it('throws the database message when the RPC fails', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'already rescheduled' } }),
    }
    await expect(
      rescheduleCleaningJob(client as unknown as AppSupabaseClient, {
        sourceJobId: 'old-job-id',
        schedule: '2027-01-10T16:00:00.000Z',
      }),
    ).rejects.toThrow('already rescheduled')
  })
})
