import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'
import { scheduleNextCleaningJob } from '@/shared/recurring-job/scheduleNextJob'

const invalidate = vi.fn()
const invalidateQueries = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/recurring-job/scheduleNextJob', () => ({
  scheduleNextCleaningJob: vi.fn(),
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidate,
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries }),
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const { default: dayjs } = await import('dayjs')
  return {
    ...antd,
    DatePicker: ({
      id,
      value,
      onChange,
    }: {
      id?: string
      value?: Dayjs
      onChange?: (next: Dayjs | null) => void
    }) => (
      <input
        id={id}
        value={value ? value.format('YYYY-MM-DD HH:mm') : ''}
        onChange={(event) => {
          onChange?.(event.target.value ? dayjs(event.target.value) : null)
        }}
      />
    ),
  }
})

describe('ScheduleNextCleaningJob', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date('2026-01-11T12:00:00.000Z'))
    vi.mocked(scheduleNextCleaningJob).mockReset()
    invalidate.mockReset()
    invalidate.mockResolvedValue(undefined)
    invalidateQueries.mockReset()
    invalidateQueries.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('pre-fills suggested next date for weekly, schedules, and renders edit link', async () => {
    vi.mocked(scheduleNextCleaningJob).mockResolvedValueOnce('new-job-99')
    const onScheduled = vi.fn()
    const onEditNavigate = vi.fn()

    render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          clientName="Ada Lovelace"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule
          onScheduled={onScheduled}
          onEditNavigate={onEditNavigate}
        />
      </MemoryRouter>,
    )

    expect(screen.getByLabelText('Next date and time')).toHaveValue('2026-01-17 09:00')
    await userEvent.click(screen.getByRole('button', { name: /Schedule next clean/ }))

    await waitFor(() => {
      expect(scheduleNextCleaningJob).toHaveBeenCalledWith(
        {},
        { sourceJobId: 'job-1', schedule: '2026-01-17T09:00:00.000Z', timeZone: 'UTC' },
      )
    })
    expect(onScheduled).toHaveBeenCalledWith('new-job-99')
    const editLink = await screen.findByRole('link', { name: /Edit next cleaning job/i })
    expect(editLink).toHaveAttribute('href', '/cleaning-jobs/edit/new-job-99')
    await userEvent.click(editLink)
    expect(onEditNavigate).toHaveBeenCalledTimes(1)
  })

  it('advances an old recurring job to the next future date instead of suggesting a past date', () => {
    vi.setSystemTime(new Date('2026-12-22T12:00:00.000Z'))
    render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-old"
          sourceSchedule="2026-09-25T09:00:00.000Z"
          clientName="Marlow Fenwick"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule
        />
      </MemoryRouter>,
    )

    expect(screen.getByLabelText('Next date and time')).toHaveValue('2026-12-25 09:00')
    expect(screen.queryByText(/cannot be in the past/i)).not.toBeInTheDocument()
  })

  it('validates against past dates, invalid dates, and dates not after the current job, blocking submit', async () => {
    vi.setSystemTime(new Date('2026-12-22T12:00:00.000Z'))
    render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-12-20T09:00:00.000Z"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod="[2026-12-01,2026-12-25]"
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule
        />
      </MemoryRouter>,
    )

    // Suggested date is 2026-12-27 (outside [2026-12-01,2026-12-25]) and warns that overriding extends it
    expect(
      await screen.findByText(
        /Scheduling will extend the effective period to include Dec 27, 2026/i,
      ),
    ).toBeInTheDocument()

    // Past date triggers form error and blocks submission
    fireEvent.change(screen.getByLabelText('Next date and time'), {
      target: { value: '2026-12-10 09:00' },
    })
    await userEvent.click(screen.getByRole('button', { name: /Schedule next clean/ }))
    expect(await screen.findByText('Next date and time cannot be in the past')).toBeInTheDocument()
    expect(scheduleNextCleaningJob).not.toHaveBeenCalled()

    // Invalid date triggers form error and blocks submission
    fireEvent.change(screen.getByLabelText('Next date and time'), {
      target: { value: 'not-a-date' },
    })
    await userEvent.click(screen.getByRole('button', { name: /Schedule next clean/ }))
    expect(await screen.findByText('Enter a valid date and time')).toBeInTheDocument()
    expect(scheduleNextCleaningJob).not.toHaveBeenCalled()
  })

  it('rejects a future date that is not after a future source cleaning job', async () => {
    vi.setSystemTime(new Date('2026-12-22T12:00:00.000Z'))
    render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-future"
          sourceSchedule="2026-12-30T09:00:00.000Z"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule
        />
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText('Next date and time'), {
      target: { value: '2026-12-28 09:00' },
    })
    await userEvent.click(screen.getByRole('button', { name: /Schedule next clean/ }))
    expect(
      await screen.findByText('Next date and time must be after the current cleaning job'),
    ).toBeInTheDocument()
    expect(scheduleNextCleaningJob).not.toHaveBeenCalled()
  })

  it('leaves date empty for recurring and requires choosing one', async () => {
    render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          recurringType={{ id: 'rt-r', code: 'recurring', name: 'Recurring', color_motif: 'gold' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule
        />
      </MemoryRouter>,
    )

    expect(screen.getByLabelText('Next date and time')).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: /Schedule next clean/ }))
    expect(await screen.findByText('Choose the next date and time')).toBeInTheDocument()
    expect(scheduleNextCleaningJob).not.toHaveBeenCalled()
  })

  it('shows link to existing next job when already scheduled', () => {
    render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId="job-2"
          timeZone="UTC"
          canSchedule
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('The next cleaning job is already scheduled.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Edit next cleaning job/i })).toHaveAttribute(
      'href',
      '/cleaning-jobs/edit/job-2',
    )
  })

  it('shows an error alert if scheduling fails and hides the form when canSchedule is false', async () => {
    vi.mocked(scheduleNextCleaningJob).mockRejectedValueOnce(new Error('Already scheduled'))
    const { rerender } = render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule
        />
      </MemoryRouter>,
    )

    await userEvent.click(screen.getByRole('button', { name: /Schedule next clean/ }))
    expect(await screen.findByText('Already scheduled')).toBeInTheDocument()

    rerender(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule={false}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText('No next cleaning job scheduled yet.')).toBeInTheDocument()
  })

  it('hides the redundant summary block when showSummary is false', () => {
    render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          clientName="Ada Lovelace"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod="[2026-01-01,2026-03-31]"
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule
          showSummary={false}
        />
      </MemoryRouter>,
    )

    expect(screen.queryByText('Weekly')).not.toBeInTheDocument()
    expect(screen.queryByText(/Ada Lovelace/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Next date and time')).toBeInTheDocument()
  })

  it('renders afterScheduledAction after scheduling and secondaryAction when canSchedule is false', async () => {
    vi.mocked(scheduleNextCleaningJob).mockResolvedValueOnce('new-job-101')
    const { unmount } = render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule
          afterScheduledAction={<button type="button">Continue to invoice</button>}
        />
      </MemoryRouter>,
    )

    await userEvent.click(screen.getByRole('button', { name: /Schedule next clean/ }))
    expect(await screen.findByRole('button', { name: 'Continue to invoice' })).toBeInTheDocument()

    unmount()

    render(
      <MemoryRouter>
        <ScheduleNextCleaningJob
          sourceJobId="job-1"
          sourceSchedule="2026-01-10T09:00:00.000Z"
          recurringType={{ id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' }}
          effectivePeriod={null}
          nextCleaningJobId={null}
          timeZone="UTC"
          canSchedule={false}
          secondaryAction={<button type="button">Dismiss</button>}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('No next cleaning job scheduled yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument()
  })
})
