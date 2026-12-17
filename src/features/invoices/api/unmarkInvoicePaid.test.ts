import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { unmarkInvoicePaid } from '@/features/invoices/api/unmarkInvoicePaid'

describe('unmarkInvoicePaid', () => {
  it('calls unmark_invoice_paid with the status seen', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await unmarkInvoicePaid(client as unknown as AppSupabaseClient, {
      invoiceId: 'i1',
      expectedStatusId: 's3',
    })
    expect(client.rpc).toHaveBeenCalledWith('unmark_invoice_paid', {
      p_invoice_id: 'i1',
      p_expected_status_id: 's3',
    })
  })

  it('throws the database message', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'Only a paid invoice' } }),
    }
    await expect(
      unmarkInvoicePaid(client as unknown as AppSupabaseClient, {
        invoiceId: 'i1',
        expectedStatusId: 's2',
      }),
    ).rejects.toThrow('Only a paid invoice')
  })
})
