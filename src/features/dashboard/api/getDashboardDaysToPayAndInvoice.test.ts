import { describe, expect, it, vi } from 'vitest'
import { getDashboardDaysToPayAndInvoice } from '@/features/dashboard/api/getDashboardDaysToPayAndInvoice'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardDaysToPayAndInvoice', () => {
  it('calls get_dashboard_days_to_pay_and_invoice with range and timeZone', async () => {
    const rows = [{ month_start: '2026-12-01', avg_days_to_pay: 5.5, avg_days_to_invoice: 2 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardDaysToPayAndInvoice(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      timeZone: 'America/Edmonton',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_days_to_pay_and_invoice', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'America/Edmonton',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardDaysToPayAndInvoice(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
        timeZone: 'UTC',
      }),
    ).rejects.toThrow('err')
  })
})
