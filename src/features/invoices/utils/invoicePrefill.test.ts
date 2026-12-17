import { describe, expect, it } from 'vitest'
import { DEFAULT_INVOICE_TERMS } from '@/features/invoices/utils/invoiceForm'
import { invoicePrefillValues } from '@/features/invoices/utils/invoicePrefill'

const ISSUER = 'b0000000-0000-0000-0000-000000000001'
const CLIENT = 'e1000000-0000-0000-0000-000000000004'

describe('invoicePrefillValues', () => {
  it('fills the issuer, the client, cleaning job ids, and lines from the prefill', () => {
    const values = invoicePrefillValues({
      issuerId: ISSUER,
      clientId: CLIENT,
      lines: [
        { description: 'Deep clean', amount: 150 },
        { description: 'Oven clean', amount: 50 },
      ],
      cleaningJobIds: ['j1', 'j2'],
    })
    expect(values).toMatchObject({
      issued_by_company_id: ISSUER,
      bill_to_kind: 'client',
      client_id: CLIENT,
      cleaning_job_ids: ['j1', 'j2'],
      lines: [
        { description: 'Deep clean', quantity: 1, unit_price: 150 },
        { description: 'Oven clean', quantity: 1, unit_price: 50 },
      ],
    })
    expect(values.invoice_date).toBeDefined()
  })

  it('keeps the new invoice defaults when there is no prefill', () => {
    const values = invoicePrefillValues({})
    expect(values.issued_by_company_id).toBeUndefined()
    expect(values.client_id).toBeUndefined()
    expect(values.terms_and_conditions).toBe(DEFAULT_INVOICE_TERMS)
    expect(values.lines).toEqual([{ description: '', quantity: 1, unit_price: null }])
  })

  it('keeps the empty line when the prefill has only whitespace and no amount', () => {
    expect(invoicePrefillValues({ description: '  ' }).lines).toEqual([
      { description: '', quantity: 1, unit_price: null },
    ])
  })

  it('keeps a zero rate instead of dropping the line', () => {
    expect(invoicePrefillValues({ amount: 0 }).lines).toEqual([
      { description: '', quantity: 1, unit_price: 0 },
    ])
  })
})
