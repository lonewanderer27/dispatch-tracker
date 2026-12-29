import { describe, expect, it, vi } from 'vitest'
import { getDashboardRecurringVsOneOff } from '@/features/dashboard/api/getDashboardRecurringVsOneOff'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardRecurringVsOneOff', () => {
  it('calls get_dashboard_recurring_vs_one_off with range and timeZone', async () => {
    const rows = [{ category: 'Weekly', job_count: 8 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardRecurringVsOneOff(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_recurring_vs_one_off', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardRecurringVsOneOff(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
