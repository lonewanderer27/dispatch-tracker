import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchInvoicePayments } from '@/features/invoices/api/fetchInvoicePayments'
import { RpcError } from '@/features/invoices/utils/rpcError'

describe('fetchInvoicePayments', () => {
  it('calls get_invoice_payments and returns mapped payments', async () => {
    const row = {
      id: 'p1',
      invoice_id: 'i1',
      amount: 100,
      paid_on: '2026-12-05',
      payment_method: 'Cash',
      payment_reference: null,
      note: 'Initial deposit',
      created_at: '2026-12-05T10:00:00+00:00',
    }
    const client = { rpc: vi.fn().mockResolvedValue({ data: [row], error: null }) }
    const result = await fetchInvoicePayments(client as unknown as AppSupabaseClient, 'i1')
    expect(client.rpc).toHaveBeenCalledWith('get_invoice_payments', { p_invoice_id: 'i1' })
    expect(result).toEqual([row])
  })

  it('throws RpcError when the call fails', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'denied', code: '42501' } }),
    }
    await expect(
      fetchInvoicePayments(client as unknown as AppSupabaseClient, 'i1'),
    ).rejects.toEqual(new RpcError('denied', '42501'))
  })
})
