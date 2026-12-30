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
// Not used yet; T3C-F47 adds a cleaner list that reads through useList.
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

// Company and cleaning type still use useSelect.
const SELECT_OPTIONS: Record<string, { label: string; value: string }[]> = {
  companies: [
    { label: 'The Tidy Team', value: 'co1' },
    { label: 'Maids in Pink', value: 'co2' },
  ],
  cleaning_types: [{ label: 'Deep', value: 'ct1' }],
}

// Records for the infinite lists. The label functions read these fields.
const RECORDS: Record<string, object[]> = {
  clients: [{ id: 'cl1', name: 'Xavier Ashby' }],
  contacts: [{ id: 'k1', first_name: 'Pat', last_name: 'Lee', contact_no: '780-555-0100' }],
  properties: [
    {
      id: 'p1',
      address_line_1: '12 Maple Ridge Crescent',
      address_line_2: null,
      city: 'Edmonton',
      province_state: 'AB',
    },
  ],
}

interface ListArgs {
  resource: string
  filters?: unknown
  queryOptions?: { enabled?: boolean }
}

function lastListArgsFor(resource: string): ListArgs | undefined {
  return useInfiniteList.mock.calls
    .map(([args]) => args as ListArgs)
    .filter((args) => args.resource === resource)
    .at(-1)
}

let user: ReturnType<typeof userEvent.setup>

beforeEach(() => {
  user = userEvent.setup({ delay: null })
  useSelect.mockImplementation((args: { resource: string }) => ({
    selectProps: { options: SELECT_OPTIONS[args.resource] ?? [], showSearch: true },
  }))
  useInfiniteList.mockImplementation((args: { resource: string }) => ({
    query: {
      data: { pages: [{ data: RECORDS[args.resource] ?? [] }] },
      hasNextPage: false,
      isFetchingNextPage: false,
      isFetching: false,
      fetchNextPage: vi.fn(),
    },
  }))
})

async function choose(label: string, option: string) {
  await user.click(screen.getByLabelText(label))
  await user.click(await screen.findByTitle(option))
}
/** The section divider with this text. Throws when the page does not show it, so a test fails clearly. */
function dividerNamed(text: string): Element {
  const node = Array.from(document.querySelectorAll('.ant-divider-inner-text')).find(
    (item) => item.textContent === text,
  )
  if (!node) throw new Error(`no divider named ${text}`)
  return node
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
      'Hours',
      'Total rate (CAD)',
      'Notes',
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    expect(screen.getByText('Times are in America/Edmonton.')).toBeInTheDocument()
  })

  it('puts Property, its map preview and Pets under Job details, after Client and Contact', () => {
    render(<CleaningJobCreate />)
    const client = dividerNamed('Client')
    const details = dividerNamed('Job details')
    const follows = (before: Node, after: Node) =>
      Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(client, screen.getByLabelText('Contact'))).toBe(true)
    expect(follows(screen.getByLabelText('Contact'), details)).toBe(true)
    expect(follows(details, screen.getByLabelText('Property'))).toBe(true)
    expect(follows(details, screen.getByRole('button', { name: /Preview in Google Maps/ }))).toBe(
      true,
    )
    expect(follows(details, screen.getByLabelText('Pets'))).toBe(true)
    expect(follows(screen.getByLabelText('Property'), screen.getByLabelText('Pets'))).toBe(true)
    expect(follows(screen.getByLabelText('Total rate (CAD)'), screen.getByLabelText('Pets'))).toBe(
      true,
    )
    expect(follows(screen.getByLabelText('Pets'), screen.getByLabelText('Notes'))).toBe(true)
  })

  it('starts with Contact and Property disabled', () => {
    render(<CleaningJobCreate />)
    expect(screen.getByLabelText('Contact')).toBeDisabled()
    expect(screen.getByLabelText('Property')).toBeDisabled()
    expect(screen.getByLabelText('Client')).toBeEnabled()
  })

  it('enables Contact and Property once a client is chosen, and limits them to that client', async () => {
    render(<CleaningJobCreate />)
    await choose('Client', 'Xavier Ashby')
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeEnabled()
    })
    expect(screen.getByLabelText('Property')).toBeEnabled()
    const expected = [{ field: 'client_id', operator: 'eq', value: 'cl1' }]
    expect(lastListArgsFor('contacts')?.filters).toEqual(expected)
    expect(lastListArgsFor('properties')?.filters).toEqual(expected)
    expect(lastListArgsFor('contacts')?.queryOptions?.enabled).toBe(true)
  })

  it('does not load contacts or properties before a client is chosen', () => {
    render(<CleaningJobCreate />)
    expect(lastListArgsFor('contacts')?.queryOptions?.enabled).toBe(false)
    expect(lastListArgsFor('properties')?.queryOptions?.enabled).toBe(false)
  })

  it('lists only the clients of the chosen company', async () => {
    render(<CleaningJobCreate />)
    expect(lastListArgsFor('clients')?.filters).toEqual([])
    await choose('Company', 'The Tidy Team')
    await vi.waitFor(() => {
      expect(lastListArgsFor('clients')?.filters).toEqual([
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
    await choose('Company', 'Maids in Pink')
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeDisabled()
    })
    expect(screen.getByLabelText('Property')).toBeDisabled()
  })

  it('unselects a client with the clear button, which also clears Contact and Property', async () => {
    render(<CleaningJobCreate />)
    await choose('Client', 'Xavier Ashby')
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeEnabled()
    })
    const clientField = screen.getByLabelText('Client').closest('.ant-select')
    const clear = clientField?.querySelector('.ant-select-clear')
    if (!clear) throw new Error('clear button not found')
    await user.click(clear)
    await vi.waitFor(() => {
      expect(screen.getByLabelText('Contact')).toBeDisabled()
    })
    expect(screen.getByLabelText('Property')).toBeDisabled()
    expect(screen.getByText('Search client by name')).toBeInTheDocument()
  })

  it('sends the typed text to the server, and drops it when the dropdown closes', async () => {
    render(<CleaningJobCreate />)
    await user.click(screen.getByLabelText('Client'))
    await user.type(screen.getByLabelText('Client'), 'Ash')
    await vi.waitFor(() => {
      expect(lastListArgsFor('clients')?.filters).toEqual([
        { field: 'name', operator: 'contains', value: 'Ash' },
      ])
    })
    // Click outside the select, which closes the dropdown the way a user does.
    await user.click(document.body)
    await vi.waitFor(() => {
      expect(lastListArgsFor('clients')?.filters).toEqual([])
    })
  })
})
