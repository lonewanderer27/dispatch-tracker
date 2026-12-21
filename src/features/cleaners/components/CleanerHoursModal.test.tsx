import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerHoursModal } from '@/features/cleaners/components/CleanerHoursModal'
import type { CleanerListRow } from '@/types/db'

const setCleanerHours = vi.fn()
const invalidate = vi.fn()
const { messageSuccess, messageError } = vi.hoisted(() => ({
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@/features/cleaners/api/setCleanerHours', () => ({
  setCleanerHours: (...args: unknown[]) => setCleanerHours(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidate,
}))
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  const { useState } = await import('react')
  const { default: dayjs } = await import('dayjs')
  return {
    ...antd,
    DatePicker: ({
      id,
      value,
      onChange,
      placeholder,
      disabled,
    }: {
      id?: string
      value?: Dayjs | null
      onChange?: (value: Dayjs | null) => void
      placeholder?: string
      disabled?: boolean
    }) => {
      const [text, setText] = useState(value ? value.format('YYYY-MM-DD') : '')
      return (
        <input
          id={id}
          placeholder={placeholder}
          disabled={disabled}
          value={text}
          onChange={(event) => {
            const raw = event.target.value.trim()
            setText(raw)
            if (!raw) {
              onChange?.(null)
            } else if (/^\d{4}-\d{2}-\d{2}$/.test(raw) && dayjs(raw).isValid()) {
              onChange?.(dayjs(raw))
            }
          }}
        />
      )
    },
    App: {
      ...antd.App,
      useApp: () => ({ message: { success: messageSuccess, error: messageError } }),
    },
  }
})

const cleanerWithHours: CleanerListRow = {
  id: 'k1',
  first_name: 'Aimee',
  middle_name: null,
  last_name: 'Calloway',
  company_cleaners: [],
  cleaners_hours: [
    { id: 'h1', hours: 40, effective_period: '[2026-01-01,)' },
    { id: 'h2', hours: 32, effective_period: '[2027-01-01,)' },
  ],
}

const cleanerWithoutHours: CleanerListRow = {
  id: 'k2',
  first_name: 'Amy',
  middle_name: null,
  last_name: 'Brown',
  company_cleaners: [],
  cleaners_hours: [],
}

beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  setCleanerHours.mockResolvedValue('h3')
})

describe('CleanerHoursModal', () => {
  it('shows current capacity, recorded periods, and pre-fills today as start date', async () => {
    const onClose = vi.fn()
    render(<CleanerHoursModal cleaner={cleanerWithHours} todayIso="2026-12-21" onClose={onClose} />)

    expect(screen.getByText('Capacity hours')).toBeInTheDocument()
    expect(screen.getByText('Aimee Calloway')).toBeInTheDocument()
    expect(screen.getByText('Current capacity')).toBeInTheDocument()
    expect(screen.getAllByText('40 hrs').length).toBeGreaterThan(0)
    expect(screen.getByText('Current')).toBeInTheDocument()
    expect(screen.getByText('Upcoming')).toBeInTheDocument()
    expect(screen.getByLabelText('Hours')).toHaveValue('40')
    expect(screen.getByLabelText('Effective from')).toHaveValue('2026-12-21')

    await userEvent.clear(screen.getByLabelText('Hours'))
    await userEvent.type(screen.getByLabelText('Hours'), '35')
    await userEvent.click(screen.getByRole('button', { name: 'Save hours' }))

    await waitFor(() => {
      expect(setCleanerHours).toHaveBeenCalledWith(
        {},
        {
          cleanerId: 'k1',
          hours: 35,
          effectiveFrom: '2026-12-21',
          effectiveTo: null,
        },
      )
    })
    expect(invalidate).toHaveBeenCalledWith({
      resource: 'cleaners',
      invalidates: ['list', 'detail'],
    })
    expect(messageSuccess).toHaveBeenCalledWith('Updated capacity hours for Aimee Calloway')
    expect(onClose).toHaveBeenCalled()
  })

  it('allows setting a bounded effective period with an end date', async () => {
    const onClose = vi.fn()
    render(
      <CleanerHoursModal cleaner={cleanerWithoutHours} todayIso="2026-12-21" onClose={onClose} />,
    )

    expect(screen.getByText('Not set')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Hours'), '20')
    await userEvent.clear(screen.getByLabelText('Effective from'))
    await userEvent.type(screen.getByLabelText('Effective from'), '2027-01-01')
    await userEvent.type(screen.getByLabelText('Effective until'), '2027-01-15')
    await userEvent.click(screen.getByRole('button', { name: 'Save hours' }))

    await waitFor(() => {
      expect(setCleanerHours).toHaveBeenCalledWith(
        {},
        {
          cleanerId: 'k2',
          hours: 20,
          effectiveFrom: '2027-01-01',
          effectiveTo: '2027-01-15',
        },
      )
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('rejects an end date before the start date', async () => {
    render(
      <CleanerHoursModal cleaner={cleanerWithoutHours} todayIso="2026-12-21" onClose={vi.fn()} />,
    )

    await userEvent.type(screen.getByLabelText('Hours'), '20')
    await userEvent.type(screen.getByLabelText('Effective until'), '2026-12-01')
    await userEvent.click(screen.getByRole('button', { name: 'Save hours' }))

    expect(
      await screen.findByText('Effective until cannot be before effective from'),
    ).toBeInTheDocument()
    expect(setCleanerHours).not.toHaveBeenCalled()
  })

  it('stays open and shows the error when saving fails', async () => {
    setCleanerHours.mockRejectedValueOnce(new Error('Permission denied'))
    const onClose = vi.fn()
    render(<CleanerHoursModal cleaner={cleanerWithHours} todayIso="2026-12-21" onClose={onClose} />)

    await userEvent.click(screen.getByRole('button', { name: 'Save hours' }))

    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('Permission denied')
    })
    expect(onClose).not.toHaveBeenCalled()
  })
})
