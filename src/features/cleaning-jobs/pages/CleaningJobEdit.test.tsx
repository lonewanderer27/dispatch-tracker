import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { updateCleaningJob } from '@/features/cleaning-jobs/api/updateCleaningJob'
import { CleaningJobEdit } from '@/features/cleaning-jobs/pages/CleaningJobEdit'
import { JobSaveError } from '@/features/cleaning-jobs/utils/jobSaveError'
import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'
import {
  BOOKED_CLEANING_STATUS_ID,
  CANCELLED_CLEANING_STATUS_ID,
  CONFIRMED_CLEANING_STATUS_ID,
  IN_PROGRESS_CLEANING_STATUS_ID,
} from '@/shared/status-stepper/lifecycleStatus'

const useOne = vi.fn()
const useList = vi.fn()
const useSelect = vi.fn()
const navigate = vi.fn()
const invalidateQueries = vi.fn()
const runPostDoneChecks = vi.fn()
const { messageSuccess, messageError } = vi.hoisted(() => ({
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))
// Whether the saved time zone has loaded; a test turns it off to check Save waits for it.
const zone = vi.hoisted(() => ({ loaded: true }))

vi.mock('@/features/cleaning-jobs/components/PreferredStar', () => ({
  PreferredStar: ({ preferred }: { preferred: boolean }) =>
    preferred ? <span aria-label="Preferred cleaner" /> : null,
}))

const useCleaningJobHourDurationsMock = vi.fn()

vi.mock('@/features/cleaning-jobs/hooks/useCleanersHours', () => ({
  useCleanersHours: () => ({ data: undefined, isLoading: false }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useCleaningJobHourDurations', () => ({
  useCleaningJobHourDurations: (...args: unknown[]) =>
    useCleaningJobHourDurationsMock(...args) as unknown,
}))

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/cleaning-jobs/api/updateCleaningJob', () => ({
  updateCleaningJob: vi.fn(),
}))
vi.mock('@/features/cleaning-jobs/hooks/usePreferredCleanerIds', () => ({
  usePreferredCleanerIds: () => new Set<string>(),
}))
vi.mock('@/shared/post-done-checks/usePostDoneChecks', () => ({
  usePostDoneChecks: () => ({
    runPostDoneChecks,
    modalProps: {
      state: null,
      timeZone: 'America/Denver',
      canSchedule: true,
      invoiceUrl: null,
      onDismiss: vi.fn(),
      onNavigateToInvoice: vi.fn(),
      onEditNextJobNavigate: vi.fn(),
    },
  }),
}))
vi.mock('@/shared/recurring-job/ScheduleNextCleaningJob', () => ({
  ScheduleNextCleaningJob: () => <div data-testid="schedule-next-cleaning-job" />,
}))
vi.mock('@/shared/post-done-checks/PostDoneChecksModal', () => ({
  PostDoneChecksModal: () => null,
}))

// The date picker is replaced by a plain input; the message toasts come from App.useApp().
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    DatePicker: ({ id }: { id?: string }) => <input id={id} />,
    App: {
      ...antd.App,
      useApp: () => ({ message: { success: messageSuccess, error: messageError } }),
    },
  }
})
vi.mock('@refinedev/antd', () => ({
  Edit: ({
    children,
    saveButtonProps,
  }: {
    children: ReactNode
    saveButtonProps: { onClick: () => void; disabled?: boolean; loading?: boolean }
  }) => (
    <div>
      {children}
      <button
        onClick={saveButtonProps.onClick}
        disabled={saveButtonProps.disabled}
        data-loading={String(saveButtonProps.loading)}
      >
        Save
      </button>
    </div>
  ),
  useSelect: (args: unknown) => useSelect(args) as unknown,
}))
vi.mock('@refinedev/core', () => ({
  useOne: (args: unknown) => useOne(args) as unknown,
  useList: (args: unknown) => useList(args) as unknown,
  useCan: () => ({ data: { can: true } }),
  useInvalidate: () => vi.fn(),
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries }),
}))
vi.mock('react-router', () => ({
  useNavigate: () => navigate,
  useParams: () => ({ id: 'j1' }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({
    timeZone: 'America/Denver',
    isLoaded: zone.loaded,
    save: vi.fn(),
    isSaving: false,
  }),
}))

/** A saved job: Client One, Booked, one cleaning type, Amy assigned, Pets "Two cats". */
const job = {
  id: 'j1',
  schedule: '2026-02-01T15:30:00+00:00',
  client_id: 'd1',
  property_id: 'p1',
  contact_id: 'c1',
  cleaning_status_id: BOOKED_CLEANING_STATUS_ID,
  hours: 4,
  cleaners_needed: 1,
  total_rate: 75.5,
  pets: 'Two cats',
  description: 'Back door',
  created_at: '2026-01-01T00:00:00+00:00',
  clients: { name: 'Client One', company_id: 'co1', companies: { name: 'The Tidy Team' } },
  cleaning_job_cleaning_types: [{ cleaning_type_id: 't1' }],
  cleaning_job_assignments: [
    {
      cleaner_id: 'k1',
      cleaners: { id: 'k1', first_name: 'Amy', middle_name: null, last_name: 'In' },
    },
  ],
}

const OPTIONS: Record<string, { label: string; value: string }[]> = {
  cleaning_statuses: [
    { label: 'Booked', value: BOOKED_CLEANING_STATUS_ID },
    { label: 'Confirmed', value: CONFIRMED_CLEANING_STATUS_ID },
    { label: 'In Progress', value: IN_PROGRESS_CLEANING_STATUS_ID },
    { label: 'Done', value: DONE_CLEANING_STATUS_ID },
  ],
  contacts: [{ label: 'Pat Lee · 780-555-0100', value: 'c1' }],
  properties: [{ label: '12 Maple Ridge Crescent, Edmonton, AB', value: 'p1' }],
  recurring_types: [{ label: 'Weekly', value: 'rt-weekly' }],
}

let user: ReturnType<typeof userEvent.setup>

beforeEach(() => {
  user = userEvent.setup({ delay: null })
  vi.mocked(updateCleaningJob).mockReset()
  vi.mocked(updateCleaningJob).mockResolvedValue('j1')
  runPostDoneChecks.mockReset()
  runPostDoneChecks.mockResolvedValue(undefined)
  messageSuccess.mockReset()
  messageError.mockReset()
  navigate.mockReset()
  invalidateQueries.mockReset()
  invalidateQueries.mockResolvedValue(undefined)
  zone.loaded = true
  useCleaningJobHourDurationsMock
    .mockReset()
    .mockReturnValue({ data: [], isLoading: false, error: null })
  useOne.mockReturnValue({ result: job, query: { isLoading: false } })
  // Amy works for the company, so she is in the list; her name shows once.
  useList.mockReturnValue({
    query: { isLoading: false },
    result: {
      data: [
        {
          cleaner_id: 'k1',
          cleaners: { id: 'k1', first_name: 'Amy', middle_name: null, last_name: 'In' },
        },
      ],
    },
  })
  useSelect.mockImplementation((args: { resource: string }) => ({
    selectProps: { options: OPTIONS[args.resource] ?? [], showSearch: true },
  }))
})

async function waitForSaveEnabled() {
  await vi.waitFor(() => {
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
  })
}
/** The section divider with this text. Throws when the page does not show it, so a test fails clearly. */
function dividerNamed(text: string): Element {
  const node = Array.from(document.querySelectorAll('.ant-divider-inner-text')).find(
    (item) => item.textContent === text,
  )
  if (!node) throw new Error(`no divider named ${text}`)
  return node
}

describe('CleaningJobEdit', () => {
  it('fills the form from the job; a job with no contact opens with Contact empty and Save off', async () => {
    useOne.mockReturnValue({
      result: { ...job, contact_id: null },
      query: { isLoading: false },
    })
    render(<CleaningJobEdit />)
    await vi.waitFor(() => {
      // The total rate field has two decimals, so 75.5 shows as 75.50.
      expect(screen.getByLabelText('Total rate (CAD)')).toHaveValue('75.50')
    })
    expect(screen.getByDisplayValue('The Tidy Team')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Client One')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('puts Property and Pets under Job details, after Contact', async () => {
    render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    const details = dividerNamed('Job details')
    const follows = (before: Node, after: Node) =>
      Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(screen.getByLabelText('Contact'), details)).toBe(true)
    expect(follows(details, screen.getByLabelText('Property'))).toBe(true)
    expect(follows(screen.getByLabelText('Property'), screen.getByLabelText('Pets'))).toBe(true)
    expect(follows(screen.getByLabelText('Total rate (CAD)'), screen.getByLabelText('Pets'))).toBe(
      true,
    )
    expect(follows(screen.getByLabelText('Pets'), screen.getByLabelText('Notes'))).toBe(true)
    expect(screen.queryByRole('button', { name: /Preview in Google Maps/ })).not.toBeInTheDocument()
  })

  it('keeps Save off until the job and the time zone have loaded', async () => {
    useOne.mockReturnValue({ result: undefined, query: { isLoading: true } })
    const { unmount } = render(<CleaningJobEdit />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    unmount()

    zone.loaded = false
    render(<CleaningJobEdit />)
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    })
  })

  it('saves the change with update_cleaning_job, then shows a message and goes to the list', async () => {
    render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(updateCleaningJob).toHaveBeenCalledTimes(1)
    })
    expect(updateCleaningJob).toHaveBeenCalledWith({}, 'j1', {
      schedule: '2026-02-01T15:30:00.000Z',
      cleaning_status_id: BOOKED_CLEANING_STATUS_ID,
      cleaning_type_ids: ['t1'],
      hours: 4,
      total_rate: 75.5,
      notes: 'Back door',
      pets: 'Two cats',
      cleaner_ids: ['k1'],
      contact_id: 'c1',
      property_id: 'p1',
    })
    await vi.waitFor(() => {
      expect(messageSuccess).toHaveBeenCalledWith('Cleaning job saved')
    })
    expect(navigate).toHaveBeenCalledWith('/cleaning-jobs')
  })

  it('shows a refused save, does not navigate, and lets Save be pressed again', async () => {
    vi.mocked(updateCleaningJob).mockRejectedValueOnce(
      new JobSaveError(
        'Some cleaners do not work for this company. Remove them and try again.',
        '23503',
      ),
    )
    render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(messageError).toHaveBeenCalledWith(
        'Some cleaners do not work for this company. Remove them and try again.',
      )
    })
    expect(navigate).not.toHaveBeenCalled()
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    })
  })

  it('shows the permission message for a refused edit', async () => {
    vi.mocked(updateCleaningJob).mockRejectedValueOnce(new JobSaveError('x', '42501'))
    render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(messageError).toHaveBeenCalledWith(
        'You do not have permission to change cleaning jobs.',
      )
    })
  })

  it('starts one save for two quick clicks', async () => {
    // The save stays in progress, so the second click arrives while the first is running.
    vi.mocked(updateCleaningJob).mockReturnValue(new Promise<string>(() => undefined))
    render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    await user.dblClick(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(updateCleaningJob).toHaveBeenCalledTimes(1)
    })
    await new Promise((resolve) => {
      setTimeout(resolve, 300)
    })
    expect(updateCleaningJob).toHaveBeenCalledTimes(1)
  })

  it('shows the pets from the job and sends the edited text', async () => {
    render(<CleaningJobEdit />)
    expect(screen.getByLabelText('Pets')).toHaveValue('Two cats')
    await user.clear(screen.getByLabelText('Pets'))
    await user.type(screen.getByLabelText('Pets'), 'One dog')
    await waitForSaveEnabled()
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(updateCleaningJob).toHaveBeenCalledTimes(1)
    })
    expect(vi.mocked(updateCleaningJob).mock.calls[0]?.[2]).toMatchObject({ pets: 'One dog' })
  })

  it('shows a cleaner who left the company as locked, and still sends their id', async () => {
    useList.mockReturnValue({ query: { isLoading: false }, result: { data: [] } })
    render(<CleaningJobEdit />)
    expect(screen.getByText('Amy In')).toBeInTheDocument()
    expect(screen.getByText('No longer with the company')).toBeInTheDocument()
    await waitForSaveEnabled()
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(updateCleaningJob).toHaveBeenCalledTimes(1)
    })
    expect(vi.mocked(updateCleaningJob).mock.calls[0]?.[2]).toMatchObject({ cleaner_ids: ['k1'] })
  })

  it('runs post-Done checks instead of navigating immediately when status changes to Done', async () => {
    render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    await user.click(screen.getByLabelText('Status'))
    await user.click(await screen.findByTitle('Done'))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(runPostDoneChecks).toHaveBeenCalledWith('j1', {
        onComplete: expect.any(Function) as unknown,
      })
    })
    expect(navigate).not.toHaveBeenCalled()
  })

  it('sends recurring_type_id when a recurring type is chosen', async () => {
    render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    await user.click(screen.getByLabelText('Recurring'))
    await user.click(await screen.findByTitle('Weekly'))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(updateCleaningJob).toHaveBeenCalledTimes(1)
    })
    expect(vi.mocked(updateCleaningJob).mock.calls[0]?.[2]).toMatchObject({
      recurring_type_id: 'rt-weekly',
    })
  })

  it('disables editing on a Cancelled job and offers View job / Reschedule', async () => {
    useOne.mockReturnValue({
      result: {
        ...job,
        cleaning_status_id: CANCELLED_CLEANING_STATUS_ID,
        cancellation_reason: 'Client moving',
        rescheduled_to_job_id: null,
      },
      query: { isLoading: false },
    })
    render(<CleaningJobEdit />)

    expect(await screen.findByText('This cleaning job was cancelled')).toBeInTheDocument()
    expect(
      screen.getByText('Cancelled cleaning jobs cannot be edited. Reason: Client moving'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(screen.getByLabelText('Pets')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'View job' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reschedule/ })).toBeInTheDocument()
  })

  it('opens CancelJobModal before saving when changing status to Cancelled', async () => {
    useSelect.mockImplementation((args: { resource: string }) => ({
      selectProps: {
        options:
          args.resource === 'cleaning_statuses'
            ? [
                { label: 'Booked', value: '10000000-0000-0000-0000-000000000001' },
                { label: 'Cancelled', value: CANCELLED_CLEANING_STATUS_ID },
              ]
            : (OPTIONS[args.resource] ?? []),
        showSearch: true,
      },
    }))
    useOne.mockReturnValue({
      result: { ...job, cleaning_status_id: '10000000-0000-0000-0000-000000000001' },
      query: { isLoading: false },
    })
    render(<CleaningJobEdit />)

    await waitForSaveEnabled()
    await user.click(screen.getByLabelText('Status'))
    await user.click(await screen.findByTitle('Cancelled'))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(updateCleaningJob).not.toHaveBeenCalled()

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText("Cancel Client One's cleaning job?")).toBeInTheDocument()

    await user.type(screen.getByLabelText('Cancellation reason'), 'Schedule conflict')
    await user.click(screen.getByRole('button', { name: 'Cancel job' }))

    await waitFor(() => {
      expect(vi.mocked(updateCleaningJob)).toHaveBeenCalledWith(
        expect.anything(),
        job.id,
        expect.objectContaining({
          cleaning_status_id: CANCELLED_CLEANING_STATUS_ID,
          cancellation_reason: 'Schedule conflict',
        }),
      )
    })
  })

  it('disables the Cancelled status option when the job is Done', async () => {
    useSelect.mockImplementation((args: { resource: string }) => ({
      selectProps: {
        options:
          args.resource === 'cleaning_statuses'
            ? [
                { label: 'Done', value: DONE_CLEANING_STATUS_ID },
                { label: 'Cancelled', value: CANCELLED_CLEANING_STATUS_ID },
              ]
            : (OPTIONS[args.resource] ?? []),
        showSearch: true,
      },
    }))
    useOne.mockReturnValue({
      result: { ...job, cleaning_status_id: DONE_CLEANING_STATUS_ID },
      query: { isLoading: false },
    })
    render(<CleaningJobEdit />)

    await waitForSaveEnabled()
    await user.click(screen.getByLabelText('Status'))
    const cancelledOption = await screen.findByTitle('Cancelled')
    expect(cancelledOption).toHaveClass('ant-select-item-option-disabled')
  })

  it('allows editing Hours for Booked and Confirmed, and locks Hours for In Progress and Done', async () => {
    useOne.mockReturnValue({
      result: { ...job, cleaning_status_id: CONFIRMED_CLEANING_STATUS_ID },
      query: { isLoading: false },
    })
    const { unmount } = render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    expect(screen.getByLabelText('Hours')).toBeEnabled()
    unmount()

    useOne.mockReturnValue({
      result: { ...job, cleaning_status_id: IN_PROGRESS_CLEANING_STATUS_ID },
      query: { isLoading: false },
    })
    const second = render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    expect(screen.getByLabelText('Hours')).toBeDisabled()
    second.unmount()

    useOne.mockReturnValue({
      result: { ...job, cleaning_status_id: DONE_CLEANING_STATUS_ID },
      query: { isLoading: false },
    })
    render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    expect(screen.getByLabelText('Hours')).toBeDisabled()
  })

  it('displays the latest extended hours when locked and still sends original hours on save', async () => {
    useOne.mockReturnValue({
      result: { ...job, cleaning_status_id: IN_PROGRESS_CLEANING_STATUS_ID },
      query: { isLoading: false },
    })
    useCleaningJobHourDurationsMock.mockReturnValue({
      data: [
        {
          id: 'ext-1',
          cleaning_job_id: 'j1',
          new_hours: 5.5,
          reason: 'Heavy buildup',
          changed_by: null,
          created_at: '2026-12-26T15:00:00Z',
        },
      ],
      isLoading: false,
      error: null,
    })
    render(<CleaningJobEdit />)
    await waitForSaveEnabled()
    expect(screen.getByLabelText('Hours')).toBeDisabled()
    expect(screen.getByLabelText('Hours')).toHaveValue('5.5')

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(updateCleaningJob).toHaveBeenCalledWith(
        {},
        'j1',
        expect.objectContaining({ hours: 4 }),
      )
    })
  })
})
