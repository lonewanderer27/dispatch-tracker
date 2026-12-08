import { describe, expect, it } from 'vitest'
import { toFormValues, toPropertyInput } from '@/features/clients/utils/propertyInput'
import type { ClientProperty } from '@/types/db'

const property: ClientProperty = {
  id: 'p1',
  client_id: 'c1',
  property_type_id: 't1',
  sqft: null,
  address_line_1: '1 Main St',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0N3',
  country_code: 'CA',
  parking_instructions: null,
  summary_address: '1 Main St, Edmonton, AB, T5J 0N3, CA',
}

describe('toFormValues', () => {
  it('turns nulls into undefined and keeps the rest', () => {
    expect(toFormValues(property)).toEqual({
      property_type_id: 't1',
      sqft: undefined,
      address_line_1: '1 Main St',
      address_line_2: undefined,
      city: 'Edmonton',
      province_state: 'AB',
      postal_code: 'T5J 0N3',
      country_code: 'CA',
      parking_instructions: undefined,
    })
  })
})

describe('toPropertyInput', () => {
  it('maps the form values to the function input', () => {
    expect(
      toPropertyInput({
        property_type_id: 't1',
        sqft: 1200,
        address_line_1: '1 Main St',
        address_line_2: 'Unit 4',
        city: 'Edmonton',
        province_state: 'AB',
        postal_code: 'T5J 0N3',
        country_code: 'CA',
        parking_instructions: 'Rear lane',
      }),
    ).toEqual({
      propertyTypeId: 't1',
      sqft: 1200,
      addressLine1: '1 Main St',
      addressLine2: 'Unit 4',
      city: 'Edmonton',
      provinceState: 'AB',
      postalCode: 'T5J 0N3',
      countryCode: 'CA',
      parkingInstructions: 'Rear lane',
    })
  })

  it('leaves a cleared number undefined (the form gives null at run time)', () => {
    const input = toPropertyInput({ sqft: null as unknown as undefined })
    expect(input.sqft).toBeUndefined()
    expect(input.addressLine1).toBe('')
  })
})
