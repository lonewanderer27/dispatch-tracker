import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { deleteInvoicePayment } from '@/features/invoices/api/deleteInvoicePayment'
import { RpcError } from '@/features/invoices/utils/rpcError'

describe('deleteInvoicePayment', () => {
  it('calls delete_invoice_payment with the payment id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await deleteInvoicePayment(client as unknown as AppSupabaseClient, { paymentId: 'p1' })
    expect(client.rpc).toHaveBeenCalledWith('delete_invoice_payment', { p_payment_id: 'p1' })
  })

  it('throws RpcError on failure', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'stale', code: '40001' } }),
    }
    await expect(
      deleteInvoicePayment(client as unknown as AppSupabaseClient, { paymentId: 'p1' }),
    ).rejects.toEqual(new RpcError('stale', '40001'))
  })
})
