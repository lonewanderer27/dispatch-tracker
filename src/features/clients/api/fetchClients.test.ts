import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchClients } from '@/features/clients/api/fetchClients'
import { DEFAULT_CLIENT_QUERY } from '@/features/clients/utils/clientQuery'

const pageRow = {
  id: 'c1',
  name: 'Xavier Ashby',
  company_id: 'co1',
  company_name: 'The Tidy Team',
  company_color: 'red',
  preferred_cleaners: [],
  contacts: [
    {
      id: 'k1',
      first_name: 'Amy',
      last_name: 'Adams',
      contact_no: '0400',
      messenger_link: null,
      whatsapp: null,
    },
  ],
  created_at: '2026-11-01T10:00:00+00:00',
  total_count: 42,
}

describe('fetchClients', () => {
  it('calls get_clients with the default query and no search', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) }
    const result = await fetchClients(client as unknown as AppSupabaseClient, DEFAULT_CLIENT_QUERY)
    expect(client.rpc).toHaveBeenCalledWith('get_clients', {
      p_search: undefined,
      p_company_ids: undefined,
      p_sort_by: 'name',
      p_sort_dir: 'asc',
      p_page: 1,
      p_page_size: 10,
    })
    expect(result).toEqual({ rows: [], total: 0 })
  })

  it('sends the search, sort and page, and shapes each row as a client list row', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [pageRow], error: null }) }
    const result = await fetchClients(client as unknown as AppSupabaseClient, {
      ...DEFAULT_CLIENT_QUERY,
      search: ' amy ',
      companyIds: ['co1'],
      sortBy: 'company',
      sortDir: 'desc',
      page: 2,
      pageSize: 25,
    })
    expect(client.rpc).toHaveBeenCalledWith('get_clients', {
      p_search: ' amy ',
      p_company_ids: ['co1'],
      p_sort_by: 'company',
      p_sort_dir: 'desc',
      p_page: 2,
      p_page_size: 25,
    })
    expect(result.total).toBe(42)
    expect(result.rows).toEqual([
      {
        id: 'c1',
        name: 'Xavier Ashby',
        company_id: 'co1',
        created_at: '2026-11-01T10:00:00+00:00',
        companies: { name: 'The Tidy Team', color_motif: 'red' },
        preferred_cleaners: [],
        contacts: pageRow.contacts,
      },
    ])
  })

  it('throws the database message when the call fails', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'invalid sort column: x' } }),
    }
    await expect(
      fetchClients(client as unknown as AppSupabaseClient, DEFAULT_CLIENT_QUERY),
    ).rejects.toThrow('invalid sort column: x')
  })
})
