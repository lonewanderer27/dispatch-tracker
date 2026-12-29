import { describe, expect, it, vi } from 'vitest'
import { getDashboardLostVsSavedRevenue } from '@/features/dashboard/api/getDashboardLostVsSavedRevenue'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardLostVsSavedRevenue', () => {
  it('calls get_dashboard_lost_vs_saved_revenue with range and timeZone', async () => {
    const rows = [{ month_start: '2026-12-01', saved_revenue: 150, lost_revenue: 200 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardLostVsSavedRevenue(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_lost_vs_saved_revenue', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardLostVsSavedRevenue(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
