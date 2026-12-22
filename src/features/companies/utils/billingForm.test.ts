import { describe, expect, it } from 'vitest'
import { toBillingInput } from '@/features/companies/utils/billingForm'

const EMPTY = {
  name: null,
  invoice_email: null,
  address_line_1: null,
  address_line_2: null,
  city: null,
  province_state: null,
  postal_code: null,
  country_code: null,
  gst_percent: null,
}

describe('toBillingInput', () => {
  it('trims text and turns a blank field into null', () => {
    expect(
      toBillingInput({
        name: '  The Tidy Team Cleaning Inc.  ',
        invoice_email: '  accounts@tidyteam.example  ',
        city: '   ',
        address_line_2: '',
      }),
    ).toEqual({
      ...EMPTY,
      name: 'The Tidy Team Cleaning Inc.',
      invoice_email: 'accounts@tidyteam.example',
    })
  })

  it('gives every column, null when the form has no value for it', () => {
    expect(toBillingInput({ city: 'Edmonton' })).toEqual({ ...EMPTY, city: 'Edmonton' })
    expect(toBillingInput(undefined)).toEqual(EMPTY)
  })

  it('reads the GST rate as a number, and null when it is cleared', () => {
    expect(toBillingInput({ gst_percent: '7.5' }).gst_percent).toBe(7.5)
    expect(toBillingInput({ gst_percent: 10 }).gst_percent).toBe(10)
    expect(toBillingInput({ gst_percent: null }).gst_percent).toBeNull()
    expect(toBillingInput({ gst_percent: '' }).gst_percent).toBeNull()
  })
})
