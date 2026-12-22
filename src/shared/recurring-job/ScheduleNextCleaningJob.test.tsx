import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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
    vi.mocked(scheduleNextCleaningJob).mockReset()
    invalidate.mockReset()
    invalidate.mockResolvedValue(undefined)
    invalidateQueries.mockReset()
    invalidateQueries.mockResolvedValue(undefined)
  })

  it('pre-fills suggested next date for weekly, schedules, and renders edit link', async () => {
    vi.mocked(scheduleNextCleaningJob).mockResolvedValueOnce('new-job-99')
    const onScheduled = vi.fn()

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
        />
      </MemoryRouter>,
    )

    expect(screen.getByLabelText('Next date and time')).toHaveValue('2026-01-17 09:00')
    await userEvent.click(screen.getByRole('button', { name: /Schedule next clean/ }))

    await waitFor(() => {
      expect(scheduleNextCleaningJob).toHaveBeenCalledWith(
        {},
        { sourceJobId: 'job-1', schedule: '2026-01-17T09:00:00.000Z' },
      )
    })
    expect(onScheduled).toHaveBeenCalledWith('new-job-99')
    expect(await screen.findByRole('link', { name: /Edit next cleaning job/i })).toHaveAttribute(
      'href',
      '/cleaning-jobs/edit/new-job-99',
    )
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
})
