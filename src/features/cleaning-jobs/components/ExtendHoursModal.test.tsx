import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ExtendHoursModal } from '@/features/cleaning-jobs/components/ExtendHoursModal'

const mutateAsync = vi.fn()
const useCleaningJobHourDurations = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/cleaning-jobs/hooks/useExtendCleaningJobHours', () => ({
  useExtendCleaningJobHours: () => ({ mutateAsync, isPending: false }),
}))
vi.mock('@/features/cleaning-jobs/hooks/useCleaningJobHourDurations', () => ({
  useCleaningJobHourDurations: (...args: unknown[]) =>
    useCleaningJobHourDurations(...args) as unknown,
}))

const JOB = {
  id: 'j1',
  clientName: 'Xavier Ashby',
  schedule: '2026-12-26T13:00:00Z',
  originalHours: 4,
  currentHours: 5.5,
}

beforeEach(() => {
  mutateAsync.mockReset().mockResolvedValue('ext-2')
  useCleaningJobHourDurations.mockReturnValue({
    data: [
      {
        id: 'ext-1',
        cleaning_job_id: 'j1',
        new_hours: 5.5,
        reason: 'Heavy buildup (kitchen / bathrooms / appliances)',
        changed_by: null,
        created_at: '2026-12-26T15:00:00Z',
      },
    ],
    isLoading: false,
    error: null,
  })
})

describe('ExtendHoursModal', () => {
  it('displays original hours, current hours, extension history, and submits a suggested extension + preset reason', async () => {
    const user = userEvent.setup({ delay: null })
    const onClose = vi.fn()

    render(
      <App>
        <ExtendHoursModal job={JOB} timeZone="UTC" onClose={onClose} />
      </App>,
    )

    expect(screen.getByText('Extend hours for Xavier Ashby')).toBeInTheDocument()
    expect(screen.getByText('4 hrs')).toBeInTheDocument()
    expect(screen.getByText('5.5 hrs')).toBeInTheDocument()
    expect(screen.getByText('4 hrs → 5.5 hrs')).toBeInTheDocument()
    expect(screen.getByText('Heavy buildup (kitchen / bathrooms / appliances)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '+1.5 hrs' }))
    expect(screen.getByText('7 hrs')).toBeInTheDocument()

    await user.click(screen.getByLabelText('Reason'))
    await user.click(await screen.findByTitle('Client requested additional areas or tasks'))
    expect(screen.queryByLabelText('Custom reason')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Extend hours' }))

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        jobId: 'j1',
        extendBy: 1.5,
        reason: 'Client requested additional areas or tasks',
        expectedHours: 5.5,
      })
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('shows the custom reason textbox when Custom is selected and submits arbitrary hours', async () => {
    const user = userEvent.setup({ delay: null })
    const onClose = vi.fn()

    render(
      <App>
        <ExtendHoursModal job={JOB} timeZone="UTC" onClose={onClose} />
      </App>,
    )

    await user.type(screen.getByLabelText('Extend by (hours)'), '2.25')
    await user.click(screen.getByLabelText('Reason'))
    await user.click(await screen.findByTitle('Custom'))

    const customBox = await screen.findByLabelText('Custom reason')
    await user.type(customBox, 'Basement flood cleanup')
    await user.click(screen.getByRole('button', { name: 'Extend hours' }))

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        jobId: 'j1',
        extendBy: 2.25,
        reason: 'Basement flood cleanup',
        expectedHours: 5.5,
      })
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
