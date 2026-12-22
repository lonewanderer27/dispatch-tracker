import { describe, expect, it, vi } from 'vitest'
import { scheduleNextCleaningJob } from '@/shared/recurring-job/scheduleNextJob'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('scheduleNextCleaningJob', () => {
  it('calls schedule_next_cleaning_job and returns the new job id', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'new-job-id', error: null })
    const client = { rpc } as unknown as AppSupabaseClient

    const id = await scheduleNextCleaningJob(client, {
      sourceJobId: 'src-1',
      schedule: '2026-01-17T16:00:00.000Z',
      timeZone: 'America/Edmonton',
    })

    expect(rpc).toHaveBeenCalledWith('schedule_next_cleaning_job', {
      p_source_job_id: 'src-1',
      p_schedule: '2026-01-17T16:00:00.000Z',
      p_time_zone: 'America/Edmonton',
    })
    expect(id).toBe('new-job-id')
  })

  it('throws the database error message on failure', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'The next cleaning job has already been scheduled' },
    })
    const client = { rpc } as unknown as AppSupabaseClient

    await expect(
      scheduleNextCleaningJob(client, {
        sourceJobId: 'src-1',
        schedule: '2026-01-17T16:00:00.000Z',
      }),
    ).rejects.toThrow('The next cleaning job has already been scheduled')
  })
})
