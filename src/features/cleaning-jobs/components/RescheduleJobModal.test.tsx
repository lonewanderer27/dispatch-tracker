import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import dayjs from 'dayjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'

const mutateAsync = vi.fn()
const navigate = vi.fn()

vi.mock('@/features/cleaning-jobs/hooks/useRescheduleCleaningJob', () => ({
  useRescheduleCleaningJob: () => ({ mutateAsync, isPending: false }),
}))
vi.mock('react-router', () => ({
  useNavigate: () => navigate,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    DatePicker: ({
      id,
      value,
      onChange,
    }: {
      id?: string
      value?: dayjs.Dayjs | null
      onChange?: (val: dayjs.Dayjs | null) => void
    }) => (
      <input
        id={id}
        aria-label="New date and time"
        value={value ? value.format('YYYY-MM-DD HH:mm') : ''}
        onChange={(e) => {
          onChange?.(e.target.value ? dayjs(e.target.value) : null)
        }}
      />
    ),
  }
})

describe('RescheduleJobModal', () => {
  beforeEach(() => {
    mutateAsync.mockReset()
    navigate.mockReset()
  })

  it('rejects past dates and submits future dates to create a Booked job', async () => {
    mutateAsync.mockResolvedValue('j-new')
    const onClose = vi.fn()
    const user = userEvent.setup({ delay: null })

    render(
      <App>
        <RescheduleJobModal
          job={{ id: 'j-old', clientName: 'Xavier Ashby', schedule: '2026-12-20T16:00:00Z' }}
          timeZone="UTC"
          onClose={onClose}
        />
      </App>,
    )

    const input = screen.getByLabelText('New date and time')
    fireEvent.change(input, { target: { value: '2020-01-01 10:00' } })
    await user.click(screen.getByRole('button', { name: /Reschedule/ }))
    expect(
      await screen.findByText('Rescheduled date and time cannot be in the past'),
    ).toBeInTheDocument()
    expect(mutateAsync).not.toHaveBeenCalled()

    fireEvent.change(input, { target: { value: '2099-02-01 10:00' } })
    await user.click(screen.getByRole('button', { name: /Reschedule/ }))

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        sourceJobId: 'j-old',
        schedule: '2099-02-01T10:00:00.000Z',
        timeZone: 'UTC',
      })
    })
    expect(onClose).toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith('/cleaning-jobs/edit/j-new')
  })

  it('shows the error banner if the reschedule RPC fails', async () => {
    mutateAsync.mockRejectedValue(
      new Error('This cancelled cleaning job has already been rescheduled'),
    )
    const user = userEvent.setup({ delay: null })

    render(
      <App>
        <RescheduleJobModal
          job={{ id: 'j-old', clientName: 'Xavier Ashby', schedule: '2026-12-20T16:00:00Z' }}
          timeZone="UTC"
          onClose={vi.fn()}
        />
      </App>,
    )

    fireEvent.change(screen.getByLabelText('New date and time'), {
      target: { value: '2099-02-01 10:00' },
    })
    await user.click(screen.getByRole('button', { name: /Reschedule/ }))

    expect(
      await screen.findByText('This cancelled cleaning job has already been rescheduled'),
    ).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })
})
