import { describe, expect, it, vi } from 'vitest'
import { fetchInvoiceJobOptions } from '@/features/invoices/api/fetchInvoiceJobOptions'
import { SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('fetchInvoiceJobOptions', () => {
  it('filters to Done jobs for the billed client, fetches missing selected jobs, and attaches invoice status', async () => {
    const primary = [
      {
        id: 'j1',
        schedule: '2026-12-01T09:00:00+00:00',
        total_rate: 150,
        hours: 3,
        description: 'Clean 1',
        client_id: 'c1',
        clients: { name: 'Xavier Ashby', company_id: 'co1' },
        properties: {
          address_line_1: '1 Main St',
          address_line_2: null,
          city: 'Edmonton',
          province_state: 'AB',
          postal_code: 'T5J 0A1',
          country_code: 'CA',
        },
        cleaning_job_cleaning_types: [{ cleaning_types: { name: 'Regular' } }],
      },
    ]
    const extra = [
      {
        id: 'j2',
        schedule: '2026-12-02T09:00:00+00:00',
        total_rate: 200,
        description: 'Clean 2',
        client_id: 'c2',
        clients: { name: 'Yara Bexley', company_id: 'co1' },
        properties: {
          address_line_1: '22 Pine Rd',
          address_line_2: null,
          city: 'Edmonton',
          province_state: 'AB',
          postal_code: null,
          country_code: null,
        },
        cleaning_job_cleaning_types: [],
      },
    ]

    const eqClient = vi.fn().mockResolvedValue({ data: primary, error: null })
    const inFn = vi.fn().mockResolvedValue({ data: extra, error: null })
    const limit = vi.fn(() => ({ eq: eqClient }))
    const order = vi.fn(() => ({ limit }))
    const eqStatus = vi.fn(() => ({ order }))
    const select = vi.fn(() => ({ eq: eqStatus, in: inFn }))
    const from = vi.fn(() => ({ select }))
    const rpc = vi.fn().mockResolvedValue({
      data: [
        {
          id: 'inv1',
          invoice_number: 'TT-20261202-01',
          invoice_date: '2026-12-02',
          due_date: null,
          bill_to_name: 'Yara Bexley',
          bill_to_kind: 'client',
          issued_by_name: 'The Tidy Team',
          total: 200,
          status_id: SENT_STATUS_ID,
          status_name: 'Sent',
          cleaning_job_ids: ['j2'],
          total_job_count: 1,
        },
      ],
      error: null,
    })

    const result = await fetchInvoiceJobOptions({ from, rpc } as unknown as AppSupabaseClient, {
      billToKind: 'client',
      clientId: 'c1',
      billToCompanyId: undefined,
      selectedIds: ['j1', 'j2'],
    })

    expect(eqStatus).toHaveBeenCalledWith(
      'cleaning_status_id',
      '10000000-0000-0000-0000-000000000004',
    )
    expect(eqClient).toHaveBeenCalledWith('client_id', 'c1')
    expect(inFn).toHaveBeenCalledWith('id', ['j2'])
    expect(result.map((row) => row.id)).toEqual(['j2', 'j1'])
    expect(result[0]?.client_name).toBe('Yara Bexley')
    expect(result[0]?.address).toBe('22 Pine Rd, Edmonton, AB')
    expect(result[0]?.existing_invoice?.invoice_number).toBe('TT-20261202-01')
    expect(result[1]?.cleaning_types).toEqual([{ name: 'Regular' }])
    expect(result[1]?.effective_hours).toBe(3)
  })
})
