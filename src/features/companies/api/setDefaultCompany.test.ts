import { describe, expect, it, vi } from 'vitest'
import { setDefaultCompany } from '@/features/companies/api/setDefaultCompany'
import type { AppSupabaseClient } from '@/shared/supabase'

describe('setDefaultCompany', () => {
  it('calls set_default_company with p_company_id', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) }
    await setDefaultCompany(client as unknown as AppSupabaseClient, 'c1')
    expect(client.rpc).toHaveBeenCalledWith('set_default_company', { p_company_id: 'c1' })
  })

  it('throws the database message when refused', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'no permission' } }),
    }
    await expect(setDefaultCompany(client as unknown as AppSupabaseClient, 'c1')).rejects.toThrow(
      'no permission',
    )
  })
})
