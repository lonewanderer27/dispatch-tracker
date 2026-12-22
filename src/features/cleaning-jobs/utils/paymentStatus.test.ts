import { describe, expect, it } from 'vitest'
import { formatJobPaymentStatus } from '@/features/cleaning-jobs/utils/paymentStatus'

const base = {
  payment_percent: null,
  payment_invoice_number: null,
  payment_invoice_total: null,
  payment_paid_amount: null,
}

describe('formatJobPaymentStatus', () => {
  it('formats no_invoice', () => {
    expect(formatJobPaymentStatus({ ...base, payment_status: 'no_invoice' })).toEqual({
      label: 'No Invoice',
      motif: 'default',
      tooltip: null,
    })
  })

  it('formats draft with invoice tooltip', () => {
    expect(
      formatJobPaymentStatus({
        ...base,
        payment_status: 'draft',
        payment_invoice_number: 'TT-20261201-01',
        payment_invoice_total: 200,
        payment_paid_amount: 0,
      }),
    ).toEqual({
      label: 'Draft Invoice',
      motif: 'gold',
      tooltip: 'TT-20261201-01 · $200.00',
    })
  })

  it('formats awaiting_payment', () => {
    expect(
      formatJobPaymentStatus({
        ...base,
        payment_status: 'awaiting_payment',
        payment_percent: 0,
        payment_invoice_number: 'TT-20261201-02',
        payment_invoice_total: 150,
        payment_paid_amount: 0,
      }),
    ).toEqual({
      label: 'Awaiting Payment',
      motif: 'blue',
      tooltip: 'TT-20261201-02 · $150.00',
    })
  })

  it('formats partial downpayment with paid/total tooltip', () => {
    expect(
      formatJobPaymentStatus({
        ...base,
        payment_status: 'partial',
        payment_percent: 40,
        payment_invoice_number: 'TT-20261201-03',
        payment_invoice_total: 200,
        payment_paid_amount: 80,
      }),
    ).toEqual({
      label: '40% Downpayment',
      motif: 'orange',
      tooltip: 'TT-20261201-03 · $80.00 / $200.00 paid',
    })
  })

  it('formats paid', () => {
    expect(
      formatJobPaymentStatus({
        ...base,
        payment_status: 'paid',
        payment_percent: 100,
        payment_invoice_number: 'TT-20261201-04',
        payment_invoice_total: 200,
        payment_paid_amount: 200,
      }),
    ).toEqual({
      label: 'Fully Paid',
      motif: 'green',
      tooltip: 'TT-20261201-04 · $200.00',
    })
  })
})
