import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { RecurringJobCheckRecord } from '@/shared/recurring-job/recurringTypes'
import { ScheduleNextJobModal } from '@/shared/recurring-job/ScheduleNextJobModal'

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => vi.fn(),
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

const record: RecurringJobCheckRecord = {
  id: 'r1',
  cleaning_job_id: 'j1',
  recurring_type_id: 'rt-w',
  effective_period: '[2026-12-01,2027-03-31]',
  next_cleaning_job_id: null,
  recurring_types: { id: 'rt-w', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
  cleaning_jobs: {
    id: 'j1',
    schedule: '2026-12-20T16:00:00Z',
    clients: { name: 'Marlow Fenwick' },
  },
}

describe('ScheduleNextJobModal', () => {
  it('stays closed when record is null', () => {
    render(
      <MemoryRouter>
        <ScheduleNextJobModal record={null} timeZone="UTC" canSchedule onClose={vi.fn()} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows summary context, recurring tag, and Close button when record is present', async () => {
    const onClose = vi.fn()
    render(
      <MemoryRouter>
        <ScheduleNextJobModal record={record} timeZone="UTC" canSchedule onClose={onClose} />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('dialog', { name: 'Schedule next recurring clean' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Weekly')).toBeInTheDocument()
    expect(screen.getByText(/Marlow Fenwick/)).toBeInTheDocument()

    const closeButtons = screen.getAllByRole('button', { name: 'Close' })
    const closeButton = closeButtons.at(-1)
    expect(closeButton).toBeDefined()
    if (closeButton) await userEvent.click(closeButton)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
