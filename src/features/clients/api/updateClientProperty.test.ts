import { describe, expect, it, vi } from 'vitest'
import { updateClientProperty } from '@/features/clients/api/updateClientProperty'
import type { AppSupabaseClient } from '@/shared/supabase'

const input = {
  propertyTypeId: 't1',
  addressLine1: '1 Main St',
  addressLine2: 'Unit 4',
  city: 'Newtown',
  provinceState: 'AB',
  postalCode: 'T5J 0N3',
  countryCode: 'CA',
  parkingInstructions: 'Rear lane',
}

describe('updateClientProperty', () => {
  it('calls update_client_property with every field', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'p1', error: null })
    const id = await updateClientProperty({ rpc } as unknown as AppSupabaseClient, 'p1', input)
    expect(rpc).toHaveBeenCalledWith('update_client_property', {
      p_property_id: 'p1',
      p_property_type_id: 't1',
      p_address_line_1: '1 Main St',
      p_city: 'Newtown',
      p_province_state: 'AB',
      p_postal_code: 'T5J 0N3',
      p_country_code: 'CA',
      p_sqft: undefined,
      p_address_line_2: 'Unit 4',
      p_parking_instructions: 'Rear lane',
    })
    expect(id).toBe('p1')
  })

  it('throws the database message', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: 'That property no longer exists' },
    })
    await expect(
      updateClientProperty({ rpc } as unknown as AppSupabaseClient, 'p1', input),
    ).rejects.toThrow('That property no longer exists')
  })
})
