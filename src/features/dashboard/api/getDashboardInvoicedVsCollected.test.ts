import { describe, expect, it, vi } from 'vitest'
import { getDashboardInvoicedVsCollected } from '@/features/dashboard/api/getDashboardInvoicedVsCollected'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardInvoicedVsCollected', () => {
  it('calls get_dashboard_invoiced_vs_collected with date range', async () => {
    const rows = [{ month_start: '2026-12-01', invoiced_amount: 1000, collected_amount: 800 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardInvoicedVsCollected(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_invoiced_vs_collected', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardInvoicedVsCollected(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
      }),
    ).rejects.toThrow('err')
  })
})
