import { describe, expect, it } from 'vitest'
import { billingAddressSummary } from '@/shared/company/billingAddress'
import type { CompanyBillingDetails } from '@/types/db'

const EMPTY: CompanyBillingDetails = {
  company_id: 'c1',
  name: null,
  invoice_email: null,
  gst_percent: null,
  address_line_1: null,
  address_line_2: null,
  city: null,
  province_state: null,
  postal_code: null,
  country_code: null,
}

describe('billingAddressSummary', () => {
  it('joins every part of a full address on one line', () => {
    expect(
      billingAddressSummary({
        ...EMPTY,
        address_line_1: '100 Sample Avenue NW',
        address_line_2: 'Suite 200',
        city: 'Edmonton',
        province_state: 'AB',
        postal_code: 'T5J 0A1',
        country_code: 'CA',
      }),
    ).toBe('100 Sample Avenue NW, Suite 200, Edmonton, AB T5J 0A1, CA')
  })

  it('leaves out the parts that are not set', () => {
    expect(
      billingAddressSummary({
        ...EMPTY,
        address_line_1: '25 Example Street',
        city: 'Calgary',
        province_state: 'AB',
        postal_code: 'T2P 0B2',
        country_code: 'CA',
      }),
    ).toBe('25 Example Street, Calgary, AB T2P 0B2, CA')
  })

  it('keeps the province without a postal code', () => {
    expect(billingAddressSummary({ ...EMPTY, province_state: 'AB', city: 'Calgary' })).toBe(
      'Calgary, AB',
    )
  })

  it('ignores blank parts', () => {
    expect(billingAddressSummary({ ...EMPTY, address_line_1: '   ', city: 'Edmonton' })).toBe(
      'Edmonton',
    )
  })

  it.each([null, undefined])('returns null when there are no details (%j)', (details) => {
    expect(billingAddressSummary(details)).toBeNull()
  })

  it('returns null when no address part is set', () => {
    expect(billingAddressSummary(EMPTY)).toBeNull()
  })
})
