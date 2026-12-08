import { describe, expect, it } from 'vitest'
import { resolveSelection } from '@/features/clients/utils/resolveSelection'
import type { ClientProperty } from '@/types/db'

function property(id: string): ClientProperty {
  return {
    id,
    client_id: 'c1',
    property_type_id: 't1',
    sqft: null,
    address_line_1: id,
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0N3',
    country_code: 'CA',
    parking_instructions: null,
    summary_address: id,
  }
}

const a = property('a')
const b = property('b')

describe('resolveSelection', () => {
  it('selects the first property when there is no param', () => {
    expect(resolveSelection(null, [a, b])).toEqual({ mode: 'edit', property: a })
  })

  it('selects the property named by the param', () => {
    expect(resolveSelection('b', [a, b])).toEqual({ mode: 'edit', property: b })
  })

  it('falls back to the first property when the param matches nothing', () => {
    expect(resolveSelection('gone', [a, b])).toEqual({ mode: 'edit', property: a })
  })

  it('is add mode for `new`, even when the client has properties', () => {
    expect(resolveSelection('new', [a, b])).toEqual({ mode: 'add' })
  })

  it('is empty when the client has no properties', () => {
    expect(resolveSelection(null, [])).toEqual({ mode: 'empty' })
  })
})
