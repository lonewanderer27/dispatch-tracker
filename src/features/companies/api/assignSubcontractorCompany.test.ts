import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { assignSubcontractorCompany } from '@/features/companies/api/assignSubcontractorCompany'

const input = { parentCompanyId: 'p1', childCompanyIds: ['c1', 'c2'] }

describe('assignSubcontractorCompany', () => {
  it('calls the function with the parent and the full list', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await assignSubcontractorCompany(client as unknown as AppSupabaseClient, input)
    expect(client.rpc).toHaveBeenCalledWith('assign_subcontractor_company', {
      p_parent_company_id: 'p1',
      p_child_company_ids: ['c1', 'c2'],
    })
  })

  it('sends an empty list to unlink every subcontractor', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await assignSubcontractorCompany(client as unknown as AppSupabaseClient, {
      parentCompanyId: 'p1',
      childCompanyIds: [],
    })
    expect(client.rpc).toHaveBeenCalledWith('assign_subcontractor_company', {
      p_parent_company_id: 'p1',
      p_child_company_ids: [],
    })
  })

  it('throws the database message when the change is refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'no permission' } }),
    }
    await expect(
      assignSubcontractorCompany(client as unknown as AppSupabaseClient, input),
    ).rejects.toThrow('no permission')
  })
})
