import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ClientList } from '@/features/clients/pages/ClientList'
import type { ClientListRow, ClientProperty } from '@/types/db'

const useClients = vi.fn()
const useClientProperties = vi.fn<
  (ids: string[]) => { properties: ClientProperty[]; isLoaded: boolean }
>(() => ({ properties: [], isLoaded: false }))

vi.mock('@/features/clients/hooks/useClients', () => ({
  useClients: (query: unknown) => useClients(query) as unknown,
}))

vi.mock('@/features/clients/hooks/useClientProperties', () => ({
  useClientProperties: (ids: string[]) => useClientProperties(ids),
}))

vi.mock('@/features/clients/components/DeleteClientButton', () => ({
  DeleteClientButton: () => <button type="button">delete</button>,
}))

vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: companies } }),
}))

vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  EditButton: () => <button type="button">edit</button>,
}))

// Company ids are UUIDs, as in the database: the URL only keeps UUIDs.
const CO1 = 'a1b2c3d4-0000-4000-8000-0000000000c1'
const CO2 = 'a1b2c3d4-0000-4000-8000-0000000000c2'
const companies = [
  { id: CO1, name: 'The Tidy Team' },
  { id: CO2, name: 'Total Home Care' },
]

const rows: ClientListRow[] = [
  {
    id: 'c1',
    name: 'Xavier Ashby',
    company_id: 'co1',
    companies: { name: 'The Tidy Team', color_motif: 'red' },
    preferred_cleaners: [
      {
        cleaner_id: 'k1',
        cleaners: { id: 'k1', first_name: 'Amy', middle_name: 'Lee', last_name: 'Brown' },
      },
    ],
    contacts: [
      {
        id: 'k1',
        first_name: 'Zoe',
        last_name: 'Young',
        contact_no: '0400 000 002',
        messenger_link: null,
        whatsapp: '+61 400 000 002',
      },
      {
        id: 'k2',
        first_name: 'Amy',
        last_name: 'Adams',
        contact_no: '0400 000 001',
        messenger_link: 'https://m.me/amy',
        whatsapp: null,
      },
    ],
  },
  {
    id: 'c2',
    name: 'Yara Bexley',
    company_id: 'co2',
    companies: { name: 'Total Home Care', color_motif: 'cyan' },
    preferred_cleaners: [],
    contacts: [],
  },
]

/** Shows the URL query so a test can see what a click or a search wrote. */
function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{location.search}</div>
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ClientList />
      <LocationProbe />
    </MemoryRouter>,
  )
}

function location() {
  return screen.getByTestId('location').textContent
}

beforeEach(() => {
  vi.clearAllMocks()
  useClientProperties.mockReturnValue({ properties: [], isLoaded: false })
  useClients.mockReturnValue({ data: { rows, total: rows.length }, isFetching: false, error: null })
})

describe('ClientList', () => {
  it('asks for the page of the URL query, with the default sort and size', () => {
    renderAt('/clients')
    expect(useClients).toHaveBeenLastCalledWith({
      search: '',
      companyIds: [],
      sortBy: 'name',
      sortDir: 'asc',
      page: 1,
      pageSize: 10,
    })
  })

  it('asks for the page of the URL query when the URL has a search, sort and page', () => {
    renderAt('/clients?q=harbour&sort=company&dir=desc&page=3&size=25')
    expect(useClients).toHaveBeenLastCalledWith({
      search: 'harbour',
      companyIds: [],
      sortBy: 'company',
      sortDir: 'desc',
      page: 3,
      pageSize: 25,
    })
  })

  it('asks for the clients of the companies in the URL', () => {
    renderAt('/clients?company=a1b2c3d4-0000-4000-8000-000000000001')
    expect(useClients).toHaveBeenLastCalledWith(
      expect.objectContaining({ companyIds: ['a1b2c3d4-0000-4000-8000-000000000001'] }),
    )
  })

  it('shows each client contacts with name, number, WhatsApp and Messenger, and a dash when there are none', () => {
    renderAt('/clients')
    expect(screen.getByRole('columnheader', { name: 'Contact' })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(first).getByText('Amy Adams')).toBeInTheDocument()
    expect(within(first).getByText('Zoe Young')).toBeInTheDocument()
    expect(within(first).getByText('0400 000 001')).toBeInTheDocument()
    expect(within(first).getByText('+61 400 000 002')).toBeInTheDocument()
    expect(within(first).getByText('https://m.me/amy')).toBeInTheDocument()
    const second = screen.getByRole('row', { name: /Yara Bexley/ })
    expect(within(second).getAllByText('-').length).toBeGreaterThan(0)
  })

  it('shows each client company as a pill in the company colour', () => {
    renderAt('/clients')
    const first = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(first).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    const second = screen.getByRole('row', { name: /Yara Bexley/ })
    expect(within(second).getByText('Total Home Care')).toHaveClass('ant-tag-cyan')
  })

  it('asks for the properties of the clients on the page in one call', () => {
    renderAt('/clients')
    expect(useClientProperties).toHaveBeenLastCalledWith(['c1', 'c2'])
  })

  it('writes the search into the URL on Enter, from the first page', async () => {
    renderAt('/clients?page=4')
    const search = screen.getByRole('textbox', { name: 'Search clients or contacts' })
    await userEvent.type(search, '  harbour {Enter}')
    expect(location()).toBe('?q=harbour')
  })

  it('goes to the next page and writes the page into the URL', async () => {
    useClients.mockReturnValue({ data: { rows, total: 30 }, isFetching: false, error: null })
    renderAt('/clients')
    await userEvent.click(screen.getByRole('listitem', { name: 'Next Page' }))
    expect(location()).toBe('?page=2')
  })

  it('sorts by company when its header is clicked, and writes the sort into the URL', async () => {
    renderAt('/clients')
    await userEvent.click(screen.getByRole('columnheader', { name: /Company/ }))
    expect(location()).toBe('?sort=company')
  })

  it('says what it searched for when nothing matches, and clears the filters', async () => {
    useClients.mockReturnValue({ data: { rows: [], total: 0 }, isFetching: false, error: null })
    renderAt('/clients?q=zzz')
    expect(screen.getByText('No clients match "zzz"')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('')
  })
})
