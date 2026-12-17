import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { issueInvoice } from '@/features/invoices/api/issueInvoice'

describe('issueInvoice', () => {
  it('calls issue_invoice with the invoice id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await issueInvoice(client as unknown as AppSupabaseClient, 'i1')
    expect(client.rpc).toHaveBeenCalledWith('issue_invoice', { p_invoice_id: 'i1' })
  })

  it('throws the database message', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'needs at least one line' } }),
    }
    await expect(issueInvoice(client as unknown as AppSupabaseClient, 'i1')).rejects.toThrow(
      'needs at least one line',
    )
  })
})
