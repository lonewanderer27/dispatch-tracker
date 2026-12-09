import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchClientJobContact } from '@/features/invoices/api/fetchClientJobContact'

function clientReturning(result: { data: unknown; error: unknown }) {
  const maybeSingle = vi.fn(() => Promise.resolve(result))
  const limit = vi.fn(() => ({ maybeSingle }))
  const order = vi.fn(() => ({ limit }))
  const eq = vi.fn(() => ({ order }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return { client: { from } as unknown as AppSupabaseClient, from, eq, order, limit }
}

const PROPERTY = {
  address_line_1: '9 Elm St',
  address_line_2: null,
  city: 'Calgary',
  province_state: 'AB',
  postal_code: 'T2P 1J9',
  country_code: 'CA',
}

describe('fetchClientJobContact', () => {
  it("reads the contact and property of the client's latest job", async () => {
    const { client, from, eq, order, limit } = clientReturning({
      data: { contacts: { contact_no: '403-555-0111' }, properties: PROPERTY },
      error: null,
    })
    await expect(fetchClientJobContact(client, 'c1')).resolves.toEqual({
      contactNo: '403-555-0111',
      address: PROPERTY,
    })
    expect(from).toHaveBeenCalledWith('cleaning_jobs')
    expect(eq).toHaveBeenCalledWith('client_id', 'c1')
    expect(order).toHaveBeenCalledWith('schedule', { ascending: false })
    expect(limit).toHaveBeenCalledWith(1)
  })

  it('gives nulls when the client has no job or the job has no contact', async () => {
    const none = clientReturning({ data: null, error: null })
    await expect(fetchClientJobContact(none.client, 'c1')).resolves.toEqual({
      contactNo: null,
      address: null,
    })
    const noContact = clientReturning({
      data: { contacts: null, properties: PROPERTY },
      error: null,
    })
    await expect(fetchClientJobContact(noContact.client, 'c1')).resolves.toEqual({
      contactNo: null,
      address: PROPERTY,
    })
  })

  it('throws the database message', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'permission denied' } })
    await expect(fetchClientJobContact(client, 'c1')).rejects.toThrow('permission denied')
  })
})
