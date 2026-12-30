import { describe, expect, it } from 'vitest'
import {
  contactLabel,
  contactName,
  contactSummary,
  dependentFieldsToClear,
  newPropertyAddress,
  newPropertyMapUrl,
  propertyLabel,
  splitClientSearch,
} from '@/features/cleaning-jobs/utils/createJobForm'

describe('contactLabel', () => {
  it('joins the name and the phone number', () => {
    expect(
      contactLabel({ first_name: 'Xavier', last_name: 'Ashby', contact_no: '780-555-0100' }),
    ).toBe('Xavier Ashby · 780-555-0100')
  })

  it('shows only the name when the phone number is blank', () => {
    expect(contactLabel({ first_name: 'Xavier', last_name: 'Ashby', contact_no: ' ' })).toBe(
      'Xavier Ashby',
    )
  })

  it('shows only the first name and the number when there is no last name', () => {
    expect(
      contactLabel({ first_name: 'Xavier', last_name: null, contact_no: '780-555-0100' }),
    ).toBe('Xavier · 780-555-0100')
  })

  it('shows only the first name when the last name and number are missing', () => {
    expect(contactLabel({ first_name: 'Xavier', last_name: null, contact_no: null })).toBe('Xavier')
  })
})

describe('contactName', () => {
  it('joins the first and last name', () => {
    expect(contactName({ first_name: 'Xavier', last_name: 'Ashby' })).toBe('Xavier Ashby')
  })

  it('skips a missing or blank last name', () => {
    expect(contactName({ first_name: 'Xavier', last_name: null })).toBe('Xavier')
    expect(contactName({ first_name: 'Xavier', last_name: '  ' })).toBe('Xavier')
  })
})

describe('contactSummary', () => {
  it('puts the number in brackets', () => {
    expect(
      contactSummary({ first_name: 'Ada', last_name: 'Lovelace', contact_no: '555-0100' }),
    ).toBe('Ada Lovelace (555-0100)')
  })

  it('shows only the name when the number is missing or blank', () => {
    expect(contactSummary({ first_name: 'Ada', last_name: null, contact_no: null })).toBe('Ada')
    expect(contactSummary({ first_name: 'Ada', last_name: 'Lovelace', contact_no: ' ' })).toBe(
      'Ada Lovelace',
    )
  })
})

describe('propertyLabel', () => {
  it('joins the address parts', () => {
    expect(
      propertyLabel({
        address_line_1: '12 Maple Ridge Crescent',
        address_line_2: 'Unit 4',
        city: 'Edmonton',
        province_state: 'AB',
      }),
    ).toBe('12 Maple Ridge Crescent, Unit 4, Edmonton, AB')
  })

  it('skips a missing or blank second line', () => {
    expect(
      propertyLabel({
        address_line_1: '1 Main St',
        address_line_2: null,
        city: 'Calgary',
        province_state: 'AB',
      }),
    ).toBe('1 Main St, Calgary, AB')
    expect(
      propertyLabel({
        address_line_1: '1 Main St',
        address_line_2: '  ',
        city: 'Calgary',
        province_state: 'AB',
      }),
    ).toBe('1 Main St, Calgary, AB')
  })
})

describe('splitClientSearch', () => {
  it('splits at the first space', () => {
    expect(splitClientSearch('  Nia  Fox Jr ')).toEqual({ first_name: 'Nia', last_name: 'Fox Jr' })
  })

  it('leaves the last name empty for a single word', () => {
    expect(splitClientSearch('Acme')).toEqual({ first_name: 'Acme', last_name: '' })
  })
})

describe('newPropertyAddress', () => {
  it('joins the parts in database order and skips blank ones', () => {
    expect(
      newPropertyAddress({
        address_line_1: '1 Main St',
        address_line_2: ' ',
        city: 'Edmonton',
        province_state: 'AB',
        postal_code: 'T5J 0N3',
        country_code: 'CA',
      }),
    ).toBe('1 Main St, Edmonton, AB, T5J 0N3, CA')
  })

  it('is empty when nothing is typed', () => {
    expect(newPropertyAddress(undefined)).toBe('')
    expect(newPropertyAddress({})).toBe('')
  })
})

describe('newPropertyMapUrl', () => {
  const complete = {
    address_line_1: '1 Main St',
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0N3',
    country_code: 'CA',
  }

  it('builds a Google Maps link once the address is complete', () => {
    expect(newPropertyMapUrl(complete)).toBe(
      'https://www.google.com/maps/search/?api=1&query=1%20Main%20St%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
    )
  })

  it('is null while any required address part is missing or blank', () => {
    expect(newPropertyMapUrl(undefined)).toBeNull()
    expect(newPropertyMapUrl({ ...complete, address_line_1: '' })).toBeNull()
    expect(newPropertyMapUrl({ ...complete, city: '  ' })).toBeNull()
    expect(newPropertyMapUrl({ ...complete, province_state: undefined })).toBeNull()
    expect(newPropertyMapUrl({ ...complete, postal_code: undefined })).toBeNull()
    expect(newPropertyMapUrl({ ...complete, country_code: '' })).toBeNull()
  })

  it('does not need the second line', () => {
    expect(newPropertyMapUrl({ ...complete, address_line_2: undefined })).not.toBeNull()
  })
})

describe('dependentFieldsToClear', () => {
  it('clears client, contact, property, assigned cleaners and any typed-in contact or property when the company changes', () => {
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' }, {})).sort()).toEqual([
      'cleaner_ids',
      'client_id',
      'contact_id',
      'new_contact',
      'new_property',
      'property_id',
    ])
  })

  it('also clears a typed-in new contact and property when the company changes under an existing client', () => {
    const current = { client_id: 'c1', new_contact: { first_name: 'Pat' }, new_property: {} }
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' }, current)).sort()).toEqual([
      'cleaner_ids',
      'client_id',
      'contact_id',
      'new_contact',
      'new_property',
      'property_id',
    ])
  })

  it('keeps the typed-in new client when the company changes in new-client mode', () => {
    const current = { new_client: { first_name: 'Acme' }, new_contact: { contact_no: '1' } }
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' }, current)).sort()).toEqual([
      'cleaner_ids',
      'client_id',
      'contact_id',
      'property_id',
    ])
  })

  it('clears contact, property and any new-client input when an existing client is picked', () => {
    expect(Object.keys(dependentFieldsToClear({ client_id: 'c1' }, {})).sort()).toEqual([
      'contact_id',
      'new_client',
      'new_contact',
      'new_property',
      'property_id',
    ])
  })

  it('keeps the typed-in new client while the name is being typed', () => {
    expect(dependentFieldsToClear({ new_client: { first_name: 'Acme' } }, {})).toEqual({})
  })

  it('clears effective dates when recurring_type_id is cleared and leaves them alone otherwise', () => {
    expect(dependentFieldsToClear({ recurring_type_id: undefined }, {})).toEqual({
      effective_from: undefined,
      effective_to: undefined,
    })
    expect(dependentFieldsToClear({ recurring_type_id: null }, {})).toEqual({
      effective_from: undefined,
      effective_to: undefined,
    })
    expect(dependentFieldsToClear({ recurring_type_id: 'rt-w' }, {})).toEqual({})
  })

  it('clears nothing for any other field', () => {
    expect(dependentFieldsToClear({ total_rate: 10 }, {})).toEqual({})
    expect(dependentFieldsToClear({ contact_id: 'k1' }, {})).toEqual({})
  })
})
