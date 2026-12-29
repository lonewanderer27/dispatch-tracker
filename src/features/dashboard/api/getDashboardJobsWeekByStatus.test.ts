import { describe, expect, it, vi } from 'vitest'
import { getDashboardJobsWeekByStatus } from '@/features/dashboard/api/getDashboardJobsWeekByStatus'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardJobsWeekByStatus', () => {
  it('calls get_dashboard_jobs_week_by_status with p_time_zone', async () => {
    const rows = [{ day: '2026-12-28', status_name: 'Booked', job_count: 2 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardJobsWeekByStatus(
      client as unknown as AppSupabaseClient,
      'America/Edmonton',
    )
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_jobs_week_by_status', {
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardJobsWeekByStatus(client as unknown as AppSupabaseClient, 'UTC'),
    ).rejects.toThrow('err')
  })
})
