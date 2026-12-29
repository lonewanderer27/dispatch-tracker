import { describe, expect, it, vi } from 'vitest'
import { fetchCleaningJobHourDurations } from '@/features/cleaning-jobs/api/fetchCleaningJobHourDurations'
import type { AppSupabaseClient } from '@/shared/supabase'

function clientReturning(result: { data: unknown; error: unknown }) {
  const orderId = vi.fn(() => Promise.resolve(result))
  const orderNewHours = vi.fn(() => ({ order: orderId }))
  const orderCreated = vi.fn(() => ({ order: orderNewHours }))
  const eq = vi.fn(() => ({ order: orderCreated }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return {
    client: { from } as unknown as AppSupabaseClient,
    from,
    select,
    eq,
    orderCreated,
    orderNewHours,
    orderId,
  }
}

describe('fetchCleaningJobHourDurations', () => {
  it('queries cleaning_jobs_hour_durations ordered chronologically', async () => {
    const rows = [
      {
        id: 'd1',
        cleaning_job_id: 'j1',
        new_hours: 5.5,
        reason: 'Heavy buildup',
        changed_by: 'u1',
        created_at: '2026-12-26T15:00:00Z',
      },
    ]
    const { client, from, select, eq, orderCreated, orderNewHours, orderId } = clientReturning({
      data: rows,
      error: null,
    })

    await expect(fetchCleaningJobHourDurations(client, 'j1')).resolves.toEqual(rows)
    expect(from).toHaveBeenCalledWith('cleaning_jobs_hour_durations')
    expect(select).toHaveBeenCalledWith(
      'id, cleaning_job_id, new_hours, reason, changed_by, created_at',
    )
    expect(eq).toHaveBeenCalledWith('cleaning_job_id', 'j1')
    expect(orderCreated).toHaveBeenCalledWith('created_at', { ascending: true })
    expect(orderNewHours).toHaveBeenCalledWith('new_hours', { ascending: true })
    expect(orderId).toHaveBeenCalledWith('id', { ascending: true })
  })

  it('throws the database error message on failure', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'denied' } })
    await expect(fetchCleaningJobHourDurations(client, 'j1')).rejects.toThrow('denied')
  })
})
