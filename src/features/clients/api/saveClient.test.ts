import { describe, expect, it, vi } from 'vitest'
import { saveClient } from '@/features/clients/api/saveClient'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('saveClient', () => {
  it('calls save_client with the chosen set and returns the client id', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'd1', error: null })
    const id = await saveClient({ rpc } as unknown as AppSupabaseClient, {
      id: 'd1',
      companyId: 'c1',
      name: 'Xavier Ashby',
      preferredCleanerIds: ['k1'],
    })
    expect(rpc).toHaveBeenCalledWith('save_client', {
      p_company_id: 'c1',
      p_name: 'Xavier Ashby',
      p_preferred_cleaner_ids: ['k1'],
      p_client_id: 'd1',
    })
    expect(id).toBe('d1')
  })

  it('sends a null client id to create', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'd2', error: null })
    await saveClient({ rpc } as unknown as AppSupabaseClient, {
      companyId: 'c1',
      name: 'New',
      preferredCleanerIds: [],
    })
    expect(rpc).toHaveBeenCalledWith(
      'save_client',
      expect.objectContaining({ p_client_id: undefined }),
    )
  })

  it('throws the database message when the save is refused', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'A client with that name already exists for this company' },
    })
    await expect(
      saveClient({ rpc } as unknown as AppSupabaseClient, {
        companyId: 'c1',
        name: 'Dup',
        preferredCleanerIds: [],
      }),
    ).rejects.toThrow('A client with that name already exists for this company')
  })
})
