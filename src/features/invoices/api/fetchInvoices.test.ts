import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchInvoices } from '@/features/invoices/api/fetchInvoices'
import { DEFAULT_INVOICE_QUERY } from '@/features/invoices/utils/invoiceQuery'
import { SENT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'

const pageRow = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: null,
  bill_to_name: 'Maids in Pink',
  bill_to_kind: 'company',
  issued_by_name: 'The Tidy Team',
  total: 239,
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
  paid_on: null,
  updated_at: '2026-12-01T10:00:00.123456+00:00',
  issued_by_color: 'red',
  bill_to_color: 'magenta',
  linked_jobs: [{ id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Wren Whitcombe' }],
  paid_amount: 0,
  total_count: 42,
}

describe('fetchInvoices', () => {
  it('calls get_invoices with the default query: no search, no status, voided hidden', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) }
    const result = await fetchInvoices(
      client as unknown as AppSupabaseClient,
      DEFAULT_INVOICE_QUERY,
    )
    expect(client.rpc).toHaveBeenCalledWith('get_invoices', {
      p_search: undefined,
      p_status_ids: undefined,
      p_include_void: false,
      p_sort_by: 'date',
      p_sort_dir: 'desc',
      p_page: 1,
      p_page_size: 10,
      p_issuer_ids: undefined,
      p_bill_to_ids: undefined,
    })
    expect(result).toEqual({ rows: [], total: 0 })
  })

  it('sends the search, statuses, voided, sort and page, and drops total_count from the rows', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [pageRow], error: null }) }
    const result = await fetchInvoices(client as unknown as AppSupabaseClient, {
      search: ' maids ',
      statusIds: [SENT_STATUS_ID],
      issuerIds: ['co1'],
      billToIds: ['cl1'],
      showVoid: true,
      sortBy: 'total',
      sortDir: 'asc',
      page: 2,
      pageSize: 25,
    })
    expect(client.rpc).toHaveBeenCalledWith('get_invoices', {
      p_search: ' maids ',
      p_status_ids: [SENT_STATUS_ID],
      p_include_void: true,
      p_sort_by: 'total',
      p_sort_dir: 'asc',
      p_page: 2,
      p_page_size: 25,
      p_issuer_ids: ['co1'],
      p_bill_to_ids: ['cl1'],
    })
    expect(result.total).toBe(42)
    expect(result.rows).toEqual([
      {
        id: 'i1',
        invoice_number: 'TT-20261201-01',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Maids in Pink',
        bill_to_kind: 'company',
        issued_by_name: 'The Tidy Team',
        total: 239,
        status_id: SENT_STATUS_ID,
        status_name: 'Sent',
        paid_on: null,
        updated_at: '2026-12-01T10:00:00.123456+00:00',
        issued_by_color: 'red',
        bill_to_color: 'magenta',
        linked_jobs: [
          { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Wren Whitcombe' },
        ],
        paid_amount: 0,
      },
    ])
  })

  it('throws the database message when the call fails', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'invalid sort column: x' } }),
    }
    await expect(
      fetchInvoices(client as unknown as AppSupabaseClient, DEFAULT_INVOICE_QUERY),
    ).rejects.toThrow('invalid sort column: x')
  })
})
