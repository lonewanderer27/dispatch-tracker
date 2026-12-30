import { describe, expect, it } from 'vitest'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import {
  resolvePostDoneSteps,
  type PostDoneJobContext,
} from '@/shared/post-done-checks/postDoneTypes'

function makeJob(overrides: Partial<PostDoneJobContext> = {}): PostDoneJobContext {
  return {
    id: 'j1',
    company_id: 'co1',
    client_id: 'c1',
    client_name: 'Ada Lovelace',
    address: '12 Maple Ridge',
    description: 'Deep clean',
    total_rate: 150,
    schedule: '2026-01-10T09:00:00Z',
    cleaning_types: [{ name: 'Deep' }],
    recurring: null,
    ...overrides,
  }
}

const RECURRING = {
  id: 'r1',
  cleaning_job_id: 'j1',
  recurring_type_id: 'rt-w',
  effective_period: null,
  next_cleaning_job_id: null,
  recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
  cleaning_jobs: { id: 'j1', schedule: '2026-01-10T09:00:00Z', clients: { name: 'Ada Lovelace' } },
}

const DRAFT_INVOICE: ExistingJobInvoice = {
  id: 'inv-1',
  invoice_number: 'TT-20260110-01',
  invoice_date: '2026-01-10',
  due_date: null,
  bill_to_name: 'Ada Lovelace',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 150,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
  cleaning_job_ids: ['j1'],
  total_job_count: 1,
}

const SENT_INVOICE: ExistingJobInvoice = {
  ...DRAFT_INVOICE,
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
}

describe('resolvePostDoneSteps', () => {
  it('includes both invoice and schedule when eligible for both', () => {
    expect(
      resolvePostDoneSteps({
        canCreateInvoice: true,
        job: makeJob({ recurring: RECURRING }),
        existingInvoices: [],
        timeZone: 'UTC',
      }),
    ).toEqual(['invoice', 'schedule'])
  })

  it('includes invoice when only draft invoices exist and omits it when Sent/Paid exists', () => {
    expect(
      resolvePostDoneSteps({
        canCreateInvoice: true,
        job: makeJob(),
        existingInvoices: [DRAFT_INVOICE],
        timeZone: 'UTC',
      }),
    ).toEqual(['invoice'])

    expect(
      resolvePostDoneSteps({
        canCreateInvoice: true,
        job: makeJob({ recurring: RECURRING }),
        existingInvoices: [SENT_INVOICE],
        timeZone: 'UTC',
      }),
    ).toEqual(['schedule'])
  })

  it('skips invoice without permission and skips schedule when already scheduled or expired', () => {
    expect(
      resolvePostDoneSteps({
        canCreateInvoice: false,
        job: makeJob({ recurring: { ...RECURRING, next_cleaning_job_id: 'j2' } }),
        existingInvoices: [],
        timeZone: 'UTC',
      }),
    ).toEqual([])

    expect(
      resolvePostDoneSteps({
        canCreateInvoice: true,
        job: makeJob({
          recurring: { ...RECURRING, effective_period: '[2025-01-01,2025-02-01)' },
        }),
        existingInvoices: [],
        timeZone: 'UTC',
        now: new Date('2026-01-10T12:00:00Z'),
      }),
    ).toEqual(['invoice'])
  })
})
