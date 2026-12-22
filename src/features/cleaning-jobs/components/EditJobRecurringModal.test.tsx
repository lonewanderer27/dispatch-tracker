import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { saveJobRecurringSettings } from '@/features/cleaning-jobs/api/saveJobRecurringSettings'
import { EditJobRecurringModal } from '@/features/cleaning-jobs/components/EditJobRecurringModal'

const invalidate = vi.fn()
const invalidateQueries = vi.fn()
const messageSuccess = vi.fn()
const messageError = vi.fn()

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/features/cleaning-jobs/api/saveJobRecurringSettings', () => ({
  saveJobRecurringSettings: vi.fn(),
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidate,
}))
vi.mock('@refinedev/antd', () => ({
  useSelect: () => ({
    selectProps: {
      options: [
        { label: 'Recurring', value: 'rt-1' },
        { label: 'Weekly', value: 'rt-2' },
      ],
    },
  }),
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
      disabled,
      value,
      onChange,
    }: {
      id?: string
      disabled?: boolean
      value?: { format: (fmt: string) => string }
      onChange?: (next: unknown) => void
    }) => (
      <input
        id={id}
        disabled={disabled}
        value={value ? value.format('YYYY-MM-DD') : ''}
        onChange={(event) => {
          onChange?.(event.target.value ? dayjs(event.target.value) : null)
        }}
      />
    ),
    App: {
      ...antd.App,
      useApp: () => ({ message: { success: messageSuccess, error: messageError } }),
    },
  }
})

describe('EditJobRecurringModal', () => {
  beforeEach(() => {
    vi.mocked(saveJobRecurringSettings).mockReset()
    vi.mocked(saveJobRecurringSettings).mockResolvedValue(undefined)
    invalidate.mockReset()
    invalidate.mockResolvedValue(undefined)
    invalidateQueries.mockReset()
    invalidateQueries.mockResolvedValue(undefined)
    messageSuccess.mockReset()
    messageError.mockReset()
  })

  it('saves selected recurring type for a one-time job and invalidates cleaning jobs', async () => {
    const onClose = vi.fn()
    render(<EditJobRecurringModal jobId="j1" currentRecurring={null} onClose={onClose} />)

    await userEvent.click(screen.getByLabelText('Recurring'))
    await userEvent.click(await screen.findByTitle('Weekly'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(saveJobRecurringSettings).toHaveBeenCalledWith(
        {},
        {
          jobId: 'j1',
          recurringTypeId: 'rt-2',
          effectiveFrom: null,
          effectiveTo: null,
        },
      )
    })
    expect(invalidateQueries).toHaveBeenCalled()
    expect(invalidate).toHaveBeenCalledWith({
      resource: 'cleaning_jobs',
      invalidates: ['list', 'detail'],
    })
    expect(messageSuccess).toHaveBeenCalledWith('Recurring settings saved')
    expect(onClose).toHaveBeenCalled()
  })

  it('pre-fills existing recurring settings and clears effective dates when cleared', async () => {
    const onClose = vi.fn()
    render(
      <EditJobRecurringModal
        jobId="j1"
        currentRecurring={{
          id: 'r1',
          recurring_type_id: 'rt-2',
          effective_period: '[2026-01-01,2026-04-01)',
          next_cleaning_job_id: null,
          recurring_types: { id: 'rt-2', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
        }}
        onClose={onClose}
      />,
    )

    expect(screen.getByLabelText('Effective from')).toHaveValue('2026-01-01')
    expect(screen.getByLabelText('Effective until')).toHaveValue('2026-03-31')

    const clear = document.querySelector('.ant-select-clear')
    expect(clear).not.toBeNull()
    if (clear) await userEvent.click(clear)
    expect(screen.getByLabelText('Effective from')).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(saveJobRecurringSettings).toHaveBeenCalledWith(
        {},
        {
          jobId: 'j1',
          recurringTypeId: null,
          effectiveFrom: null,
          effectiveTo: null,
        },
      )
    })
  })

  it('blocks saving when Effective until is before Effective from or when an invalid date is entered', async () => {
    const onClose = vi.fn()
    render(
      <EditJobRecurringModal
        jobId="j1"
        currentRecurring={{
          id: 'r1',
          recurring_type_id: 'rt-2',
          effective_period: null,
          next_cleaning_job_id: null,
          recurring_types: { id: 'rt-2', code: 'weekly', name: 'Weekly', color_motif: 'cyan' },
        }}
        onClose={onClose}
      />,
    )

    fireEvent.change(screen.getByLabelText('Effective from'), { target: { value: '2026-05-01' } })
    fireEvent.change(screen.getByLabelText('Effective until'), { target: { value: '2026-04-01' } })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('End date cannot be before start date')).toBeInTheDocument()
    expect(saveJobRecurringSettings).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Effective until'), { target: { value: 'not-a-date' } })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Enter a valid end date')).toBeInTheDocument()
    expect(saveJobRecurringSettings).not.toHaveBeenCalled()
  })

  it('shows an error alert and toast and stays open when saveJobRecurringSettings rejects', async () => {
    vi.mocked(saveJobRecurringSettings).mockRejectedValueOnce(new Error('permission denied'))
    const onClose = vi.fn()
    render(<EditJobRecurringModal jobId="j1" currentRecurring={null} onClose={onClose} />)

    await userEvent.click(screen.getByLabelText('Recurring'))
    await userEvent.click(await screen.findByTitle('Weekly'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('permission denied')
    expect(messageError).toHaveBeenCalledWith('permission denied')
    expect(onClose).not.toHaveBeenCalled()

    // Clearing or editing a field clears the banner so the user can retry cleanly
    fireEvent.change(screen.getByLabelText('Effective from'), { target: { value: '2026-12-01' } })
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
  })
})
