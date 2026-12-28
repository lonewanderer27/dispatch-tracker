import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerCreate } from '@/features/cleaners/pages/CleanerCreate'

const createCleanerWithCompanies = vi.fn()
const invalidate = vi.fn()
const navigate = vi.fn()
const { messageError } = vi.hoisted(() => ({ messageError: vi.fn() }))

// The error toast comes from App.useApp(); the test checks what it is asked to show.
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
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'America/Edmonton', isLoaded: true }),
}))

vi.mock('@/features/cleaners/api/createCleanerWithCompanies', () => ({
  createCleanerWithCompanies: (...args: unknown[]) =>
    createCleanerWithCompanies(...args) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@refinedev/antd', () => ({
  Create: ({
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
  useInvalidate: () => invalidate,
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))

beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  createCleanerWithCompanies.mockResolvedValue('k9')
})

async function fillName() {
  await userEvent.type(screen.getByLabelText('First name'), 'Tina')
  await userEvent.type(screen.getByLabelText('Last name'), 'Moran')
}

async function fillRequired(hours = '40') {
  await fillName()
  await userEvent.type(screen.getByLabelText('Hours'), hours)
}

describe('CleanerCreate', () => {
  it('saves the cleaner and its companies in one call, then refreshes and returns to the list', async () => {
    render(<CleanerCreate />)
    expect(screen.getByText('Cleaner details')).toBeInTheDocument()
    expect(screen.getByText('Capacity hours')).toBeInTheDocument()
    await fillRequired()
    await userEvent.click(screen.getByRole('combobox', { name: 'Add company' }))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Add company' }))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(createCleanerWithCompanies).toHaveBeenCalledTimes(1)
    expect(createCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        first_name: 'Tina',
        last_name: 'Moran',
        company_ids: ['co1', 'co2'],
        hours: 40,
      }),
    )
    expect(invalidate).toHaveBeenCalledWith({ resource: 'cleaners', invalidates: ['list'] })
  })

  it('saves a custom started working at date for a selected company', async () => {
    render(<CleanerCreate />)
    await fillRequired()
    await userEvent.click(screen.getByRole('combobox', { name: 'Add company' }))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))

    const startedInput = screen.getByLabelText('Started working at The Tidy Team')
    await userEvent.clear(startedInput)
    await userEvent.type(startedInput, '2026-01-15')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(createCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        company_ids: ['co1'],
        company_started_at: { co1: '2026-01-15T19:00:00.000Z' },
      }),
    )
  })

  it('saves a cleaner with no companies', async () => {
    render(<CleanerCreate />)
    await fillRequired()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(createCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        company_ids: [],
        hours: 40,
        effectiveTo: null,
      }),
    )
  })

  it('saves initial capacity hours and effective dates when entered', async () => {
    render(<CleanerCreate />)
    await fillName()
    expect(screen.getByLabelText('Effective from')).toBeEnabled()

    await userEvent.type(screen.getByLabelText('Hours'), '40')
    await userEvent.clear(screen.getByLabelText('Effective from'))
    await userEvent.type(screen.getByLabelText('Effective from'), '2027-01-01')
    await userEvent.type(screen.getByLabelText('Effective until'), '2027-06-30')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(createCleanerWithCompanies).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        hours: 40,
        effectiveFrom: '2027-01-01',
        effectiveTo: '2027-06-30',
      }),
    )
  })

  it('requires capacity hours before saving', async () => {
    render(<CleanerCreate />)
    await fillName()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Enter a whole number of hours (0 or more)')).toBeInTheDocument()
    expect(createCleanerWithCompanies).not.toHaveBeenCalled()
  })

  it('stays on the form and shows the error when the save is refused', async () => {
    createCleanerWithCompanies.mockRejectedValueOnce(
      new Error('new row violates row-level security'),
    )
    render(<CleanerCreate />)
    await fillRequired()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('new row violates row-level security')
    })
    expect(navigate).not.toHaveBeenCalled()
    expect(invalidate).not.toHaveBeenCalled()
  })
})
