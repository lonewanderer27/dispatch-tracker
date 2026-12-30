import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ClientDoneJobsModal } from '@/features/clients/components/ClientDoneJobsModal'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import type { InvoiceJobPrefillSource } from '@/shared/invoice-prefill/invoicePrefill'

const JOBS: InvoiceJobPrefillSource[] = [
  {
    id: 'j1',
    company_id: 'co1',
    client_id: 'c1',
    description: 'Sent job',
    total_rate: 100,
    schedule: '2026-12-01T09:00:00+00:00',
    cleaning_types: [],
  },
  {
    id: 'j2',
    company_id: 'co1',
    client_id: 'c1',
    description: 'Uninvoiced job',
    total_rate: 150,
    schedule: '2026-12-02T09:00:00+00:00',
    cleaning_types: [],
  },
  {
    id: 'j3',
    company_id: 'co1',
    client_id: 'c1',
    description: 'Draft job',
    total_rate: 200,
    schedule: '2026-12-03T09:00:00+00:00',
    cleaning_types: [],
  },
]

describe('ClientDoneJobsModal', () => {
  it('pre-selects uninvoiced jobs, disables Sent/Paid jobs, and submits selected jobs', async () => {
    const onCreateForJobs = vi.fn()
    render(
      <MemoryRouter>
        <ClientDoneJobsModal
          open
          clientName="Xavier Ashby"
          jobs={JOBS}
          existingInvoices={[
            {
              id: 'i1',
              invoice_number: 'TT-20261201-01',
              invoice_date: '2026-12-01',
              due_date: null,
              bill_to_name: 'Xavier Ashby',
              bill_to_kind: 'client',
              issued_by_name: 'The Tidy Team',
              total: 100,
              status_id: SENT_STATUS_ID,
              status_name: 'Sent',
              cleaning_job_ids: ['j1'],
              total_job_count: 1,
            },
            {
              id: 'i2',
              invoice_number: 'TT-20261203-01',
              invoice_date: '2026-12-03',
              due_date: null,
              bill_to_name: 'Xavier Ashby',
              bill_to_kind: 'client',
              issued_by_name: 'The Tidy Team',
              total: 200,
              status_id: DRAFT_STATUS_ID,
              status_name: 'Draft',
              cleaning_job_ids: ['j3'],
              total_job_count: 1,
            },
          ]}
          timeZone="UTC"
          onClose={vi.fn()}
          onCreateBlank={vi.fn()}
          onCreateForJobs={onCreateForJobs}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('checkbox', { name: /2026-12-01/ })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: /2026-12-02/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /2026-12-03/ })).not.toBeChecked()

    await userEvent.click(
      screen.getByRole('button', { name: 'Create invoice (1 selected · $150.00)' }),
    )
    expect(onCreateForJobs).toHaveBeenCalledWith([JOBS[1]])
  })
})
