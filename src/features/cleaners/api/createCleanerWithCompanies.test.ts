import { describe, expect, it, vi } from 'vitest'
import { createCleanerWithCompanies } from '@/features/cleaners/api/createCleanerWithCompanies'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('createCleanerWithCompanies', () => {
  it('calls create_and_assign_cleaners with optional capacity hours', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: 'k1', error: null }) }
    const id = await createCleanerWithCompanies(client as unknown as AppSupabaseClient, {
      first_name: 'Tina',
      middle_name: null,
      last_name: 'Moran',
      company_ids: ['co1'],
      company_started_at: { co1: '2026-01-15T19:00:00.000Z' },
      hours: 32,
      effectiveFrom: '2026-12-21',
      effectiveTo: null,
    })
    expect(id).toBe('k1')
    expect(client.rpc).toHaveBeenCalledWith('create_and_assign_cleaners', {
      p_first_name: 'Tina',
      p_last_name: 'Moran',
      p_middle_name: undefined,
      p_company_ids: ['co1'],
      p_hours: 32,
      p_effective_from: '2026-12-21',
      p_effective_to: undefined,
      p_company_started_at: { co1: '2026-01-15T19:00:00.000Z' },
    })
  })

  it('throws the database message when refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'rls denied' } }),
    }
    await expect(
      createCleanerWithCompanies(client as unknown as AppSupabaseClient, {
        first_name: 'Tina',
        last_name: 'Moran',
        company_ids: [],
      }),
    ).rejects.toThrow('rls denied')
  })
})
