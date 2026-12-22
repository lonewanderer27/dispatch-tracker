import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { markInvoicePaid } from '@/features/invoices/api/markInvoicePaid'
import { RpcError } from '@/features/invoices/utils/rpcError'

const input = {
  invoiceId: 'i1',
  expectedStatusId: 's2',
  paidOn: '2026-12-09',
  method: 'Cheque',
  reference: null,
}

describe('markInvoicePaid', () => {
  it('calls mark_invoice_paid with the status seen and the payment details', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await markInvoicePaid(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('mark_invoice_paid', {
      p_invoice_id: 'i1',
      p_expected_status_id: 's2',
      p_paid_on: '2026-12-09',
      p_payment_method: 'Cheque',
      p_payment_reference: undefined,
      p_note: undefined,
    })
  })

  it('throws the database message with its code', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'stale', code: '40001' } }),
    }
    await expect(markInvoicePaid(client as unknown as AppSupabaseClient, input)).rejects.toEqual(
      new RpcError('stale', '40001'),
    )
  })
})
