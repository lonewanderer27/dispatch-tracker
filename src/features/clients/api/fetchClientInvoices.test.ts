import { describe, expect, it, vi } from 'vitest'
import { fetchClientInvoices } from '@/features/clients/api/fetchClientInvoices'
import type { AppSupabaseClient } from '@/shared/supabase'

function clientReturning(result: { data: unknown; error: unknown }) {
  const orderNumber = vi.fn(() => Promise.resolve(result))
  const orderDate = vi.fn(() => ({ order: orderNumber }))
  const eq = vi.fn(() => ({ order: orderDate }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return {
    client: { from } as unknown as AppSupabaseClient,
    from,
    select,
    eq,
    orderDate,
    orderNumber,
  }
}

describe('fetchClientInvoices', () => {
  it('fetches the client invoices ordered newest first', async () => {
    const rows = [{ id: 'i1', invoice_number: 'TT-20261201-01', total: 210 }]
    const { client, from, select, eq, orderDate, orderNumber } = clientReturning({
      data: rows,
      error: null,
    })
    await expect(fetchClientInvoices(client, 'c1')).resolves.toEqual(rows)
    expect(from).toHaveBeenCalledWith('invoices')
    expect(select).toHaveBeenCalledWith(
      'id, invoice_number, invoice_date, due_date, total, paid_amount, invoice_status_id, ' +
        'issuer:companies!invoices_issued_by_company_id_fkey(name, color_motif)',
    )
    expect(eq).toHaveBeenCalledWith('client_id', 'c1')
    expect(orderDate).toHaveBeenCalledWith('invoice_date', { ascending: false })
    expect(orderNumber).toHaveBeenCalledWith('invoice_number', { ascending: false })
  })

  it('throws the database message on failure', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'No access' } })
    await expect(fetchClientInvoices(client, 'c1')).rejects.toThrow('No access')
  })
})
