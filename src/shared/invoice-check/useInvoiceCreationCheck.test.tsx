import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID, SENT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import {
  useInvoiceCreationCheck,
  type CheckInvoicesTarget,
} from '@/shared/invoice-check/useInvoiceCreationCheck'

const fetchInvoicesForCleaningJobs = vi.fn()
const messageError = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: (...args: unknown[]) =>
    fetchInvoicesForCleaningJobs(...args) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const MockApp = Object.assign(({ children }: { children?: React.ReactNode }) => <>{children}</>, {
    useApp: () => ({ message: { error: messageError } }),
  })
  return { ...antd, App: MockApp }
})

const DRAFT_ID = 'f1000000-0000-0000-0000-000000000001'
const DRAFT_MATCH: ExistingJobInvoice = {
  id: DRAFT_ID,
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: null,
  bill_to_name: 'Xavier Ashby',
  bill_to_kind: 'client',
  issued_by_name: 'The Tidy Team',
  total: 150,
  status_id: DRAFT_STATUS_ID,
  status_name: 'Draft',
  cleaning_job_ids: ['j1', 'j2'],
  total_job_count: 2,
}

const SENT_MATCH: ExistingJobInvoice = {
  ...DRAFT_MATCH,
  id: 'f1000000-0000-0000-0000-000000000002',
  invoice_number: 'TT-20261202-01',
  status_id: SENT_STATUS_ID,
  status_name: 'Sent',
  cleaning_job_ids: ['j1'],
  total_job_count: 1,
}

function Harness({ target }: { target: CheckInvoicesTarget }) {
  const { checkAndProceed, isChecking, modalProps } = useInvoiceCreationCheck()
  const { pathname, search } = useLocation()
  return (
    <>
      <button
        type="button"
        disabled={isChecking}
        onClick={() => {
          void checkAndProceed(target)
        }}
      >
        Generate
      </button>
      <output data-testid="path">{`${pathname}${search}`}</output>
      <ExistingInvoicesModal {...modalProps} />
    </>
  )
}

function renderHarness(target: CheckInvoicesTarget) {
  return render(
    <App>
      <MemoryRouter initialEntries={['/cleaning-jobs']}>
        <Harness target={target} />
      </MemoryRouter>
    </App>,
  )
}

beforeEach(() => {
  fetchInvoicesForCleaningJobs.mockReset()
  messageError.mockReset()
})

describe('useInvoiceCreationCheck', () => {
  it('navigates immediately when no existing invoice matches', async () => {
    fetchInvoicesForCleaningJobs.mockResolvedValue([])
    renderHarness({ cleaningJobIds: ['j1'], createUrl: '/invoices/create?jobs=j1' })

    await userEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => {
      expect(screen.getByTestId('path')).toHaveTextContent('/invoices/create?jobs=j1')
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens the modal for multiple checked jobs and carries replaceDrafts when voiding drafts', async () => {
    fetchInvoicesForCleaningJobs.mockResolvedValue([DRAFT_MATCH])
    renderHarness({
      cleaningJobIds: ['j1', 'j2'],
      createUrl: '/invoices/create?jobs=j1,j2',
      jobLabels: { j1: 'Job 1', j2: 'Job 2' },
    })

    await userEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(
      await screen.findByRole('dialog', { name: 'Existing invoice found' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Job 1')).toBeInTheDocument()
    expect(screen.getByText('Job 2')).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/cleaning-jobs')

    await userEvent.click(screen.getByRole('button', { name: 'Void draft & continue' }))
    expect(screen.getByTestId('path')).toHaveTextContent(
      `/invoices/create?jobs=j1%2Cj2&replaceDrafts=${DRAFT_ID}&replaceDraftNumbers=TT-20261201-01`,
    )
  })

  it('blocks proceeding when any matching invoice is already Sent and no buildUrlForJobIds is given', async () => {
    fetchInvoicesForCleaningJobs.mockResolvedValue([SENT_MATCH])
    renderHarness({
      cleaningJobIds: ['j1', 'j2'],
      createUrl: '/invoices/create?jobs=j1,j2',
    })

    await userEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(
      await screen.findByRole('dialog', { name: 'Existing invoice found' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Cannot create invoice: an existing invoice has already been sent'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Void/i })).toBeNull()
  })

  it('allows excluding Sent/Paid jobs and continuing with remaining jobs', async () => {
    fetchInvoicesForCleaningJobs.mockResolvedValue([SENT_MATCH])
    renderHarness({
      cleaningJobIds: ['j1', 'j2'],
      createUrl: '/invoices/create?jobs=j1,j2',
      buildUrlForJobIds: (ids) => `/invoices/create?jobs=${ids.join(',')}`,
    })

    await userEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Exclude Sent/Paid jobs & continue (1 remaining)',
      }),
    )
    expect(screen.getByTestId('path')).toHaveTextContent('/invoices/create?jobs=j2')
  })

  it('shows an error message and stays put when the check fails', async () => {
    fetchInvoicesForCleaningJobs.mockRejectedValue(new Error('network down'))
    renderHarness({ cleaningJobIds: ['j1'], createUrl: '/invoices/create?jobs=j1' })

    await userEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('network down')
    })
    expect(screen.getByTestId('path')).toHaveTextContent('/cleaning-jobs')
  })
})
