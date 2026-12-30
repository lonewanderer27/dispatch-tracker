import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchInvoice } from '@/features/invoices/api/fetchInvoice'

function clientReturning(result: { data: unknown; error: unknown }) {
  const maybeSingle = vi.fn(() => Promise.resolve(result))
  const order = vi.fn(() => ({ maybeSingle }))
  const eq = vi.fn(() => ({ order }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return { client: { from } as unknown as AppSupabaseClient, from, select, eq, order }
}

describe('fetchInvoice', () => {
  it('reads the invoice with its lines in order, its style and the names on it', async () => {
    const row = { id: 'i1', invoice_number: 'TT-20261209-01' }
    const { client, from, select, eq, order } = clientReturning({ data: row, error: null })
    await expect(fetchInvoice(client, 'i1')).resolves.toEqual(row)
    expect(from).toHaveBeenCalledWith('invoices')
    expect(select).toHaveBeenCalledWith(
      '*, invoice_lines(position, description, service_date, customer_name, service_address, quantity, hours, unit_price), invoice_templates(variant, company_billed_to_id), ' +
        'issuer:companies!invoices_issued_by_company_id_fkey(name), ' +
        'bill_to_company:companies!invoices_bill_to_company_id_fkey(name), clients(name), ' +
        'invoice_cleaning_jobs(cleaning_job_id, cleaning_jobs(id, cleaning_status_id, created_at, schedule, description, total_rate, clients(name)))',
    )
    expect(eq).toHaveBeenCalledWith('id', 'i1')
    expect(order).toHaveBeenCalledWith('position', { referencedTable: 'invoice_lines' })
  })

  it('gives null for an invoice that does not exist', async () => {
    const { client } = clientReturning({ data: null, error: null })
    await expect(fetchInvoice(client, 'nope')).resolves.toBeNull()
  })

  it('throws the database message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'invalid input syntax' } })
    await expect(fetchInvoice(client, 'x')).rejects.toThrow('invalid input syntax')
  })
})
