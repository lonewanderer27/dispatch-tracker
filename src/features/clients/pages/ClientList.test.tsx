import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { MemoryRouter, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ClientList } from '@/features/clients/pages/ClientList'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import type { ClientListRow, ClientProperty } from '@/types/db'

const useClients = vi.fn()
const useClientProperties = vi.fn<
  (ids: string[]) => { properties: ClientProperty[]; isLoaded: boolean }
>(() => ({ properties: [], isLoaded: false }))
const fetchDoneJobsForClient = vi.fn()
const fetchInvoicesForCleaningJobs = vi.fn()
const accessMock = vi.hoisted(() => ({ canCreateInvoice: false }))

vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/invoice-prefill/useJobInvoicePrefillOptions', () => ({
  useJobInvoicePrefillOptions: () => ({
    isLoaded: true,
    userCompanyId: 'b0000000-0000-0000-0000-000000000001',
    worksForCompanyIds: ['b0000000-0000-0000-0000-000000000003'],
  }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
vi.mock('@/shared/invoice-check/fetchInvoicesForCleaningJobs', () => ({
  fetchInvoicesForCleaningJobs: (...args: unknown[]) =>
    fetchInvoicesForCleaningJobs(...args) as unknown,
}))
vi.mock('@/features/clients/api/fetchDoneJobsForClient', () => ({
  fetchDoneJobsForClient: (...args: unknown[]) => fetchDoneJobsForClient(...args) as unknown,
}))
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
  useCan: () => ({ data: { can: accessMock.canCreateInvoice } }),
}))

vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ShowButton: ({ recordItemId }: { recordItemId?: string }) => (
    <a href={`/clients/show/${recordItemId ?? ''}`}>show</a>
  ),
  EditButton: () => <button type="button">edit</button>,
}))

// Company ids are UUIDs, as in the database: the URL only keeps UUIDs.
const CO1 = 'a1b2c3d4-0000-4000-8000-0000000000c1'
const CO2 = 'a1b2c3d4-0000-4000-8000-0000000000c2'
const companies = [
  { id: CO1, name: 'The Tidy Team' },
  { id: CO2, name: 'Maids in Pink' },
]

const rows: ClientListRow[] = [
  {
    id: 'c1',
    name: 'Xavier Ashby',
    company_id: 'co1',
    created_at: '2026-11-01T10:00:00+00:00',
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
    created_at: '2026-12-05T14:30:00+00:00',
    companies: { name: 'Maids in Pink', color_motif: 'magenta' },
    preferred_cleaners: [],
    contacts: [],
  },
]

/** Shows the URL query so a test can see what a click or a search wrote. */
function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{location.search}</div>
}

function PathProbe() {
  const location = useLocation()
  return <div data-testid="path">{`${location.pathname}${location.search}`}</div>
}

function renderAt(url: string) {
  return render(
    <App>
      <MemoryRouter initialEntries={[url]}>
        <ClientList />
        <LocationProbe />
        <PathProbe />
      </MemoryRouter>
    </App>,
  )
}

function location() {
  return screen.getByTestId('location').textContent
}

beforeEach(() => {
  vi.clearAllMocks()
  accessMock.canCreateInvoice = false
  fetchDoneJobsForClient.mockResolvedValue([])
  fetchInvoicesForCleaningJobs.mockResolvedValue([])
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
    expect(within(second).getByText('Maids in Pink')).toHaveClass('ant-tag-magenta')
  })

  it('asks for the properties of the clients on the page in one call', () => {
    renderAt('/clients')
    expect(useClientProperties).toHaveBeenLastCalledWith(['c1', 'c2'])
  })

  it('offers a View link for each client row and links the client name to View Client', () => {
    renderAt('/clients')
    const first = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(first).getByRole('link', { name: 'Xavier Ashby' })).toHaveAttribute(
      'href',
      '/clients/show/c1',
    )
    expect(within(first).getByRole('link', { name: 'show' })).toHaveAttribute(
      'href',
      '/clients/show/c1',
    )
  })

  it('pins the Name column left and the Actions column right', () => {
    renderAt('/clients')
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveClass(
      'ant-table-cell-fix-left',
    )
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toHaveClass(
      'ant-table-cell-fix-right',
    )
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

  it('shows the Created column and sorts by it when clicked', async () => {
    renderAt('/clients')
    expect(screen.getByRole('columnheader', { name: /Created/ })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(first).getByText('Nov 1, 2026')).toBeInTheDocument()
    const second = screen.getByRole('row', { name: /Yara Bexley/ })
    expect(within(second).getByText('Dec 5, 2026')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('columnheader', { name: /Created/ }))
    expect(location()).toBe('?sort=created_at')
  })

  it('says what it searched for when nothing matches, and clears the filters', async () => {
    useClients.mockReturnValue({ data: { rows: [], total: 0 }, isFetching: false, error: null })
    renderAt('/clients?q=zzz')
    expect(screen.getByText('No clients match "zzz"')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('')
  })

  it('checks Done jobs of a client before invoicing and lists matching drafts in the modal', async () => {
    const job1 = 'e3000000-0000-0000-0000-000000000001'
    const job2 = 'e3000000-0000-0000-0000-000000000002'
    const draftId = 'f1000000-0000-0000-0000-000000000001'
    const clientUuid = 'e1000000-0000-0000-0000-000000000004'
    accessMock.canCreateInvoice = true
    const [firstRow] = rows
    if (!firstRow) throw new Error('missing row')
    useClients.mockReturnValue({
      data: { rows: [{ ...firstRow, id: clientUuid, company_id: CO1 }], total: 1 },
      isFetching: false,
      error: null,
    })
    fetchDoneJobsForClient.mockResolvedValue([
      {
        id: job1,
        company_id: CO1,
        client_id: clientUuid,
        description: 'Clean 1',
        total_rate: 120,
        schedule: '2026-12-01T09:00:00+00:00',
        cleaning_types: [],
      },
      {
        id: job2,
        company_id: CO1,
        client_id: clientUuid,
        description: 'Clean 2',
        total_rate: 180,
        schedule: '2026-12-02T09:00:00+00:00',
        cleaning_types: [],
      },
    ])
    fetchInvoicesForCleaningJobs
      .mockResolvedValueOnce([
        {
          id: draftId,
          invoice_number: 'TT-20261201-01',
          invoice_date: '2026-12-01',
          due_date: null,
          bill_to_name: 'Xavier Ashby',
          bill_to_kind: 'client',
          issued_by_name: 'The Tidy Team',
          total: 120,
          status_id: DRAFT_STATUS_ID,
          status_name: 'Draft',
          cleaning_job_ids: [job1],
          total_job_count: 1,
        },
      ])
      .mockResolvedValueOnce([])

    renderAt('/clients')
    await userEvent.click(screen.getByRole('button', { name: 'Create invoice for Xavier Ashby' }))
    expect(
      await screen.findByRole('dialog', { name: 'Done jobs for Xavier Ashby' }),
    ).toBeInTheDocument()
    expect(fetchInvoicesForCleaningJobs).toHaveBeenCalledWith({}, [job1, job2])

    await userEvent.click(
      screen.getByRole('button', { name: 'Create invoice (1 selected · $180.00)' }),
    )
    await waitFor(() => {
      expect(screen.getByTestId('path')).toHaveTextContent(
        `/invoices/create?issuer=b0000000-0000-0000-0000-000000000001&client=${clientUuid}` +
          `&description=Clean+2&amount=180&serviceDate=2026-12-02&jobs=${job2}`,
      )
    })
  })
})
