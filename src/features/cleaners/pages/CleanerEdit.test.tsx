import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerEdit } from '@/features/cleaners/pages/CleanerEdit'

const updateCleanerWithCompanies = vi.fn()
const useOne = vi.fn()
const invalidate = vi.fn()
const navigate = vi.fn()
const { messageError } = vi.hoisted(() => ({ messageError: vi.fn() }))

// The cleaner as the page loads it: Ada is linked to The Tidy Team only.
const cleaner = {
  id: 'k1',
  first_name: 'Ada',
  middle_name: null,
  last_name: 'Lovelace',
  company_cleaners: [{ company_id: 'co1', created_at: '2026-01-15T19:00:00+00:00' }],
  cleaners_hours: [{ id: 'h1', hours: 40, effective_period: '[2020-01-01,)' }],
}

vi.mock('@/features/cleaners/api/updateCleanerWithCompanies', () => ({
  updateCleanerWithCompanies: (...args: unknown[]) =>
    updateCleanerWithCompanies(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'America/Edmonton', isLoaded: true }),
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
      disabled,
      placeholder,
      'aria-label': ariaLabel,
    }: {
      id?: string
      value?: Dayjs | null
      onChange?: (value: Dayjs | null) => void
      disabled?: boolean
      placeholder?: string
      'aria-label'?: string
    }) => {
      const [text, setText] = useState(value ? value.format('YYYY-MM-DD') : '')
      return (
        <input
          id={id}
          aria-label={ariaLabel}
          disabled={disabled}
          placeholder={placeholder}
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
    App: { ...antd.App, useApp: () => ({ message: { error: messageError } }) },
  }
})
vi.mock('@refinedev/antd', () => ({
  Edit: ({
    children,
    saveButtonProps,
  }: {
    children: ReactNode
    saveButtonProps: { onClick: () => void }
  }) => (
    <div>
      {children}
      <button onClick={saveButtonProps.onClick}>Save</button>
    </div>
  ),
  useSelect: () => ({
    selectProps: {
      options: [
        { label: 'The Tidy Team', value: 'co1' },
        { label: 'Maids in Pink', value: 'co2' },
      ],
    },
    query: {
      data: {
        data: [
          { id: 'co1', name: 'The Tidy Team', color_motif: 'red' },
          { id: 'co2', name: 'Maids in Pink', color_motif: 'magenta' },
        ],
      },
    },
  }),
}))
vi.mock('@refinedev/core', () => ({
  useOne: () => useOne() as unknown,
  useInvalidate: () => invalidate,
}))
vi.mock('react-router', () => ({
  useNavigate: () => navigate,
  useParams: () => ({ id: 'k1' }),
}))

beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  updateCleanerWithCompanies.mockResolvedValue(undefined)
  useOne.mockReturnValue({ result: cleaner, query: { isLoading: false } })
})

describe('CleanerEdit', () => {
  it("shows the cleaner's current companies as selected with their started dates", () => {
    render(<CleanerEdit />)
    expect(screen.getByText('Cleaner details')).toBeInTheDocument()
    expect(screen.getByText('Capacity hours')).toBeInTheDocument()
    expect(screen.getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    expect(screen.getByLabelText('Started working at The Tidy Team')).toHaveValue('2026-01-15')
    expect(screen.queryByText('Maids in Pink')).not.toBeInTheDocument()
  })

  it('omits company_started_at when existing company start dates are unchanged', async () => {
    render(<CleanerEdit />)
    await userEvent.clear(screen.getByLabelText('First name'))
    await userEvent.type(screen.getByLabelText('First name'), 'Ada2')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(updateCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 'k1',
        first_name: 'Ada2',
        company_ids: ['co1'],
        company_started_at: undefined,
      }),
    )
  })

  it('sends company_started_at when an existing company start date is changed', async () => {
    render(<CleanerEdit />)
    const startedInput = screen.getByLabelText('Started working at The Tidy Team')
    await userEvent.clear(startedInput)
    await userEvent.type(startedInput, '2025-12-01')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(updateCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 'k1',
        company_ids: ['co1'],
        company_started_at: { co1: '2025-12-01T19:00:00.000Z' },
      }),
    )
  })

  it('saves the companies left after removing one and adding another', async () => {
    render(<CleanerEdit />)

    await userEvent.click(screen.getByRole('button', { name: 'Remove The Tidy Team' }))

    await userEvent.click(screen.getByRole('combobox', { name: 'Add company' }))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(updateCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 'k1',
        first_name: 'Ada',
        last_name: 'Lovelace',
        company_ids: ['co2'],
        hours: null,
        effectiveFrom: null,
        effectiveTo: null,
      }),
    )
    expect(invalidate).toHaveBeenCalledWith({
      resource: 'cleaners',
      invalidates: ['list', 'detail'],
    })
  })

  it('stays on the page and shows the error when the save is refused', async () => {
    updateCleanerWithCompanies.mockRejectedValueOnce(
      new Error('Cleaner k1 not found or not allowed to change'),
    )
    render(<CleanerEdit />)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('Cleaner k1 not found or not allowed to change')
    })
    expect(navigate).not.toHaveBeenCalled()
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('shows recorded periods and sends new capacity hours when entered', async () => {
    render(<CleanerEdit />)
    expect(screen.getByText('Recorded periods')).toBeInTheDocument()
    expect(screen.getByText('40 hrs')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Change hours'), '32')
    await userEvent.clear(screen.getByLabelText('Effective from'))
    await userEvent.type(screen.getByLabelText('Effective from'), '2027-02-01')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(updateCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 'k1',
        hours: 32,
        effectiveFrom: '2027-02-01',
        effectiveTo: null,
      }),
    )
  })

  it('requires capacity hours when the cleaner has no recorded periods yet', async () => {
    useOne.mockReturnValue({
      result: { ...cleaner, cleaners_hours: [] },
      query: { isLoading: false },
    })
    render(<CleanerEdit />)

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Enter a whole number of hours (0 or more)')).toBeInTheDocument()
    expect(updateCleanerWithCompanies).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText('Hours'), '36')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(updateCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        id: 'k1',
        hours: 36,
      }),
    )
  })
})
