import { describe, expect, it, vi } from 'vitest'
import { getCleanersHours } from '@/features/cleaning-jobs/api/getCleanersHours'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getCleanersHours', () => {
  it('calls get_cleaners_hours with the date window and time zone and returns the rows', async () => {
    const rows = [
      {
        cleaner_id: 'c1',
        hours_by_status: { Booked: 6, Confirmed: 4, 'In Progress': 0, Done: 0 },
        utilization: 75,
      },
    ]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const result = await getCleanersHours(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-21',
      dateTo: '2026-12-27',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_cleaners_hours', {
      p_date_from: '2026-12-21',
      p_date_to: '2026-12-27',
      p_time_zone: 'America/Edmonton',
    })
    expect(result).toEqual(rows)
  })

  it('forwards cleaningStatusIds as p_cleaning_status_ids when provided', async () => {
    const rows = [
      {
        cleaner_id: 'c1',
        hours_by_status: { Booked: 6, Confirmed: 0, 'In Progress': 0, Done: 0 },
        utilization: 85,
      },
    ]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const result = await getCleanersHours(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-21',
      dateTo: '2026-12-27',
      timeZone: 'America/Edmonton',
      cleaningStatusIds: ['s1'],
    })
    expect(client.rpc).toHaveBeenCalledWith('get_cleaners_hours', {
      p_date_from: '2026-12-21',
      p_date_to: '2026-12-27',
      p_time_zone: 'America/Edmonton',
      p_cleaning_status_ids: ['s1'],
    })
    expect(result).toEqual(rows)
  })

  it('throws the database message when the call fails', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'denied' } }) }
    await expect(
      getCleanersHours(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-21',
        dateTo: '2026-12-27',
        timeZone: 'America/Edmonton',
      }),
    ).rejects.toThrow('denied')
  })
})
