import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { assignWorksForCompanies } from '@/features/companies/api/assignWorksForCompanies'

const input = { companyId: 'c1', parentCompanyIds: ['p1', 'p2'] }

describe('assignWorksForCompanies', () => {
  it('calls the function with the company and the full list of parents', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await assignWorksForCompanies(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('assign_works_for_companies', {
      p_company_id: 'c1',
      p_parent_company_ids: ['p1', 'p2'],
    })
  })

  it('sends an empty list to unlink every parent company', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await assignWorksForCompanies(client as unknown as AppSupabaseClient, {
      companyId: 'c1',
      parentCompanyIds: [],
    })
    expect(client.rpc).toHaveBeenCalledWith('assign_works_for_companies', {
      p_company_id: 'c1',
      p_parent_company_ids: [],
    })
  })

  it('throws the database message when the change is refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'no permission' } }),
    }
    await expect(
      assignWorksForCompanies(client as unknown as AppSupabaseClient, input),
    ).rejects.toThrow('no permission')
  })
})
