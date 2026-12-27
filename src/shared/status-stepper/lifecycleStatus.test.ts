import { describe, expect, it } from 'vitest'
import {
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'
import {
  BOOKED_CLEANING_STATUS_ID,
  CANCELLED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
  buildJobLifecycleSteps,
  pickActiveInvoice,
  type CleaningJobUpdateRecord,
  type InvoiceUpdateRecord,
} from '@/shared/status-stepper/lifecycleStatus'

function jobUpdate(jobId: string, newStatusId: string, createdAt: string): CleaningJobUpdateRecord {
  return {
    id: `${jobId}-${newStatusId}-${createdAt}`,
    cleaning_job_id: jobId,
    old_status_id: null,
    new_status_id: newStatusId,
    changed_by: 'u1',
    created_at: createdAt,
  }
}

function invUpdate(invoiceId: string, newStatusId: string, createdAt: string): InvoiceUpdateRecord {
  return {
    id: `${invoiceId}-${newStatusId}-${createdAt}`,
    invoice_id: invoiceId,
    old_status_id: null,
    new_status_id: newStatusId,
    changed_by: 'u1',
    created_at: createdAt,
  }
}

describe('buildJobLifecycleSteps', () => {
  it('marks Booked..Done from cleaning_job_updates and waits at Done for Draft invoices', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }],
      jobUpdates: [
        jobUpdate('j1', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z'),
        jobUpdate('j1', CONFIRMED_CLEANING_STATUS_ID, '2026-12-02T16:00:00Z'),
        jobUpdate('j1', IN_PROGRESS_CLEANING_STATUS_ID, '2026-12-05T16:00:00Z'),
        jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-05T20:00:00Z'),
      ],
      invoice: { id: 'i1', status_id: DRAFT_STATUS_ID },
      timeZone: 'America/Edmonton',
    })

    expect(result.current).toBe(3)
    expect(result.steps).toEqual([
      { key: 'booked', title: 'Booked', status: 'finish', dateText: 'Dec 1, 2026' },
      { key: 'confirmed', title: 'Confirmed', status: 'finish', dateText: 'Dec 2, 2026' },
      { key: 'in_progress', title: 'In Progress', status: 'finish', dateText: 'Dec 5, 2026' },
      { key: 'done', title: 'Done', status: 'process', dateText: 'Dec 5, 2026' },
      { key: 'awaiting_payment', title: 'Awaiting Payment', status: 'wait', dateText: undefined },
      { key: 'fully_paid', title: 'Fully Paid', status: 'wait', dateText: undefined },
    ])
  })

  it('hides undone future dates when a job moves backwards', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: CONFIRMED_CLEANING_STATUS_ID }],
      jobUpdates: [
        jobUpdate('j1', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z'),
        jobUpdate('j1', CONFIRMED_CLEANING_STATUS_ID, '2026-12-02T16:00:00Z'),
        jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-03T16:00:00Z'),
        jobUpdate('j1', CONFIRMED_CLEANING_STATUS_ID, '2026-12-04T16:00:00Z'),
      ],
      timeZone: 'UTC',
    })

    expect(result.current).toBe(1)
    expect(result.steps[1]).toEqual({
      key: 'confirmed',
      title: 'Confirmed',
      status: 'process',
      dateText: 'Dec 4, 2026',
    })
    expect(result.steps[3]).toEqual({
      key: 'done',
      title: 'Done',
      status: 'wait',
      dateText: undefined,
    })
  })

  it('shows Awaiting Payment as process with Sent transition date from invoices_updates', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }],
      jobUpdates: [jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-05T20:00:00Z')],
      invoice: { id: 'i1', status_id: SENT_STATUS_ID },
      invoiceUpdates: [invUpdate('i1', SENT_STATUS_ID, '2026-12-06T18:00:00Z')],
      timeZone: 'America/Edmonton',
    })

    expect(result.current).toBe(4)
    expect(result.steps).toHaveLength(6)
    expect(result.steps[4]).toEqual({
      key: 'awaiting_payment',
      title: 'Awaiting Payment',
      status: 'process',
      dateText: 'Dec 6, 2026',
    })
    expect(result.steps[5]).toEqual({
      key: 'fully_paid',
      title: 'Fully Paid',
      status: 'wait',
      dateText: undefined,
    })
  })

  it('inserts Partially Paid between Awaiting Payment and Fully Paid when Partially Paid', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }],
      jobUpdates: [jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-05T20:00:00Z')],
      invoice: { id: 'i1', status_id: PARTIALLY_PAID_STATUS_ID, paid_amount: 50, total: 100 },
      invoiceUpdates: [
        invUpdate('i1', SENT_STATUS_ID, '2026-12-06T18:00:00Z'),
        invUpdate('i1', PARTIALLY_PAID_STATUS_ID, '2026-12-07T18:00:00Z'),
      ],
      timeZone: 'America/Edmonton',
    })

    expect(result.current).toBe(5)
    expect(result.steps[4]).toEqual({
      key: 'awaiting_payment',
      title: 'Awaiting Payment',
      status: 'finish',
      dateText: 'Dec 6, 2026',
    })
    expect(result.steps[5]).toEqual({
      key: 'partially_paid',
      title: 'Partially Paid',
      status: 'process',
      dateText: 'Dec 7, 2026',
    })
    expect(result.steps[6]).toEqual({
      key: 'fully_paid',
      title: 'Fully Paid',
      status: 'wait',
      dateText: undefined,
    })
  })

  it('keeps Partially Paid step when a Partially Paid invoice settles to Paid', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }],
      jobUpdates: [jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-05T20:00:00Z')],
      invoice: { id: 'i1', status_id: PAID_STATUS_ID, paid_on: '2026-12-10' },
      invoiceUpdates: [
        invUpdate('i1', SENT_STATUS_ID, '2026-12-06T18:00:00Z'),
        invUpdate('i1', PARTIALLY_PAID_STATUS_ID, '2026-12-07T18:00:00Z'),
        invUpdate('i1', PAID_STATUS_ID, '2026-12-10T18:00:00Z'),
      ],
      timeZone: 'America/Edmonton',
    })

    expect(result.current).toBe(6)
    expect(result.steps.every((step) => step.status === 'finish')).toBe(true)
    expect(result.steps[5]?.dateText).toBe('Dec 7, 2026')
    expect(result.steps[6]?.dateText).toBe('Dec 10, 2026')
  })

  it('omits Partially Paid and falls back to paid_on when Sent went straight to Paid', () => {
    const result = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }],
      jobUpdates: [jobUpdate('j1', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z')],
      invoice: { id: 'i1', status_id: PAID_STATUS_ID, paid_on: '2026-12-08' },
      invoiceUpdates: [invUpdate('i1', SENT_STATUS_ID, '2026-12-06T18:00:00Z')],
      timeZone: 'America/Edmonton',
    })

    expect(result.current).toBe(5)
    expect(result.steps).toHaveLength(6)
    expect(result.steps[4]?.dateText).toBe('Dec 6, 2026')
    expect(result.steps[5]?.dateText).toBe('Dec 8, 2026')
  })

  it('aggregates multiple linked jobs using the latest transition date per milestone', () => {
    const result = buildJobLifecycleSteps({
      jobs: [
        { id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID },
        { id: 'j2', cleaning_status_id: DONE_CLEANING_STATUS_ID },
      ],
      jobUpdates: [
        jobUpdate('j1', DONE_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z'),
        jobUpdate('j2', DONE_CLEANING_STATUS_ID, '2026-12-10T16:00:00Z'),
      ],
      invoice: { id: 'i1', status_id: SENT_STATUS_ID },
      invoiceUpdates: [invUpdate('i1', SENT_STATUS_ID, '2026-12-13T16:00:00Z')],
      timeZone: 'UTC',
    })

    expect(result.steps[3]?.dateText).toBe('Dec 10, 2026')
    expect(result.steps[4]?.dateText).toBe('Dec 13, 2026')
  })

  it('handles invoices with 0 linked jobs across Draft, Paid, and Void', () => {
    const draft = buildJobLifecycleSteps({
      jobs: [],
      jobUpdates: [],
      invoice: { id: 'i1', status_id: DRAFT_STATUS_ID },
      timeZone: 'UTC',
    })
    expect(draft.current).toBe(-1)
    expect(draft.steps.every((s) => s.status === 'wait')).toBe(true)

    const voided = buildJobLifecycleSteps({
      jobs: [],
      jobUpdates: [],
      invoice: { id: 'i1', status_id: VOID_STATUS_ID },
      invoiceUpdates: [invUpdate('i1', SENT_STATUS_ID, '2026-11-17T16:00:00Z')],
      timeZone: 'UTC',
    })
    expect(voided.steps[4]).toEqual({
      key: 'awaiting_payment',
      title: 'Awaiting Payment',
      status: 'error',
      dateText: 'Nov 17, 2026 (Voided)',
    })
  })

  it('shows completed cleaning steps up to cancellation and Cancelled error step', () => {
    const fromBooked = buildJobLifecycleSteps({
      jobs: [{ id: 'j1', cleaning_status_id: CANCELLED_CLEANING_STATUS_ID }],
      jobUpdates: [
        jobUpdate('j1', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z'),
        {
          id: 'j1-cancel',
          cleaning_job_id: 'j1',
          old_status_id: BOOKED_CLEANING_STATUS_ID,
          new_status_id: CANCELLED_CLEANING_STATUS_ID,
          changed_by: 'u1',
          created_at: '2026-12-02T16:00:00Z',
        },
      ],
      timeZone: 'UTC',
    })
    expect(fromBooked.current).toBe(1)
    expect(fromBooked.steps).toEqual([
      { key: 'booked', title: 'Booked', status: 'finish', dateText: 'Dec 1, 2026' },
      { key: 'cancelled', title: 'Cancelled', status: 'error', dateText: 'Dec 2, 2026' },
    ])

    const fromInProgress = buildJobLifecycleSteps({
      jobs: [{ id: 'j2', cleaning_status_id: CANCELLED_CLEANING_STATUS_ID }],
      jobUpdates: [
        jobUpdate('j2', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z'),
        jobUpdate('j2', CONFIRMED_CLEANING_STATUS_ID, '2026-12-02T16:00:00Z'),
        jobUpdate('j2', IN_PROGRESS_CLEANING_STATUS_ID, '2026-12-03T16:00:00Z'),
        {
          id: 'j2-cancel',
          cleaning_job_id: 'j2',
          old_status_id: IN_PROGRESS_CLEANING_STATUS_ID,
          new_status_id: CANCELLED_CLEANING_STATUS_ID,
          changed_by: 'u1',
          created_at: '2026-12-04T16:00:00Z',
        },
      ],
      timeZone: 'UTC',
    })
    expect(fromInProgress.current).toBe(3)
    expect(fromInProgress.steps).toEqual([
      { key: 'booked', title: 'Booked', status: 'finish', dateText: 'Dec 1, 2026' },
      { key: 'confirmed', title: 'Confirmed', status: 'finish', dateText: 'Dec 2, 2026' },
      { key: 'in_progress', title: 'In Progress', status: 'finish', dateText: 'Dec 3, 2026' },
      { key: 'cancelled', title: 'Cancelled', status: 'error', dateText: 'Dec 4, 2026' },
    ])

    const activeJob = buildJobLifecycleSteps({
      jobs: [{ id: 'j3', cleaning_status_id: BOOKED_CLEANING_STATUS_ID }],
      jobUpdates: [jobUpdate('j3', BOOKED_CLEANING_STATUS_ID, '2026-12-01T16:00:00Z')],
      timeZone: 'UTC',
    })
    expect(activeJob.steps.some((step) => step.key === 'cancelled')).toBe(false)
  })
})

describe('pickActiveInvoice', () => {
  it('prefers Paid > Partially Paid > Sent > Draft and ignores Void', () => {
    expect(
      pickActiveInvoice([
        { id: '1', status_id: VOID_STATUS_ID, invoice_date: '2026-12-20' },
        { id: '2', status_id: DRAFT_STATUS_ID, invoice_date: '2026-12-19' },
        { id: '3', status_id: SENT_STATUS_ID, invoice_date: '2026-12-10' },
        { id: '4', status_id: PARTIALLY_PAID_STATUS_ID, invoice_date: '2026-12-09' },
      ])?.id,
    ).toBe('4')

    expect(
      pickActiveInvoice([
        { id: '1', status_id: PARTIALLY_PAID_STATUS_ID, invoice_date: '2026-12-20' },
        { id: '2', status_id: PAID_STATUS_ID, invoice_date: '2026-12-10' },
      ])?.id,
    ).toBe('2')
  })
})
