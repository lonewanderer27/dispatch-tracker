import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobShow } from '@/features/cleaning-jobs/pages/CleaningJobShow'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'

const useOneMock = vi.fn()
const canMock = vi.hoisted(() => ({
  canCreateInvoice: false,
  canCreateJob: false,
  canEditJob: false,
  canExtendHours: false,
}))
const fetchInvoicesForCleaningJobs = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/invoice-prefill/useJobInvoicePrefillOptions', () => ({
  useJobInvoicePrefillOptions: () => ({
    isLoaded: true,
    userCompanyId: 'b0000000-0000-0000-0000-000000000001',
    worksForCompanyIds: ['b0000000-0000-0000-0000-000000000003'],
  }),
}))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: (...args: unknown[]) =>
    fetchInvoicesForCleaningJobs(...args) as unknown,
}))
vi.mock('@refinedev/antd', () => ({
  Show: ({ headerButtons, children }: { headerButtons?: ReactNode; children: ReactNode }) => (
    <div>
      {headerButtons}
      {children}
    </div>
  ),
  EditButton: () => <button type="button">Edit</button>,
}))
vi.mock('@refinedev/core', () => ({
  useOne: (...args: unknown[]) => useOneMock(...args) as unknown,
  useCan: ({ resource, action }: { resource: string; action: string }) => ({
    data: {
      can:
        resource === 'invoices'
          ? canMock.canCreateInvoice
          : resource === 'cleaning_jobs_hour_durations'
            ? canMock.canExtendHours
            : action === 'edit'
              ? canMock.canEditJob
              : canMock.canCreateJob,
    },
  }),
}))
vi.mock('@/features/cleaning-jobs/components/EditJobRecurringModal', () => ({
  EditJobRecurringModal: ({ jobId, onClose }: { jobId: string; onClose: () => void }) => (
    <div data-testid="edit-job-recurring-modal" data-job-id={jobId}>
      <button type="button" onClick={onClose}>
        Close recurring modal
      </button>
    </div>
  ),
}))
vi.mock('@/shared/recurring-job/ScheduleNextCleaningJob', () => ({
  ScheduleNextCleaningJob: ({
    sourceJobId,
    canSchedule,
  }: {
    sourceJobId: string
    canSchedule: boolean
  }) => (
    <div
      data-testid="schedule-next-cleaning-job"
      data-job-id={sourceJobId}
      data-can={canSchedule}
    />
  ),
}))
vi.mock('@/features/cleaning-jobs/components/FeedbackModal', () => ({ FeedbackModal: () => null }))
vi.mock('@/features/cleaning-jobs/hooks/useCompleteAddress', () => ({
  useCompleteAddress: () => ({ data: '12 Maple Ridge Crescent, Edmonton, AB' }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useClientFeedbacks', () => ({
  useClientFeedbacks: () => ({
    data: [{ id: 'f1', rating: 4, feedback: null, created_at: '2026-12-05T10:00:00+00:00' }],
    isLoading: false,
    error: null,
  }),
}))
const useCleaningJobUpdatesMock = vi.fn()
const useInvoicesUpdatesMock = vi.fn()
const useCleaningJobHourDurationsMock = vi.fn()

vi.mock('@/features/cleaning-jobs/hooks/useCleaningJobHourDurations', () => ({
  useCleaningJobHourDurations: (...args: unknown[]) =>
    useCleaningJobHourDurationsMock(...args) as unknown,
}))
vi.mock('@/features/cleaning-jobs/hooks/useExtendCleaningJobHours', () => ({
  useExtendCleaningJobHours: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock('@/shared/status-stepper/useCleaningJobUpdates', () => ({
  useCleaningJobUpdates: (...args: unknown[]) => useCleaningJobUpdatesMock(...args) as unknown,
}))
vi.mock('@/shared/status-stepper/useInvoicesUpdates', () => ({
  useInvoicesUpdates: (...args: unknown[]) => useInvoicesUpdatesMock(...args) as unknown,
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))

const LONG_NOTES = 'n'.repeat(300)

const JOB_ID = 'e3000000-0000-0000-0000-000000000001'
const CLIENT_ID = 'e1000000-0000-0000-0000-000000000004'
const COMPANY_ID = 'b0000000-0000-0000-0000-000000000001'

function showJob() {
  return {
    id: JOB_ID,
    client_id: CLIENT_ID,
    schedule: '2026-12-01T09:00:00+00:00',
    total_rate: 75.5,
    hours: 3,
    pets: 'Two dogs in the garden',
    description: LONG_NOTES,
    property_id: 'p1',
    contact_id: 'ct1',
    clients: {
      name: 'Xavier Ashby',
      company_id: COMPANY_ID,
      companies: { name: 'The Tidy Team' },
    },
    contacts: {
      first_name: 'Ada',
      last_name: 'Lovelace',
      contact_no: '555-0100',
      messenger_link: 'https://m.me/ada',
      whatsapp: '+61 400 000 000',
    },
    cleaning_status_id: '10000000-0000-0000-0000-000000000001',
    created_at: '2026-11-24T09:00:00+00:00',
    cleaning_statuses: { name: 'Booked', color_motif: 'blue' },
    cleaning_job_cleaning_types: [{ cleaning_types: { name: 'Deep', color_motif: 'purple' } }],
    cleaning_job_assignments: [
      {
        cleaner_id: 'k1',
        cleaners: { id: 'k1', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
      },
    ],
  }
}

function PathProbe() {
  const { pathname, search } = useLocation()
  return <output data-testid="path">{`${pathname}${search}`}</output>
}

function renderShow() {
  return render(
    <App>
      <MemoryRouter initialEntries={[`/cleaning-jobs/show/${JOB_ID}`]}>
        <Routes>
          <Route path="/cleaning-jobs/show/:id" element={<CleaningJobShow />} />
          <Route path="/invoices/create" element={<div>Create invoice page</div>} />
        </Routes>
        <PathProbe />
      </MemoryRouter>
    </App>,
  )
}

beforeEach(() => {
  canMock.canCreateInvoice = false
  canMock.canCreateJob = false
  canMock.canEditJob = false
  canMock.canExtendHours = false
  useCleaningJobHourDurationsMock
    .mockReset()
    .mockReturnValue({ data: [], isLoading: false, error: null })
  fetchInvoicesForCleaningJobs.mockReset()
  fetchInvoicesForCleaningJobs.mockResolvedValue([])
  useCleaningJobUpdatesMock.mockReset().mockReturnValue({
    data: [
      {
        id: 'u1',
        cleaning_job_id: JOB_ID,
        old_status_id: null,
        new_status_id: '10000000-0000-0000-0000-000000000001',
        changed_by: null,
        created_at: '2026-11-24T09:00:00+00:00',
      },
    ],
    isLoading: false,
  })
  useInvoicesUpdatesMock.mockReset().mockReturnValue({ data: [], isLoading: false })
  useOneMock.mockReturnValue({
    result: showJob(),
    query: { isLoading: false },
  })
})

describe('CleaningJobShow', () => {
  it('shows the overview summary, stepper, client link, and rate in CAD', () => {
    renderShow()
    expect(screen.getByRole('link', { name: 'Xavier Ashby' })).toHaveAttribute(
      'href',
      `/clients/show/${CLIENT_ID}`,
    )
    expect(screen.getByText('The Tidy Team')).toBeInTheDocument()
    expect(screen.getByText('Deep')).toBeInTheDocument()
    expect(screen.getByText('$75.50')).toBeInTheDocument()
    expect(screen.getByText('3 hrs')).toBeInTheDocument()
    expect(screen.getByLabelText('Status progress')).toBeInTheDocument()
    expect(screen.getByText('Awaiting Payment')).toBeInTheDocument()
    expect(screen.getByText('Fully Paid')).toBeInTheDocument()
    expect(screen.getByText('Nov 24, 2026')).toBeInTheDocument()
    // Booked appears both as the overview status tag and on the lifecycle stepper.
    expect(screen.getAllByText('Booked').length).toBeGreaterThanOrEqual(2)
  })

  it('shows the full notes of a long note', () => {
    renderShow()
    expect(screen.getByText(LONG_NOTES)).toBeInTheDocument()
  })

  it('shows the pets text', () => {
    renderShow()
    expect(screen.getByText('Two dogs in the garden')).toBeInTheDocument()
  })

  it('shows the contact with its phone, Messenger link and WhatsApp number', () => {
    renderShow()
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument()
    expect(screen.getByText('555-0100')).toBeInTheDocument()
    expect(screen.getByText('https://m.me/ada')).toBeInTheDocument()
    expect(screen.getByText('+61 400 000 000')).toBeInTheDocument()
  })

  it('shows a contact with no last name, number, Messenger link or WhatsApp number without "null"', () => {
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        contacts: {
          first_name: 'Ada',
          last_name: null,
          contact_no: null,
          messenger_link: null,
          whatsapp: null,
        },
      },
      query: { isLoading: false },
    })
    renderShow()
    expect(screen.getByText('Ada')).toBeInTheDocument()
    expect(screen.getByText('No contact details')).toBeInTheDocument()
    expect(screen.queryByText(/null|undefined/)).not.toBeInTheDocument()
    expect(screen.queryByText('Messenger')).not.toBeInTheDocument()
    expect(screen.queryByText('WhatsApp')).not.toBeInTheDocument()
  })

  it('groups client, job details, and notes in order', () => {
    renderShow()
    const client = screen.getByRole('heading', { name: 'Client' })
    const details = screen.getByRole('heading', { name: 'Job details' })
    const notes = screen.getByRole('heading', { name: 'Notes' })
    const follows = (before: Node, after: Node) =>
      Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(client, screen.getByText('Contact'))).toBe(true)
    expect(follows(screen.getByText('Contact'), details)).toBe(true)
    expect(follows(details, screen.getByText('Property address'))).toBe(true)
    expect(follows(details, screen.getByText('Pets'))).toBe(true)
    expect(follows(details, notes)).toBe(true)
    expect(screen.queryByText('Invoices')).not.toBeInTheDocument()
  })

  it('shows "No comment" for a feedback with no text', () => {
    renderShow()
    expect(screen.getByText('No comment')).toBeInTheDocument()
  })

  it('offers Create invoice on a Done job and checks existing invoices before opening Create', async () => {
    const DRAFT_ID = 'f1000000-0000-0000-0000-000000000001'
    canMock.canCreateInvoice = true
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        description: 'Oven clean',
        cleaning_statuses: { name: 'Done', color_motif: 'green' },
      },
      query: { isLoading: false },
    })
    fetchInvoicesForCleaningJobs.mockResolvedValue([
      {
        id: DRAFT_ID,
        invoice_number: 'TT-20261201-01',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Xavier Ashby',
        bill_to_kind: 'client',
        issued_by_name: 'The Tidy Team',
        total: 75.5,
        status_id: DRAFT_STATUS_ID,
        status_name: 'Draft',
        cleaning_job_ids: [JOB_ID],
        total_job_count: 1,
      },
    ])
    renderShow()

    await userEvent.click(screen.getByRole('button', { name: /Create invoice/ }))
    expect(
      await screen.findByRole('dialog', { name: 'Existing invoice found' }),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Void draft & continue' }))
    await waitFor(() => {
      expect(screen.getByTestId('path')).toHaveTextContent(
        `/invoices/create?issuer=${COMPANY_ID}&client=${CLIENT_ID}` +
          `&description=Oven+clean&amount=75.5&hours=3&serviceDate=2026-12-01&customerName=Xavier+Ashby` +
          `&serviceAddress=12+Maple+Ridge+Crescent%2C+Edmonton%2C+AB&jobs=${JOB_ID}&replaceDrafts=${DRAFT_ID}&replaceDraftNumbers=TT-20261201-01`,
      )
    })
  })

  it('shows One-Time as a default tag when the job is not recurring and hides the duplicate card', () => {
    renderShow()
    expect(screen.getByText('One-Time')).toHaveClass('ant-tag', 'ant-tag-default')
    expect(screen.queryByText('Duplicate recurring clean')).not.toBeInTheDocument()
  })

  it('renders the recurring tag and Duplicate recurring clean card when recurring_cleaning_jobs is present', () => {
    canMock.canCreateJob = true
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        description: '',
        recurring_cleaning_jobs: {
          id: 'r1',
          recurring_type_id: 'rt-w',
          effective_period: '[2026-12-01,2027-01-31]',
          next_cleaning_job_id: null,
          recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
        },
      },
      query: { isLoading: false },
    })
    renderShow()
    expect(screen.getByText('Weekly')).toHaveClass('ant-tag', 'ant-tag-cyan')
    expect(screen.getByText('No notes')).toBeInTheDocument()
    expect(screen.getByText('Duplicate recurring clean')).toBeInTheDocument()
    expect(screen.getByTestId('schedule-next-cleaning-job')).toHaveAttribute('data-job-id', JOB_ID)
    expect(screen.getByTestId('schedule-next-cleaning-job')).toHaveAttribute('data-can', 'true')
  })

  it('keeps Edit available beside Create invoice on a Done job', () => {
    canMock.canCreateInvoice = true
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        cleaning_statuses: { name: 'Done', color_motif: 'green' },
      },
      query: { isLoading: false },
    })
    renderShow()
    expect(screen.getByRole('button', { name: /Create invoice/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  })

  it('lets an authorized user open the recurring settings modal on a Done one-time job', async () => {
    canMock.canEditJob = true
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        cleaning_statuses: { name: 'Done', color_motif: 'green' },
      },
      query: { isLoading: false },
    })
    renderShow()

    await userEvent.click(screen.getByRole('button', { name: /Set recurring/ }))
    expect(screen.getByTestId('edit-job-recurring-modal')).toHaveAttribute('data-job-id', JOB_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Close recurring modal' }))
    expect(screen.queryByTestId('edit-job-recurring-modal')).not.toBeInTheDocument()
  })

  it('shows Awaiting Payment, Partially Paid, and Fully Paid dates on the stepper', async () => {
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        cleaning_status_id: '10000000-0000-0000-0000-000000000004',
        cleaning_statuses: { name: 'Done', color_motif: 'green' },
      },
      query: { isLoading: false },
    })
    fetchInvoicesForCleaningJobs.mockResolvedValue([
      {
        id: 'inv-1',
        invoice_number: 'TT-20261201-01',
        invoice_date: '2026-12-01',
        due_date: null,
        bill_to_name: 'Xavier Ashby',
        bill_to_kind: 'client',
        issued_by_name: 'The Tidy Team',
        total: 75.5,
        status_id: '20000000-0000-0000-0000-000000000003',
        status_name: 'Paid',
        cleaning_job_ids: [JOB_ID],
        total_job_count: 1,
        paid_amount: 75.5,
      },
    ])
    useInvoicesUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'iu1',
          invoice_id: 'inv-1',
          old_status_id: '20000000-0000-0000-0000-000000000001',
          new_status_id: '20000000-0000-0000-0000-000000000002',
          changed_by: null,
          created_at: '2026-12-02T12:00:00+00:00',
        },
        {
          id: 'iu2',
          invoice_id: 'inv-1',
          old_status_id: '20000000-0000-0000-0000-000000000002',
          new_status_id: '20000000-0000-0000-0000-000000000005',
          changed_by: null,
          created_at: '2026-12-04T12:00:00+00:00',
        },
        {
          id: 'iu3',
          invoice_id: 'inv-1',
          old_status_id: '20000000-0000-0000-0000-000000000005',
          new_status_id: '20000000-0000-0000-0000-000000000003',
          changed_by: null,
          created_at: '2026-12-08T12:00:00+00:00',
        },
      ],
      isLoading: false,
    })

    renderShow()

    await waitFor(() => {
      expect(screen.getByText('Partially Paid')).toBeInTheDocument()
      expect(screen.getByText('Dec 2, 2026')).toBeInTheDocument()
      expect(screen.getByText('Dec 4, 2026')).toBeInTheDocument()
      expect(screen.getByText('Dec 8, 2026')).toBeInTheDocument()
      expect(screen.getByText('Invoices')).toBeInTheDocument()
      expect(screen.getByText('TT-20261201-01 ($75.50)')).toBeInTheDocument()
    })
  })

  it('locks a Cancelled job, hides Edit and recurring actions, and offers Reschedule or View rescheduled job', () => {
    canMock.canCreateJob = true
    canMock.canEditJob = true
    useCleaningJobUpdatesMock.mockReturnValue({
      data: [
        {
          id: 'u1',
          cleaning_job_id: JOB_ID,
          old_status_id: null,
          new_status_id: '10000000-0000-0000-0000-000000000001',
          changed_by: null,
          created_at: '2026-11-24T09:00:00+00:00',
        },
        {
          id: 'u2',
          cleaning_job_id: JOB_ID,
          old_status_id: '10000000-0000-0000-0000-000000000001',
          new_status_id: '10000000-0000-0000-0000-000000000005',
          changed_by: null,
          created_at: '2026-11-25T09:00:00+00:00',
        },
      ],
      isLoading: false,
    })
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        cleaning_status_id: '10000000-0000-0000-0000-000000000005',
        cleaning_statuses: { name: 'Cancelled', color_motif: 'red' },
        cancellation_reason: 'Client travelling',
        rescheduled_to_job_id: null,
        recurring_cleaning_jobs: {
          id: 'r1',
          recurring_type_id: 'rt-w',
          effective_period: '[2026-12-01,2027-01-31]',
          next_cleaning_job_id: null,
          recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
        },
      },
      query: { isLoading: false },
    })

    const { unmount } = renderShow()
    expect(
      screen.getByText('This cleaning job was cancelled and cannot be edited.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Reason: Client travelling')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByText('Duplicate recurring clean')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add feedback/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reschedule/ })).toBeInTheDocument()
    expect(screen.getByText('Nov 25, 2026')).toBeInTheDocument()
    unmount()

    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        cleaning_status_id: '10000000-0000-0000-0000-000000000005',
        cleaning_statuses: { name: 'Cancelled', color_motif: 'red' },
        rescheduled_to_job_id: 'e3000000-0000-0000-0000-000000000099',
      },
      query: { isLoading: false },
    })
    renderShow()
    const links = screen.getAllByRole('link', { name: /View rescheduled job/ })
    expect(links.length).toBeGreaterThanOrEqual(1)
    expect(links[0]).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/e3000000-0000-0000-0000-000000000099',
    )
    expect(screen.queryByRole('button', { name: 'Reschedule' })).not.toBeInTheDocument()
  })

  it('shows hour extension history and Extend action on In Progress jobs when authorized', async () => {
    canMock.canExtendHours = true
    useOneMock.mockReturnValue({
      result: {
        ...showJob(),
        cleaning_status_id: '10000000-0000-0000-0000-000000000003',
        cleaning_statuses: { name: 'In Progress', color_motif: 'gold' },
      },
      query: { isLoading: false },
    })
    useCleaningJobHourDurationsMock.mockReturnValue({
      data: [
        {
          id: 'ext-1',
          cleaning_job_id: JOB_ID,
          new_hours: 4.5,
          reason: 'Heavy buildup',
          changed_by: null,
          created_at: '2026-12-01T11:00:00+00:00',
        },
      ],
      isLoading: false,
      error: null,
    })

    renderShow()

    expect(screen.getByText('4.5 hrs')).toBeInTheDocument()
    expect(screen.getByText('(orig. 3 hrs)')).toBeInTheDocument()
    expect(screen.getByText('Hour extensions')).toBeInTheDocument()
    expect(screen.getByText('3 hrs → 4.5 hrs')).toBeInTheDocument()
    expect(screen.getByText('+1.5 hrs')).toBeInTheDocument()
    expect(screen.getByText('Heavy buildup')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Extend' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Extend hours for Xavier Ashby')).toBeInTheDocument()
  })
})
