import { describe, expect, it } from 'vitest'
import { hasPropertyChanges, propertyAddress, propertyMapUrl } from '@/shared/property/propertyForm'

const complete = {
  address_line_1: '1 Main St',
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0N3',
  country_code: 'CA',
}

describe('propertyAddress', () => {
  it('joins the parts in database order and skips blank ones', () => {
    expect(propertyAddress({ ...complete, address_line_2: ' ' })).toBe(
      '1 Main St, Edmonton, AB, T5J 0N3, CA',
    )
  })

  it('is empty when nothing is typed', () => {
    expect(propertyAddress(undefined)).toBe('')
    expect(propertyAddress({})).toBe('')
  })
})

describe('propertyMapUrl', () => {
  it('builds a Google Maps link once the address is complete', () => {
    expect(propertyMapUrl(complete)).toBe(
      'https://www.google.com/maps/search/?api=1&query=1%20Main%20St%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
    )
  })

  it('is null while a required address part is missing or blank', () => {
    expect(propertyMapUrl(undefined)).toBeNull()
    expect(propertyMapUrl({ ...complete, city: '  ' })).toBeNull()
    expect(propertyMapUrl({ ...complete, country_code: undefined })).toBeNull()
  })
})

describe('hasPropertyChanges', () => {
  const saved = { ...complete, sqft: 1200, address_line_2: undefined }

  it('is false before the form has values and when nothing differs', () => {
    expect(hasPropertyChanges(saved, undefined)).toBe(false)
    expect(hasPropertyChanges(saved, { ...saved })).toBe(false)
  })

  it('treats a missing value and an empty one as the same', () => {
    expect(hasPropertyChanges(saved, { ...saved, address_line_2: '' })).toBe(false)
  })

  it('is true when any field differs', () => {
    expect(hasPropertyChanges(saved, { ...saved, city: 'Calgary' })).toBe(true)
    expect(hasPropertyChanges(saved, { ...saved, sqft: undefined })).toBe(true)
  })
})
