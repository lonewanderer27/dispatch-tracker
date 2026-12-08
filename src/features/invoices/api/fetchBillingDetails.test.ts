import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchBillingDetails } from '@/features/invoices/api/fetchBillingDetails'

function clientReturning(result: { data: unknown; error: unknown }) {
  const eq = vi.fn(() => ({ maybeSingle: () => Promise.resolve(result) }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return { client: { from } as unknown as AppSupabaseClient, from, select, eq }
}

describe('fetchBillingDetails', () => {
  it("reads the company's billing details row", async () => {
    const row = { company_id: 'co1', gst_percent: 5, invoice_email: 'pay@tidy.example' }
    const { client, from, select, eq } = clientReturning({ data: row, error: null })
    await expect(fetchBillingDetails(client, 'co1')).resolves.toEqual(row)
    expect(from).toHaveBeenCalledWith('company_billing_details')
    expect(select).toHaveBeenCalledWith('*')
    expect(eq).toHaveBeenCalledWith('company_id', 'co1')
  })

  it('gives null when the company has no billing details', async () => {
    const { client } = clientReturning({ data: null, error: null })
    await expect(fetchBillingDetails(client, 'co1')).resolves.toBeNull()
  })

  it('throws the database message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'permission denied' } })
    await expect(fetchBillingDetails(client, 'co1')).rejects.toThrow('permission denied')
  })
})
