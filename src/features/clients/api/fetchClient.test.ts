import { describe, expect, it, vi } from 'vitest'
import { fetchClient } from '@/features/clients/api/fetchClient'
import type { AppSupabaseClient } from '@/shared/supabase'

function clientReturning(result: { data: unknown; error: unknown }) {
  const maybeSingle = vi.fn(() => Promise.resolve(result))
  const eq = vi.fn(() => ({ maybeSingle }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return { client: { from } as unknown as AppSupabaseClient, from, select, eq }
}

describe('fetchClient', () => {
  it('reads the client with its company, preferred cleaners and contacts', async () => {
    const row = {
      id: 'c1',
      name: 'Xavier Ashby',
      company_id: 'co1',
      created_at: '2026-11-01T10:00:00+00:00',
    }
    const { client, from, select, eq } = clientReturning({ data: row, error: null })
    await expect(fetchClient(client, 'c1')).resolves.toEqual(row)
    expect(from).toHaveBeenCalledWith('clients')
    expect(select).toHaveBeenCalledWith(
      'id, name, company_id, created_at, companies(id, name, color_motif), ' +
        'preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), ' +
        'contacts(id, first_name, last_name, contact_no, messenger_link, whatsapp)',
    )
    expect(eq).toHaveBeenCalledWith('id', 'c1')
  })

  it('returns null when the client does not exist', async () => {
    const { client } = clientReturning({ data: null, error: null })
    await expect(fetchClient(client, 'missing')).resolves.toBeNull()
  })

  it('throws the database message on failure', async () => {
    const { client } = clientReturning({ data: null, error: { message: 'invalid input syntax' } })
    await expect(fetchClient(client, 'bad')).rejects.toThrow('invalid input syntax')
  })
})
