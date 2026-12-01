import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'

const useSelect = vi.fn()

vi.mock('@refinedev/antd', () => ({
  Create: ({ children, title }: { children: ReactNode; title?: string }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
  useSelect: (args: unknown) => useSelect(args) as unknown,
}))
// Not used yet; T3C-F47 adds a cleaner list that reads through useList.
vi.mock('@refinedev/core', () => ({ useList: () => ({ result: { data: [] } }) }))
vi.mock('@/features/cleaning-jobs/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({
    timeZone: 'America/Edmonton',
    isLoaded: true,
    save: vi.fn(),
    isSaving: false,
  }),
}))

const OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [
    { label: 'The Tidy Team', value: 'co1' },
    { label: 'Total Home Care', value: 'co2' },
  ],
  cleaning_types: [{ label: 'Deep', value: 'ct1' }],
  clients: [{ label: 'Xavier Ashby', value: 'cl1' }],
  contacts: [{ label: 'Pat Lee', value: 'k1' }],
  properties: [{ label: '12 Maple Ridge Crescent, Edmonton, AB', value: 'p1' }],
}

interface SelectArgs {
  resource: string
  filters?: unknown
  queryOptions?: { enabled?: boolean }
}

function lastArgsFor(resource: string): SelectArgs | undefined {
  return useSelect.mock.calls
    .map(([args]) => args as SelectArgs)
    .filter((args) => args.resource === resource)
    .at(-1)
}

beforeEach(() => {
  useSelect.mockImplementation((args: { resource: string }) => ({
    selectProps: { options: OPTIONS[args.resource] ?? [], showSearch: true },
  }))
})

async function choose(label: string, option: string) {
  await userEvent.click(screen.getByLabelText(label))
  await userEvent.click(await screen.findByTitle(option))
}

describe('CleaningJobCreate', () => {
  it('shows every field and the time zone the date is in', () => {
    render(<CleaningJobCreate />)
    for (const label of [
      'Date and time',
      'Company',
      'Cleaning type',
      'Client',
      'Contact',
      'Property',
      'Estimated hours',
      'Rate (CAD)',
      'Notes',
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    expect(screen.getByText('Times are in America/Edmonton.')).toBeInTheDocument()
  })

  it('starts with Contact and Property disabled and no Save button', () => {
    render(<CleaningJobCreate />)
    expect(screen.getByLabelText('Contact')).toBeDisabled()
    expect(screen.getByLabelText('Property')).toBeDisabled()
    expect(screen.getByLabelText('Client')).toBeEnabled()
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()
  })

  it('enables Contact and Property once a client is chosen, and limits them to that client', async () => {
    render(<CleaningJobCreate />)
    await choose('Client', 'Xavier Ashby')
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeEnabled()
    })
    expect(screen.getByLabelText('Property')).toBeEnabled()
    const expected = [{ field: 'client_id', operator: 'eq', value: 'cl1' }]
    expect(lastArgsFor('contacts')?.filters).toEqual(expected)
    expect(lastArgsFor('properties')?.filters).toEqual(expected)
    expect(lastArgsFor('contacts')?.queryOptions?.enabled).toBe(true)
  })

  it('does not load contacts or properties before a client is chosen', () => {
    render(<CleaningJobCreate />)
    expect(lastArgsFor('contacts')?.queryOptions?.enabled).toBe(false)
    expect(lastArgsFor('properties')?.queryOptions?.enabled).toBe(false)
  })

  it('lists only the clients of the chosen company', async () => {
    render(<CleaningJobCreate />)
    expect(lastArgsFor('clients')?.filters).toEqual([])
    await choose('Company', 'The Tidy Team')
    await vi.waitFor(() => {
      expect(lastArgsFor('clients')?.filters).toEqual([
        { field: 'company_id', operator: 'eq', value: 'co1' },
      ])
    })
  })

  it('clears the client and disables Contact and Property when the company changes', async () => {
    render(<CleaningJobCreate />)
    await choose('Company', 'The Tidy Team')
    await choose('Client', 'Xavier Ashby')
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeEnabled()
    })
    await choose('Company', 'Total Home Care')
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeDisabled()
    })
    expect(screen.getByLabelText('Property')).toBeDisabled()
  })
})
