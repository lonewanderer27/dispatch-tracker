import { describe, expect, it, vi } from 'vitest'
import { getDashboardJobsByCleaningType } from '@/features/dashboard/api/getDashboardJobsByCleaningType'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardJobsByCleaningType', () => {
  it('calls get_dashboard_jobs_by_cleaning_type with range and timeZone', async () => {
    const rows = [{ type_name: 'Regular', job_count: 15 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardJobsByCleaningType(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_jobs_by_cleaning_type', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardJobsByCleaningType(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
