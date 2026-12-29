import { describe, expect, it, vi } from 'vitest'
import { getDashboardWorklists } from '@/features/dashboard/api/getDashboardWorklists'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardWorklists', () => {
  it('calls get_dashboard_worklists with timeZone and limit', async () => {
    const row = { understaffed_count: 1, understaffed_items: [] }
    const client = { rpc: vi.fn().mockResolvedValue({ data: [row], error: null }) }
    const res = await getDashboardWorklists(
      client as unknown as AppSupabaseClient,
      'America/Edmonton',
      5,
    )
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_worklists', {
      p_time_zone: 'America/Edmonton',
      p_limit: 5,
    })
    expect(res).toEqual(row)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'failed' } }) }
    await expect(
      getDashboardWorklists(client as unknown as AppSupabaseClient, 'UTC'),
    ).rejects.toThrow('failed')
  })
})
