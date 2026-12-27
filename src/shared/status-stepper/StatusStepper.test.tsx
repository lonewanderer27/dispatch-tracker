import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'
import {
  BOOKED_CLEANING_STATUS_ID,
  CANCELLED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  DONE_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
} from '@/shared/status-stepper/lifecycleStatus'
import { StatusStepper } from '@/shared/status-stepper/StatusStepper'

const useJobUpdatesMock = vi.fn()
const useInvoicesUpdatesMock = vi.fn()

vi.mock('@/shared/status-stepper/useCleaningJobUpdates', () => ({
  useCleaningJobUpdates: (...args: unknown[]) => useJobUpdatesMock(...args) as unknown,
}))
vi.mock('@/shared/status-stepper/useInvoicesUpdates', () => ({
  useInvoicesUpdates: (...args: unknown[]) => useInvoicesUpdatesMock(...args) as unknown,
}))

describe('StatusStepper', () => {
  beforeEach(() => {
    useJobUpdatesMock.mockReset().mockReturnValue({ data: [], isLoading: false })
    useInvoicesUpdatesMock.mockReset().mockReturnValue({ data: [], isLoading: false })
  })

  it('renders all 6 base steps plus Partially Paid and their transition dates', () => {
    useJobUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'u1',
          cleaning_job_id: 'j1',
          old_status_id: null,
          new_status_id: BOOKED_CLEANING_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-01T16:00:00Z',
        },
        {
          id: 'u2',
          cleaning_job_id: 'j1',
          old_status_id: BOOKED_CLEANING_STATUS_ID,
          new_status_id: CONFIRMED_CLEANING_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-02T16:00:00Z',
        },
        {
          id: 'u3',
          cleaning_job_id: 'j1',
          old_status_id: CONFIRMED_CLEANING_STATUS_ID,
          new_status_id: IN_PROGRESS_CLEANING_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-03T16:00:00Z',
        },
        {
          id: 'u4',
          cleaning_job_id: 'j1',
          old_status_id: IN_PROGRESS_CLEANING_STATUS_ID,
          new_status_id: DONE_CLEANING_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-04T16:00:00Z',
        },
      ],
      isLoading: false,
    })
    useInvoicesUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'iu1',
          invoice_id: 'i1',
          old_status_id: null,
          new_status_id: SENT_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-05T16:00:00Z',
        },
        {
          id: 'iu2',
          invoice_id: 'i1',
          old_status_id: SENT_STATUS_ID,
          new_status_id: PARTIALLY_PAID_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-06T16:00:00Z',
        },
        {
          id: 'iu3',
          invoice_id: 'i1',
          old_status_id: PARTIALLY_PAID_STATUS_ID,
          new_status_id: PAID_STATUS_ID,
          changed_by: null,
          created_at: '2026-12-08T16:00:00Z',
        },
      ],
      isLoading: false,
    })

    render(
      <StatusStepper
        jobs={[{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }]}
        invoice={{ id: 'i1', status_id: PAID_STATUS_ID, paid_on: '2026-12-08' }}
        timeZone="UTC"
      />,
    )

    for (const label of [
      'Booked',
      'Confirmed',
      'In Progress',
      'Done',
      'Awaiting Payment',
      'Partially Paid',
      'Fully Paid',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    for (const dateText of [
      'Dec 1, 2026',
      'Dec 2, 2026',
      'Dec 3, 2026',
      'Dec 4, 2026',
      'Dec 5, 2026',
      'Dec 6, 2026',
      'Dec 8, 2026',
    ]) {
      expect(screen.getByText(dateText)).toBeInTheDocument()
    }
    expect(useJobUpdatesMock).toHaveBeenCalledWith(['j1'], { enabled: true })
    expect(useInvoicesUpdatesMock).toHaveBeenCalledWith(['i1'], { enabled: true })
  })

  it('uses explicit update props without fetching when provided', () => {
    render(
      <StatusStepper
        jobs={[{ id: 'j1', cleaning_status_id: DONE_CLEANING_STATUS_ID }]}
        invoice={{ id: 'i1', status_id: PARTIALLY_PAID_STATUS_ID }}
        jobUpdates={[
          {
            id: 'u1',
            cleaning_job_id: 'j1',
            old_status_id: null,
            new_status_id: BOOKED_CLEANING_STATUS_ID,
            changed_by: null,
            created_at: '2026-12-01T16:00:00Z',
          },
        ]}
        invoiceUpdates={[
          {
            id: 'iu1',
            invoice_id: 'i1',
            old_status_id: null,
            new_status_id: SENT_STATUS_ID,
            changed_by: null,
            created_at: '2026-12-10T16:00:00Z',
          },
          {
            id: 'iu2',
            invoice_id: 'i1',
            old_status_id: SENT_STATUS_ID,
            new_status_id: PARTIALLY_PAID_STATUS_ID,
            changed_by: null,
            created_at: '2026-12-12T16:00:00Z',
          },
        ]}
        timeZone="UTC"
      />,
    )

    expect(useJobUpdatesMock).toHaveBeenCalledWith(['j1'], { enabled: false })
    expect(useInvoicesUpdatesMock).toHaveBeenCalledWith(['i1'], { enabled: false })
    expect(screen.getByText('Partially Paid')).toBeInTheDocument()
    expect(screen.getByText('Dec 1, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 10, 2026')).toBeInTheDocument()
    expect(screen.getByText('Dec 12, 2026')).toBeInTheDocument()
  })

  it('omits the outer Card wrapper when bare is true', () => {
    const { container } = render(
      <StatusStepper
        bare
        jobs={[{ id: 'j1', cleaning_status_id: BOOKED_CLEANING_STATUS_ID }]}
        jobUpdates={[]}
        invoiceUpdates={[]}
        timeZone="UTC"
      />,
    )

    expect(container.querySelector('.ant-card')).toBeNull()
    expect(screen.getByLabelText('Status progress')).toBeInTheDocument()
    expect(screen.getByText('Booked')).toBeInTheDocument()
    expect(screen.queryByText('Cancelled')).not.toBeInTheDocument()
  })

  it('renders Cancelled step without payment steps for a cancelled job', () => {
    render(
      <StatusStepper
        jobs={[{ id: 'j1', cleaning_status_id: CANCELLED_CLEANING_STATUS_ID }]}
        jobUpdates={[
          {
            id: 'u1',
            cleaning_job_id: 'j1',
            old_status_id: null,
            new_status_id: BOOKED_CLEANING_STATUS_ID,
            changed_by: null,
            created_at: '2026-12-01T16:00:00Z',
          },
          {
            id: 'u2',
            cleaning_job_id: 'j1',
            old_status_id: BOOKED_CLEANING_STATUS_ID,
            new_status_id: CANCELLED_CLEANING_STATUS_ID,
            changed_by: null,
            created_at: '2026-12-02T16:00:00Z',
          },
        ]}
        invoiceUpdates={[]}
        timeZone="UTC"
      />,
    )

    expect(screen.getByText('Booked')).toBeInTheDocument()
    expect(screen.getByText('Cancelled')).toBeInTheDocument()
    expect(screen.getByText('Dec 2, 2026')).toBeInTheDocument()
    expect(screen.queryByText('Done')).not.toBeInTheDocument()
    expect(screen.queryByText('Awaiting Payment')).not.toBeInTheDocument()
  })
})
