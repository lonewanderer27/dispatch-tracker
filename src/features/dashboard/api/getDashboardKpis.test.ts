import { describe, expect, it, vi } from 'vitest'
import { getDashboardKpis } from '@/features/dashboard/api/getDashboardKpis'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardKpis', () => {
  it('calls get_dashboard_kpis and returns the first row', async () => {
    const row = { invoiced_revenue: 500 }
    const client = { rpc: vi.fn().mockResolvedValue({ data: [row], error: null }) }
    const res = await getDashboardKpis(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_kpis', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(row)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'boom' } }) }
    await expect(
      getDashboardKpis(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'America/Edmonton',
      }),
    ).rejects.toThrow('boom')
  })
})
