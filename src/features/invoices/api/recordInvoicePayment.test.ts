import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { recordInvoicePayment } from '@/features/invoices/api/recordInvoicePayment'
import { RpcError } from '@/features/invoices/utils/rpcError'

const input = {
  invoiceId: 'i1',
  expectedStatusId: 's2',
  amount: 75.5,
  paidOn: '2026-12-09',
  method: 'Cash',
  reference: null,
  note: 'Deposit',
}

describe('recordInvoicePayment', () => {
  it('calls record_invoice_payment with amount and payment details', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'p1', error: null }) }
    await recordInvoicePayment(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('record_invoice_payment', {
      p_invoice_id: 'i1',
      p_expected_status_id: 's2',
      p_amount: 75.5,
      p_paid_on: '2026-12-09',
      p_payment_method: 'Cash',
      p_payment_reference: undefined,
      p_note: 'Deposit',
    })
  })

  it('throws RpcError when refused by the database', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'exceeds balance', code: '22023' },
      }),
    }
    await expect(
      recordInvoicePayment(client as unknown as AppSupabaseClient, input),
    ).rejects.toEqual(new RpcError('exceeds balance', '22023'))
  })
})
