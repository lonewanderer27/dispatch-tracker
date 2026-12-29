import { describe, expect, it, vi } from 'vitest'
import { getDashboardPaymentMethodMix } from '@/features/dashboard/api/getDashboardPaymentMethodMix'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('getDashboardPaymentMethodMix', () => {
  it('calls get_dashboard_payment_method_mix with date range', async () => {
    const rows = [{ payment_method: 'E-transfer', amount: 500, payment_count: 2 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const res = await getDashboardPaymentMethodMix(client as unknown as AppSupabaseClient, {
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
    })
    expect(client.rpc).toHaveBeenCalledWith('get_dashboard_payment_method_mix', {
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
    })
    expect(res).toEqual(rows)
  })

  it('throws on RPC error', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'err' } }) }
    await expect(
      getDashboardPaymentMethodMix(client as unknown as AppSupabaseClient, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
      }),
    ).rejects.toThrow('err')
  })
})
