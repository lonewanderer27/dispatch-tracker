import { describe, expect, it, vi } from 'vitest'
import { updateCleanerWithCompanies } from '@/features/cleaners/api/updateCleanerWithCompanies'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('updateCleanerWithCompanies', () => {
  it('calls update_cleaner_and_companies with optional capacity hours', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await updateCleanerWithCompanies(client as unknown as AppSupabaseClient, {
      id: 'k1',
      first_name: 'Ada',
      middle_name: null,
      last_name: 'Lovelace',
      company_ids: ['co1'],
      company_started_at: { co1: '2025-12-01T19:00:00.000Z' },
      hours: 24,
      effectiveFrom: '2027-01-01',
      effectiveTo: '2027-01-31',
    })
    expect(client.rpc).toHaveBeenCalledWith('update_cleaner_and_companies', {
      p_cleaner_id: 'k1',
      p_first_name: 'Ada',
      p_last_name: 'Lovelace',
      p_middle_name: undefined,
      p_company_ids: ['co1'],
      p_hours: 24,
      p_effective_from: '2027-01-01',
      p_effective_to: '2027-01-31',
      p_company_started_at: { co1: '2025-12-01T19:00:00.000Z' },
    })
  })

  it('throws the database message when refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'not allowed' } }),
    }
    await expect(
      updateCleanerWithCompanies(client as unknown as AppSupabaseClient, {
        id: 'k1',
        first_name: 'Ada',
        last_name: 'Lovelace',
        company_ids: [],
      }),
    ).rejects.toThrow('not allowed')
  })
})
