import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'

const useSelect = vi.fn()
const useInfiniteList = vi.fn()

vi.mock('@/features/cleaning-jobs/components/PreferredStar', () => ({
  PreferredStar: ({ preferred }: { preferred: boolean }) =>
    preferred ? <span aria-label="Preferred cleaner" /> : null,
}))

vi.mock('@/features/cleaning-jobs/hooks/useCleanersHours', () => ({
  useCleanersHours: () => ({ data: undefined, isLoading: false }),
}))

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
  useList: () => ({ query: { isLoading: false }, result: { data: [] } }),
  useInfiniteList: (args: unknown) => useInfiniteList(args) as unknown,
}))
vi.mock('@/features/cleaning-jobs/hooks/useCreateCleaningJob', () => ({
  useCreateCleaningJob: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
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
  await userEvent.click(await screen.findByRole('button', { name: /New client/ }))
}

describe('CleaningJobCreate: new client', () => {
  it('offers a New client item in the client dropdown', async () => {
    render(<CleaningJobCreate />)
    await userEvent.type(screen.getByLabelText('Client'), 'Acme Corp')
    expect(await screen.findByRole('button', { name: /New client/ })).toBeInTheDocument()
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
    // Types eight fields, so it needs more than the default 5 seconds when the suite runs in parallel.
  }, 15000)

  it('returns to the existing-client fields when "Use an existing client" is clicked', async () => {
    render(<CleaningJobCreate />)
    await enroll('Acme Corp')
    await userEvent.click(await screen.findByRole('button', { name: /Use an existing client/ }))

    expect(await screen.findByLabelText('Contact')).toBeDisabled()
    expect(screen.getByLabelText('Property')).toBeDisabled()
    expect(screen.getByLabelText('Client')).toBeEnabled()
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Address line 1')).not.toBeInTheDocument()
  })
})

describe('CleaningJobCreate: new contact and property under an existing client', () => {
  beforeEach(() => {
    useInfiniteList.mockImplementation((args: { resource: string }) => ({
      query: {
        data: {
          pages: [
            {
              data:
                args.resource === 'clients'
                  ? [{ id: 'cl1', name: 'Xavier Ashby' }]
                  : args.resource === 'properties'
                    ? [
                        {
                          id: 'p1',
                          address_line_1: '1 Main St',
                          address_line_2: null,
                          city: 'Edmonton',
                          province_state: 'AB',
                        },
                      ]
                    : [],
            },
          ],
        },
        hasNextPage: false,
        isFetchingNextPage: false,
        isFetching: false,
        fetchNextPage: vi.fn(),
      },
    }))
  })

  async function chooseClient() {
    await userEvent.click(screen.getByLabelText('Client'))
    await userEvent.click(await screen.findByTitle('Xavier Ashby'))
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeEnabled()
    })
  }

  it('adds a new contact from the Contact dropdown, and returns to the picker', async () => {
    render(<CleaningJobCreate />)
    await chooseClient()
    await userEvent.click(screen.getByLabelText('Contact'))
    await userEvent.click(await screen.findByRole('button', { name: /New contact/ }))

    // Prefilled from the chosen client's name.
    expect(await screen.findByLabelText('First name')).toHaveValue('Xavier')
    expect(screen.getByLabelText('Last name')).toHaveValue('Ashby')
    expect(screen.getByLabelText('Contact number')).toBeInTheDocument()
    expect(screen.queryByLabelText('Contact')).not.toBeInTheDocument()
    // The client stays chosen, and the property picker is still there.
    expect(screen.getByLabelText('Property')).toBeEnabled()

    await userEvent.click(screen.getByRole('button', { name: /Pick an existing contact/ }))
    expect(await screen.findByLabelText('Contact')).toBeEnabled()
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument()
  })

  it('previews the chosen existing property in Google Maps', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    render(<CleaningJobCreate />)
    await chooseClient()
    const preview = screen.getByRole('button', { name: /Preview in Google Maps/ })
    expect(preview).toBeDisabled()

    await userEvent.click(screen.getByLabelText('Property'))
    await userEvent.click(await screen.findByTitle('1 Main St, Edmonton, AB'))
    await vi.waitFor(() => {
      expect(preview).toBeEnabled()
    })

    await userEvent.click(preview)
    expect(open).toHaveBeenCalledWith(
      'https://www.google.com/maps/search/?api=1&query=1%20Main%20St%2C%20Edmonton%2C%20AB',
      '_blank',
      'noopener,noreferrer',
    )
    open.mockRestore()
  })

  it('adds a new property from the Property dropdown, and returns to the picker', async () => {
    render(<CleaningJobCreate />)
    await chooseClient()
    await userEvent.click(screen.getByLabelText('Property'))
    await userEvent.click(await screen.findByRole('button', { name: /New property/ }))

    expect(await screen.findByLabelText('Address line 1')).toBeInTheDocument()
    expect(screen.getByLabelText('Square feet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Preview in Google Maps/ })).toBeDisabled()
    expect(screen.queryByLabelText('Property')).not.toBeInTheDocument()
    // The contact picker is unchanged.
    expect(screen.getByLabelText('Contact')).toBeEnabled()

    await userEvent.click(screen.getByRole('button', { name: /Pick an existing property/ }))
    expect(await screen.findByLabelText('Property')).toBeEnabled()
    expect(screen.queryByLabelText('Address line 1')).not.toBeInTheDocument()
  })
})
