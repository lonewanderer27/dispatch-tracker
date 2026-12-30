import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { saveInvoice } from '@/features/invoices/api/saveInvoice'
import { RpcError } from '@/features/invoices/utils/rpcError'

const input = {
  invoiceId: null,
  expectedUpdatedAt: null,
  issuedByCompanyId: 'co1',
  clientId: 'c1',
  billToCompanyId: null,
  templateId: 't1',
  invoiceDate: '2026-12-09',
  dueDate: null,
  notes: null,
  termsAndConditions: null,
  tip: 0,
  showQty: true,
  showHours: false,
  lines: [
    {
      description: 'Deep clean',
      service_date: null,
      customer_name: null,
      service_address: null,
      quantity: 2,
      hours: null,
      unit_price: 100,
    },
  ],
}

describe('saveInvoice', () => {
  it('sends every argument, nulls included, and returns the invoice id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'i1', error: null }) }
    await expect(saveInvoice(client as unknown as AppSupabaseClient, input)).resolves.toBe('i1')
    expect(client.rpc).toHaveBeenCalledWith('save_invoice', {
      p_invoice_id: null,
      p_expected_updated_at: null,
      p_issued_by_company_id: 'co1',
      p_client_id: 'c1',
      p_bill_to_company_id: null,
      p_invoice_template_id: 't1',
      p_invoice_date: '2026-12-09',
      p_due_date: null,
      p_notes: null,
      p_lines: [
        {
          description: 'Deep clean',
          service_date: null,
          customer_name: null,
          service_address: null,
          quantity: 2,
          hours: null,
          unit_price: 100,
        },
      ],
      p_terms_and_conditions: null,
      p_cleaning_job_ids: null,
      p_replace_draft_invoice_ids: null,
      p_tip: 0,
      p_show_qty: true,
      p_show_hours: false,
    })
  })

  it('forwards cleaningJobIds, replaceDraftIds and tip when provided', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'i1', error: null }) }
    await saveInvoice(client as unknown as AppSupabaseClient, {
      ...input,
      tip: 25,
      cleaningJobIds: ['j1', 'j2'],
      replaceDraftIds: ['d1'],
    })
    expect(client.rpc).toHaveBeenCalledWith(
      'save_invoice',
      expect.objectContaining({
        p_cleaning_job_ids: ['j1', 'j2'],
        p_replace_draft_invoice_ids: ['d1'],
        p_tip: 25,
      }),
    )
  })

  it('passes the loaded updated_at string unchanged when it saves a draft', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'i1', error: null }) }
    await saveInvoice(client as unknown as AppSupabaseClient, {
      ...input,
      invoiceId: 'i1',
      expectedUpdatedAt: '2026-12-09T10:00:00.123456+00:00',
    })
    expect(client.rpc).toHaveBeenCalledWith(
      'save_invoice',
      expect.objectContaining({
        p_invoice_id: 'i1',
        p_expected_updated_at: '2026-12-09T10:00:00.123456+00:00',
      }),
    )
  })

  it('throws the database message with its code', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'stale', code: '40001' } }),
    }
    await expect(saveInvoice(client as unknown as AppSupabaseClient, input)).rejects.toEqual(
      new RpcError('stale', '40001'),
    )
  })
})
