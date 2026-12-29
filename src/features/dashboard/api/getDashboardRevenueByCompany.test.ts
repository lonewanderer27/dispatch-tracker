import { describe, expect, it, vi } from 'vitest'
import { getDashboardRevenueByCompany } from '@/features/dashboard/api/getDashboardRevenueByCompany'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardRevenueByCompany', () => {
  it('calls get_dashboard_revenue_by_company with date range', async () => {
    const rows = [{ company_name: 'Maids in Pink', revenue: 600 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardRevenueByCompany(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_revenue_by_company', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardRevenueByCompany(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
      }),
    ).rejects.toThrow('err')
  })
})
