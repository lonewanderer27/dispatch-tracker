import { describe, expect, it, vi } from 'vitest'
import { linkCleanerCompanies } from '@/features/cleaners/api/linkCleanerCompanies'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('linkCleanerCompanies', () => {
  it('calls link_cleaner_companies with company ids and optional capacity hours', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await linkCleanerCompanies(client as unknown as AppSupabaseClient, {
      cleanerId: 'k1',
      companyIds: ['co1', 'co2'],
      companyStartedAt: { co1: '2026-01-15T19:00:00.000Z' },
      hours: 30,
      effectiveFrom: '2026-12-21',
      effectiveTo: null,
    })
    expect(client.rpc).toHaveBeenCalledWith('link_cleaner_companies', {
      p_cleaner_id: 'k1',
      p_company_ids: ['co1', 'co2'],
      p_hours: 30,
      p_effective_from: '2026-12-21',
      p_effective_to: undefined,
      p_company_started_at: { co1: '2026-01-15T19:00:00.000Z' },
    })
  })

  it('throws the database message when refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'not permitted' } }),
    }
    await expect(
      linkCleanerCompanies(client as unknown as AppSupabaseClient, {
        cleanerId: 'k1',
        companyIds: ['co1'],
      }),
    ).rejects.toThrow('not permitted')
  })
})
