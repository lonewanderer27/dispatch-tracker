import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dayjs } from 'dayjs'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyCleanerCreate } from '@/features/cleaners/pages/CompanyCleanerCreate'

const linkCleanerCompanies = vi.fn()
const invalidate = vi.fn()
const navigate = vi.fn()
const useSelect = vi.fn()
const { messageError } = vi.hoisted(() => ({ messageError: vi.fn() }))

vi.mock('@/features/cleaners/api/linkCleanerCompanies', () => ({
  linkCleanerCompanies: (...args: unknown[]) => linkCleanerCompanies(...args) as unknown,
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
  useSelect: (options: { resource: string }) => useSelect(options) as unknown,
}))
vi.mock('@refinedev/core', () => ({
  useInvalidate: () => invalidate,
}))
vi.mock('react-router', () => ({ useNavigate: () => navigate }))

const options = {
  cleaners: [{ label: 'Tina Moran', value: 'k1' }],
  companies: [
    { label: 'The Tidy Team', value: 'co1' },
    { label: 'Maids in Pink', value: 'co2' },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  invalidate.mockResolvedValue(undefined)
  linkCleanerCompanies.mockResolvedValue(undefined)
  useSelect.mockImplementation((args: { resource: 'cleaners' | 'companies' }) => ({
    selectProps: { options: options[args.resource] },
    query: {
      data:
        args.resource === 'companies'
          ? {
              data: [
                { id: 'co1', name: 'The Tidy Team', color_motif: 'red' },
                { id: 'co2', name: 'Maids in Pink', color_motif: 'magenta' },
              ],
            }
          : undefined,
    },
  }))
})

describe('CompanyCleanerCreate', () => {
  it('searches cleaners by first, middle or last name', () => {
    render(<CompanyCleanerCreate />)
    const cleanerArgs = useSelect.mock.calls
      .map(([args]) => args as { resource: string; onSearch?: (value: string) => unknown })
      .find((args) => args.resource === 'cleaners')
    expect(cleanerArgs?.onSearch?.('')).toEqual([])
    expect(cleanerArgs?.onSearch?.('Moran')).toEqual([
      {
        operator: 'or',
        value: [
          { field: 'first_name', operator: 'contains', value: 'Moran' },
          { field: 'middle_name', operator: 'contains', value: 'Moran' },
          { field: 'last_name', operator: 'contains', value: 'Moran' },
        ],
      },
    ])
  })

  it('links chosen companies in one call without changing hours when blank', async () => {
    render(<CompanyCleanerCreate />)

    await userEvent.click(screen.getByLabelText('Cleaner'))
    await userEvent.click(await screen.findByTitle('Tina Moran'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Add company' }))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Add company' }))
    await userEvent.click(await screen.findByTitle('Maids in Pink'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(linkCleanerCompanies).toHaveBeenCalledWith(
      {},
      {
        cleanerId: 'k1',
        companyIds: ['co1', 'co2'],
        companyStartedAt: {
          co1: expect.any(String) as string,
          co2: expect.any(String) as string,
        },
        hours: null,
        effectiveFrom: null,
        effectiveTo: null,
      },
    )
    expect(invalidate).toHaveBeenCalledWith({
      resource: 'cleaners',
      invalidates: ['list', 'detail'],
    })
  })

  it('saves optional capacity hours and effective dates alongside company links', async () => {
    render(<CompanyCleanerCreate />)

    await userEvent.click(screen.getByLabelText('Cleaner'))
    await userEvent.click(await screen.findByTitle('Tina Moran'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Add company' }))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))
    await userEvent.type(screen.getByLabelText('Capacity hours'), '30')
    await userEvent.clear(screen.getByLabelText('Effective from'))
    await userEvent.type(screen.getByLabelText('Effective from'), '2027-03-01')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(linkCleanerCompanies).toHaveBeenCalledWith(
      {},
      {
        cleanerId: 'k1',
        companyIds: ['co1'],
        companyStartedAt: { co1: expect.any(String) as string },
        hours: 30,
        effectiveFrom: '2027-03-01',
        effectiveTo: null,
      },
    )
  })

  it('saves a custom started working at date alongside company links', async () => {
    render(<CompanyCleanerCreate />)

    await userEvent.click(screen.getByLabelText('Cleaner'))
    await userEvent.click(await screen.findByTitle('Tina Moran'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Add company' }))
    await userEvent.click(await screen.findByTitle('The Tidy Team'))

    const startedInput = screen.getByLabelText('Started working at The Tidy Team')
    await userEvent.clear(startedInput)
    await userEvent.type(startedInput, '2026-01-15')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cleaners')
    })
    expect(linkCleanerCompanies).toHaveBeenCalledWith(
      {},
      {
        cleanerId: 'k1',
        companyIds: ['co1'],
        companyStartedAt: { co1: '2026-01-15T19:00:00.000Z' },
        hours: null,
        effectiveFrom: null,
        effectiveTo: null,
      },
    )
  })

  it('does not save until a company is chosen', async () => {
    render(<CompanyCleanerCreate />)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Choose at least one company')).toBeInTheDocument()
    expect(linkCleanerCompanies).not.toHaveBeenCalled()
  })
})
