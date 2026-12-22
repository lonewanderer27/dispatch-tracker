import { describe, expect, it, vi } from 'vitest'
import { fetchRecurringJobForScheduleCheck } from '@/shared/recurring-job/fetchRecurringJobForScheduleCheck'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchRecurringJobForScheduleCheck', () => {
  it('queries recurring_cleaning_jobs by cleaning_job_id and returns the record', async () => {
    const row = {
      id: 'r1',
      cleaning_job_id: 'j1',
      recurring_type_id: 'rt2',
      effective_period: null,
      next_cleaning_job_id: null,
      recurring_types: { id: 'rt2', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
      cleaning_jobs: { id: 'j1', schedule: '2026-01-10T09:00:00Z', clients: { name: 'Ada' } },
    }
    const maybeSingle = vi.fn().mockResolvedValue({ data: row, error: null })
    const eq = vi.fn().mockReturnValue({ maybeSingle })
    const select = vi.fn().mockReturnValue({ eq })
    const from = vi.fn().mockReturnValue({ select })
    const client = { from } as unknown as AppSupabaseClient

    const result = await fetchRecurringJobForScheduleCheck(client, 'j1')

    expect(from).toHaveBeenCalledWith('recurring_cleaning_jobs')
    expect(eq).toHaveBeenCalledWith('cleaning_job_id', 'j1')
    expect(result).toEqual(row)
  })

  it('throws when the query fails', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: { message: 'db down' } })
    const eq = vi.fn().mockReturnValue({ maybeSingle })
    const select = vi.fn().mockReturnValue({ eq })
    const from = vi.fn().mockReturnValue({ select })
    const client = { from } as unknown as AppSupabaseClient

    await expect(fetchRecurringJobForScheduleCheck(client, 'j1')).rejects.toThrow('db down')
  })
})
