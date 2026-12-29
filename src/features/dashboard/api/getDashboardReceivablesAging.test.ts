import { describe, expect, it, vi } from 'vitest'
import { getDashboardReceivablesAging } from '@/features/dashboard/api/getDashboardReceivablesAging'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardReceivablesAging', () => {
  it('calls get_dashboard_receivables_aging with p_time_zone', async () => {
    const rows = [{ bucket: 'Not due', amount: 500, invoice_count: 2 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardReceivablesAging(
      client as unknown as AppSupabaseClient,
      'America/Edmonton',
    )
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_receivables_aging', {
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardReceivablesAging(client as unknown as AppSupabaseClient, 'UTC'),
    ).rejects.toThrow('err')
  })
})
