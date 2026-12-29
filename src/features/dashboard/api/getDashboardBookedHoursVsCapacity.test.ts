import { describe, expect, it, vi } from 'vitest'
import { getDashboardBookedHoursVsCapacity } from '@/features/dashboard/api/getDashboardBookedHoursVsCapacity'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardBookedHoursVsCapacity', () => {
  it('calls get_dashboard_booked_hours_vs_capacity with p_time_zone', async () => {
    const rows = [{ day: '2026-12-29', booked_hours: 12, capacity_hours: 40 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardBookedHoursVsCapacity(
      client as unknown as AppSupabaseClient,
      'America/Edmonton',
    )
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_booked_hours_vs_capacity', {
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardBookedHoursVsCapacity(client as unknown as AppSupabaseClient, 'UTC'),
    ).rejects.toThrow('err')
  })
})
