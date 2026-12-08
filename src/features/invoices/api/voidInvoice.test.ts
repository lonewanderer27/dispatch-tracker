import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { voidInvoice } from '@/features/invoices/api/voidInvoice'
import { RpcError } from '@/features/invoices/utils/rpcError'

describe('voidInvoice', () => {
  it('calls void_invoice with the status seen and the reason', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await voidInvoice(client as unknown as AppSupabaseClient, {
      invoiceId: 'i1',
      expectedStatusId: 's2',
      reason: 'Billed twice',
    })
    expect(client.rpc).toHaveBeenCalledWith('void_invoice', {
      p_invoice_id: 'i1',
      p_expected_status_id: 's2',
      p_reason: 'Billed twice',
    })
  })

  it('sends no reason when there is none', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await voidInvoice(client as unknown as AppSupabaseClient, {
      invoiceId: 'i1',
      expectedStatusId: 's1',
      reason: null,
    })
    expect(client.rpc).toHaveBeenCalledWith('void_invoice', {
      p_invoice_id: 'i1',
      p_expected_status_id: 's1',
      p_reason: undefined,
    })
  })

  it('throws the database message with its code', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Only a draft or sent invoice can be voided', code: '22023' },
      }),
    }
    await expect(
      voidInvoice(client as unknown as AppSupabaseClient, {
        invoiceId: 'i1',
        expectedStatusId: 's3',
        reason: null,
      }),
    ).rejects.toEqual(new RpcError('Only a draft or sent invoice can be voided', '22023'))
  })
})
