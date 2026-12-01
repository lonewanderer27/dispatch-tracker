import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'

const useSelect = vi.fn()
const useInfiniteList = vi.fn()

vi.mock('@refinedev/antd', () => ({
  Create: ({ children, title }: { children: ReactNode; title?: string }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
  useSelect: (args: unknown) => useSelect(args) as unknown,
}))
vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: [] } }),
  useInfiniteList: (args: unknown) => useInfiniteList(args) as unknown,
}))
vi.mock('@/features/cleaning-jobs/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({
    timeZone: 'America/Edmonton',
    isLoaded: true,
    save: vi.fn(),
    isSaving: false,
  }),
}))

// Companies, cleaning types and property types use useSelect.
const SELECT_OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [{ label: 'The Tidy Team', value: 'co1' }],
  cleaning_types: [{ label: 'Deep', value: 'ct1' }],
  property_types: [{ label: 'House', value: 'pt1' }],
}

beforeEach(() => {
  useSelect.mockImplementation((args: { resource: string }) => ({
    selectProps: { options: SELECT_OPTIONS[args.resource] ?? [], showSearch: true },
  }))
  // No clients at all, so any client search finds nothing and offers to enroll a new client.
  useInfiniteList.mockImplementation(() => ({
    query: {
      data: { pages: [{ data: [] }] },
      hasNextPage: false,
      isFetchingNextPage: false,
      isFetching: false,
      fetchNextPage: vi.fn(),
    },
  }))
})

async function enroll(name: string) {
  await userEvent.type(screen.getByLabelText('Client'), name)
  await userEvent.click(await screen.findByRole('button', { name: `Enroll new client "${name}"` }))
}

describe('CleaningJobCreate: new client', () => {
  it('offers to enroll the typed name when the search finds no client', async () => {
    render(<CleaningJobCreate />)
    await userEvent.type(screen.getByLabelText('Client'), 'Acme Corp')
    expect(
      await screen.findByRole('button', { name: 'Enroll new client "Acme Corp"' }),
    ).toBeInTheDocument()
  })

  it('splits the typed name into first and last name and shows the new-client fields', async () => {
    render(<CleaningJobCreate />)
    await enroll('Acme Corp')

    expect(await screen.findByLabelText('First name')).toHaveValue('Acme')
    expect(screen.getByLabelText('Last name')).toHaveValue('Corp')
    for (const label of [
      'Contact number',
      'Property type',
      'Square feet',
      'Address line 1',
      'Address line 2',
      'City',
      'Province / state',
      'Postal code',
      'Country code',
      'Parking instructions',
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    // The existing-client pickers are gone, and the new client has one name, not a contact name.
    expect(screen.queryByLabelText('Client')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Contact')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Property')).not.toBeInTheDocument()
    expect(screen.getAllByLabelText('First name')).toHaveLength(1)
    expect(screen.getAllByLabelText('Last name')).toHaveLength(1)
  })

  it('puts a single typed word in the first name and asks for the last name', async () => {
    render(<CleaningJobCreate />)
    await enroll('Acme')
    expect(await screen.findByLabelText('First name')).toHaveValue('Acme')
    expect(screen.getByLabelText('Last name')).toHaveValue('')
  })

  it('upper-cases the country code as it is typed', async () => {
    render(<CleaningJobCreate />)
    await enroll('Acme Corp')
    await userEvent.type(await screen.findByLabelText('Country code'), 'ca')
    expect(screen.getByLabelText('Country code')).toHaveValue('CA')
  })

  it('keeps Preview in Google Maps disabled until the address is complete, then opens the map', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    render(<CleaningJobCreate />)
    await enroll('Acme Corp')

    const preview = await screen.findByRole('button', { name: /Preview in Google Maps/ })
    expect(preview).toBeDisabled()

    await userEvent.type(screen.getByLabelText('Address line 1'), '1 Main St')
    await userEvent.type(screen.getByLabelText('City'), 'Edmonton')
    await userEvent.type(screen.getByLabelText('Province / state'), 'AB')
    await userEvent.type(screen.getByLabelText('Postal code'), 'T5J 0N3')
    expect(preview).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Country code'), 'ca')
    await vi.waitFor(() => {
      expect(preview).toBeEnabled()
    })

    await userEvent.click(preview)
    expect(open).toHaveBeenCalledWith(
      'https://www.google.com/maps/search/?api=1&query=1%20Main%20St%2C%20Edmonton%2C%20AB%2C%20T5J%200N3%2C%20CA',
      '_blank',
      'noopener,noreferrer',
    )
    open.mockRestore()
  })

  it('returns to the existing-client fields when "Choose an existing client instead" is clicked', async () => {
    render(<CleaningJobCreate />)
    await enroll('Acme Corp')
    await userEvent.click(
      await screen.findByRole('button', { name: 'Choose an existing client instead' }),
    )

    expect(await screen.findByLabelText('Contact')).toBeDisabled()
    expect(screen.getByLabelText('Property')).toBeDisabled()
    expect(screen.getByLabelText('Client')).toBeEnabled()
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Address line 1')).not.toBeInTheDocument()
  })
})
