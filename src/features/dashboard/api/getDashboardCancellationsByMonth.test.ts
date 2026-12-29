import { describe, expect, it, vi } from 'vitest'
import { getDashboardCancellationsByMonth } from '@/features/dashboard/api/getDashboardCancellationsByMonth'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardCancellationsByMonth', () => {
  it('calls get_dashboard_cancellations_by_month with range and timeZone', async () => {
    const rows = [
      {
        month_start: '2026-12-01',
        rescheduled_count: 1,
        not_rescheduled_count: 1,
        cancellation_rate: 5,
      },
    ]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardCancellationsByMonth(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_cancellations_by_month', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardCancellationsByMonth(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
