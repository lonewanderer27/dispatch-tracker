import { describe, expect, it, vi } from 'vitest'
import { getDashboardCleanerUtilization } from '@/features/dashboard/api/getDashboardCleanerUtilization'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardCleanerUtilization', () => {
  it('calls get_dashboard_cleaner_utilization with range and timeZone', async () => {
    const rows = [{ cleaner_id: 'c1', cleaner_name: 'Aimee', utilization_percent: 112.5 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardCleanerUtilization(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_cleaner_utilization', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardCleanerUtilization(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
