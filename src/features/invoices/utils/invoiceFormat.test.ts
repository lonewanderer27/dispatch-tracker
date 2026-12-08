import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import {
  formatCad,
  formatInvoiceDate,
  isAfterToday,
  toIsoDate,
} from '@/features/invoices/utils/invoiceFormat'

describe('invoiceFormat', () => {
  it('writes an amount in Canadian dollars', () => {
    expect(formatCad(1234.5)).toBe('$1,234.50')
    expect(formatCad(0)).toBe('$0.00')
  })

  it('writes a plain date without shifting it by a time zone', () => {
    expect(formatInvoiceDate('2026-12-01')).toBe('Dec 1, 2026')
    expect(formatInvoiceDate(null)).toBe('-')
  })

  it('turns a picked day into YYYY-MM-DD', () => {
    expect(toIsoDate(dayjs('2026-03-08T23:30:00'))).toBe('2026-03-08')
  })

  it('says whether a day is after today', () => {
    expect(isAfterToday(dayjs())).toBe(false)
    expect(isAfterToday(dayjs().subtract(1, 'day'))).toBe(false)
    expect(isAfterToday(dayjs().add(1, 'day'))).toBe(true)
  })
})
