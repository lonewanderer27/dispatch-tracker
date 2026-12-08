import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ClientList } from '@/features/clients/pages/ClientList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { ClientListRow, ClientProperty } from '@/types/db'

const useTable = vi.fn()
const useClientProperties = vi.fn<
  (ids: string[]) => { properties: ClientProperty[]; isLoaded: boolean }
>(() => ({ properties: [], isLoaded: false }))

vi.mock('@/features/clients/hooks/useClientProperties', () => ({
  useClientProperties: (ids: string[]) => useClientProperties(ids),
}))

vi.mock('@/features/clients/components/DeleteClientButton', () => ({
  DeleteClientButton: () => <button type="button">delete</button>,
}))

vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  EditButton: () => <button type="button">edit</button>,
  useTable: (options: unknown) => useTable(options) as unknown,
}))

const rows: ClientListRow[] = [
  {
    id: 'c1',
    name: 'Xavier Ashby',
    company_id: 'co1',
    companies: { name: 'The Tidy Team', color_motif: 'red' },
    preferred_cleaners: [
      {
        cleaner_id: 'k2',
        cleaners: { id: 'k2', first_name: 'Zed', middle_name: null, last_name: 'Adams' },
      },
      {
        cleaner_id: 'k1',
        cleaners: { id: 'k1', first_name: 'Amy', middle_name: 'Lee', last_name: 'Brown' },
      },
      { cleaner_id: 'k9', cleaners: null },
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

describe('ClientList', () => {
  it('asks for the company and the preferred cleaners with each client', () => {
    useTable.mockReturnValue({ tableProps: { dataSource: rows, pagination: false } })
    render(
      <MemoryRouter>
        <ClientList />
      </MemoryRouter>,
    )
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({
        meta: {
          select:
            '*, companies(name, color_motif), preferred_cleaners(cleaner_id, cleaners(id, first_name, middle_name, last_name)), contacts(id, first_name, last_name, contact_no, messenger_link, whatsapp)',
        },
      }),
    )
  })

  it('shows each client preferred cleaners in name order, and a dash when there are none', () => {
    useTable.mockReturnValue({ tableProps: { dataSource: rows, pagination: false } })
    render(
      <MemoryRouter>
        <ClientList />
      </MemoryRouter>,
    )
    expect(screen.getByRole('columnheader', { name: 'Preferred cleaners' })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /Xavier Ashby/ })
    // Each tag is drawn twice (once hidden, for measuring), so compare the distinct names.
    const names = within(first)
      // Exact tag text: a contact line such as "Amy Adams, 0400 000 001" also holds "Adams".
      .getAllByText(/^(Zed Adams|Amy Lee Brown)$/)
      .map((tag) => tag.textContent)
    expect([...new Set(names)]).toEqual(['Amy Lee Brown', 'Zed Adams'])
    const second = screen.getByRole('row', { name: /Yara Bexley/ })
    // The contacts column of this client also shows a dash, so there are two.
    expect(within(second).getAllByText('-')).toHaveLength(2)
  })

  it('shows each client company as a pill in the company colour', () => {
    useTable.mockReturnValue({ tableProps: { dataSource: rows, pagination: false } })
    render(
      <MemoryRouter>
        <ClientList />
      </MemoryRouter>,
    )
    const first = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(first).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    const second = screen.getByRole('row', { name: /Yara Bexley/ })
    expect(within(second).getByText('Total Home Care')).toHaveClass('ant-tag-cyan')
  })

  it('shows a search box and searches the client name and its contacts', () => {
    useTable.mockReturnValue({
      tableProps: { dataSource: rows, pagination: false },
      searchFormProps: {},
    })
    render(
      <MemoryRouter>
        <ClientList />
      </MemoryRouter>,
    )
    expect(screen.getByRole('textbox', { name: 'Search clients or contacts' })).toBeInTheDocument()
    const { onSearch } = useTable.mock.lastCall?.[0] as {
      onSearch: (values: { q?: string }) => unknown
    }
    expect(onSearch({ q: 'harbour' })).toEqual([
      {
        key: 'search-0',
        operator: 'or',
        value: [
          { field: 'name', operator: 'contains', value: 'harbour' },
          { field: 'contact_search', operator: 'contains', value: 'harbour' },
        ],
      },
    ])
  })

  it('shows each client contacts with name, number, WhatsApp and Messenger, and a dash when there are none', () => {
    useTable.mockReturnValue({ tableProps: { dataSource: rows, pagination: false } })
    render(
      <MemoryRouter>
        <ClientList />
      </MemoryRouter>,
    )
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
})

const mainStreet: ClientProperty = {
  id: 'p1',
  client_id: 'c1',
  property_type_id: 't1',
  sqft: null,
  address_line_1: '1 Main St',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0N3',
  country_code: 'CA',
  parking_instructions: null,
  summary_address: '1 Main St, Edmonton, AB, T5J 0N3, CA',
}

describe('ClientList properties', () => {
  it('asks for the properties of the clients on the page in one call', () => {
    useTable.mockReturnValue({
      tableProps: { dataSource: rows, pagination: false },
      searchFormProps: {},
    })
    render(
      <MemoryRouter>
        <ClientList />
      </MemoryRouter>,
    )
    expect(useClientProperties).toHaveBeenLastCalledWith(['c1', 'c2'])
  })

  it('shows each client its own addresses, and "No properties" when it has none', () => {
    useTable.mockReturnValue({
      tableProps: { dataSource: rows, pagination: false },
      searchFormProps: {},
    })
    useClientProperties.mockReturnValue({ properties: [mainStreet], isLoaded: true })
    render(
      <MemoryRouter>
        <ClientList />
      </MemoryRouter>,
    )
    expect(screen.getByRole('columnheader', { name: 'Properties' })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(first).getByText('1 Main St, Edmonton, AB, T5J 0N3, CA')).toBeInTheDocument()
    const second = screen.getByRole('row', { name: /Yara Bexley/ })
    expect(within(second).getByText('No properties')).toBeInTheDocument()
  })
})

describe('ClientList after a reload', () => {
  it('shows the same page after a reload at the same URL', () => {
    useTable.mockClear()
    const { first, second } = renderTwiceAtUrl(<ClientList />, '/clients?q=kit&current=2')
    expect(second).toBe(first)
    const options = new Set(useTable.mock.calls.map((call) => JSON.stringify(call[0])))
    expect(options.size).toBe(1)
  })
})
