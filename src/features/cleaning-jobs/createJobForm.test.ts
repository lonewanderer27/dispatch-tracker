import { describe, expect, it } from 'vitest'
import {
  contactLabel,
  dependentFieldsToClear,
  propertyLabel,
} from '@/features/cleaning-jobs/createJobForm'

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

describe('dependentFieldsToClear', () => {
  it('clears client, contact and property when the company changes', () => {
    expect(dependentFieldsToClear({ company_id: 'co1' })).toEqual({
      client_id: undefined,
      contact_id: undefined,
      property_id: undefined,
    })
    expect(Object.keys(dependentFieldsToClear({ company_id: 'co1' })).sort()).toEqual([
      'client_id',
      'contact_id',
      'property_id',
    ])
  })

  it('clears contact and property, not the client, when the client changes', () => {
    expect(Object.keys(dependentFieldsToClear({ client_id: 'c1' })).sort()).toEqual([
      'contact_id',
      'property_id',
    ])
  })

  it('clears nothing for any other field', () => {
    expect(dependentFieldsToClear({ rate: 10 })).toEqual({})
    expect(dependentFieldsToClear({ contact_id: 'k1' })).toEqual({})
  })
})
