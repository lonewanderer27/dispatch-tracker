import { describe, expect, it, vi } from 'vitest'
import { createClientProperty } from '@/features/clients/api/createClientProperty'
import type { AppSupabaseClient } from '@/shared/supabase'

const input = {
  propertyTypeId: 't1',
  addressLine1: '1 Main St',
  city: 'Edmonton',
  provinceState: 'AB',
  postalCode: 'T5J 0N3',
  countryCode: 'CA',
}

describe('createClientProperty', () => {
  it('calls create_client_property and returns the new id', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'p9', error: null })
    const id = await createClientProperty({ rpc } as unknown as AppSupabaseClient, 'c1', {
      ...input,
      sqft: 900,
    })
    expect(rpc).toHaveBeenCalledWith('create_client_property', {
      p_client_id: 'c1',
      p_property_type_id: 't1',
      p_address_line_1: '1 Main St',
      p_city: 'Edmonton',
      p_province_state: 'AB',
      p_postal_code: 'T5J 0N3',
      p_country_code: 'CA',
      p_sqft: 900,
      p_address_line_2: undefined,
      p_parking_instructions: undefined,
    })
    expect(id).toBe('p9')
  })

  it('throws the database message', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'That client no longer exists' },
    })
    await expect(
      createClientProperty({ rpc } as unknown as AppSupabaseClient, 'c1', input),
    ).rejects.toThrow('That client no longer exists')
  })
})
