import { describe, expect, it } from 'vitest'
import {
  buildInvoicePrefillParams,
  parseInvoicePrefill,
} from '@/shared/invoice-prefill/invoicePrefill'

const ISSUER = 'b0000000-0000-0000-0000-000000000001'
const CLIENT = 'e1000000-0000-0000-0000-000000000004'

describe('buildInvoicePrefillParams', () => {
  it('writes every value as its own param', () => {
    const params = buildInvoicePrefillParams({
      issuerId: ISSUER,
      clientId: CLIENT,
      description: '6 hr deep clean: oven',
      amount: 150,
    })
    expect(params.toString()).toBe(
      `issuer=${ISSUER}&client=${CLIENT}&description=6+hr+deep+clean%3A+oven&amount=150`,
    )
  })

  it('leaves out empty and invalid values', () => {
    expect(
      buildInvoicePrefillParams({ issuerId: 'nope', clientId: '', description: '   ' }).toString(),
    ).toBe('')
    expect(buildInvoicePrefillParams({ amount: -1 }).toString()).toBe('')
  })
})

describe('parseInvoicePrefill', () => {
  it('reads a prefill back', () => {
    const params = new URLSearchParams(
      `issuer=${ISSUER}&client=${CLIENT}&description=Deep+clean&amount=150.5`,
    )
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: ISSUER,
      clientId: CLIENT,
      description: 'Deep clean',
      amount: 150.5,
    })
  })

  it('ignores bad values instead of failing', () => {
    const params = new URLSearchParams('issuer=nope&client=&description=%20%20&amount=abc')
    expect(parseInvoicePrefill(params)).toEqual({
      issuerId: undefined,
      clientId: undefined,
      description: undefined,
      amount: undefined,
    })
  })

  it('accepts zero and a missing amount stays undefined', () => {
    expect(parseInvoicePrefill(new URLSearchParams('amount=0')).amount).toBe(0)
    expect(parseInvoicePrefill(new URLSearchParams()).amount).toBeUndefined()
  })

  it('trims a description and drops one that is only spaces', () => {
    expect(parseInvoicePrefill(new URLSearchParams('description=+Deep+clean+')).description).toBe(
      'Deep clean',
    )
    expect(parseInvoicePrefill(new URLSearchParams('description=+++')).description).toBeUndefined()
  })
})
