import { describe, expect, it } from 'vitest'
import {
  INVOICE_STATUSES,
  invoiceStatus,
  PAID_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'

describe('invoiceStatus', () => {
  it('lists Draft, Sent, Partially Paid, Paid and Void in life-cycle order', () => {
    expect(INVOICE_STATUSES.map((status) => status.name)).toEqual([
      'Draft',
      'Sent',
      'Partially Paid',
      'Paid',
      'Void',
    ])
  })

  it('finds a status by id, with Paid green', () => {
    expect(invoiceStatus(PAID_STATUS_ID)).toEqual({
      id: PAID_STATUS_ID,
      name: 'Paid',
      motif: 'green',
    })
    expect(invoiceStatus(VOID_STATUS_ID)?.name).toBe('Void')
  })

  it('gives undefined for an unknown or missing id', () => {
    expect(invoiceStatus('nope')).toBeUndefined()
    expect(invoiceStatus(null)).toBeUndefined()
  })
})
