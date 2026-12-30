import { describe, expect, it } from 'vitest'
import { invoiceCreateUrl } from '@/features/cleaning-jobs/utils/invoiceCreateUrl'
import type { CleaningJobListRow } from '@/types/db'

const JOB = 'e3000000-0000-0000-0000-000000000001'
const COMPANY = 'b0000000-0000-0000-0000-000000000001'
const CLIENT = 'e1000000-0000-0000-0000-000000000004'

function job(overrides: Partial<CleaningJobListRow> = {}): CleaningJobListRow {
  return {
    id: JOB,
    schedule: '2026-12-01T09:00:00+00:00',
    total_rate: 150,
    pets: '',
    description: '6 hr deep clean: oven',
    status_id: '10000000-0000-0000-0000-000000000004',
    company_id: COMPANY,
    status_name: 'Done',
    client_id: CLIENT,
    client_name: 'Xavier Ashby',
    company_name: 'The Tidy Team',
    company_color: 'geekblue',
    status_color: 'green',
    address: '',
    contact_no: null,
    whatsapp: null,
    messenger_link: null,
    cleaners: [],
    cleaning_types: [
      { id: 'ct-deep', name: 'Deep', color: 'purple' },
      { id: 'ct-move', name: 'Move-Out', color: 'orange' },
    ],
    feedbacks: [],
    avg_rating: null,
    recurring_type_id: null,
    recurring_type_name: null,
    recurring_type_color: null,
    payment_status: 'no_invoice',
    payment_percent: null,
    payment_invoice_id: null,
    payment_invoice_number: null,
    payment_invoice_total: null,
    payment_paid_amount: null,
    cancellation_reason: null,
    rescheduled_to_job_id: null,
    hours: 4,
    effective_hours: 4,
    extension_count: 0,
    total_count: 1,
    ...overrides,
  }
}

describe('invoiceCreateUrl', () => {
  it('prefills the issuer, client, line description, total_rate, hours, service date, customer name and job id', () => {
    expect(invoiceCreateUrl(job(), { timeZone: 'UTC' })).toBe(
      `/invoices/create?issuer=${COMPANY}&client=${CLIENT}` +
        `&description=6+hr+deep+clean%3A+oven&amount=150&hours=4&serviceDate=2026-12-01&customerName=Xavier+Ashby&jobs=${JOB}`,
    )
  })

  it('names the cleaning types when the job has no notes', () => {
    expect(invoiceCreateUrl(job({ description: '' }))).toContain('description=Deep%2C+Move-Out')
  })
})
