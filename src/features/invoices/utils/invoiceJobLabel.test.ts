import { describe, expect, it } from 'vitest'
import { formatJobDate, invoiceJobLabel } from '@/features/invoices/utils/invoiceJobLabel'

const JOB = { id: 'j1', schedule: '2026-12-01T03:00:00+00:00', client_name: 'Parker Thornbury' }

describe('formatJobDate', () => {
  it('shows the day of the job in the given time zone', () => {
    expect(formatJobDate(JOB.schedule, 'UTC')).toBe('Dec 1, 2026')
    expect(formatJobDate(JOB.schedule, 'America/Edmonton')).toBe('Nov 30, 2026')
  })
})

describe('invoiceJobLabel', () => {
  it('is the day alone, or the day and the client', () => {
    expect(invoiceJobLabel(JOB, 'UTC', false)).toBe('Dec 1, 2026')
    expect(invoiceJobLabel(JOB, 'UTC', true)).toBe('Dec 1, 2026 — Parker Thornbury')
  })
})
