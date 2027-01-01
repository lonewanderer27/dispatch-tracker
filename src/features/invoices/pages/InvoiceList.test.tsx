import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvoiceListRow } from '@/features/invoices/api/fetchInvoices'
import { InvoiceList } from '@/features/invoices/pages/InvoiceList'
import { DEFAULT_INVOICE_QUERY } from '@/features/invoices/utils/invoiceQuery'
import {
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'

const useInvoices = vi.fn()

vi.mock('@/features/invoices/hooks/useInvoices', () => ({
  useInvoices: (query: unknown) => useInvoices(query) as unknown,
}))
vi.mock('@/features/invoices/components/InvoiceActions', () => ({
  InvoiceActions: ({ invoice }: { invoice: { invoice_number: string } }) => (
    <span>actions for {invoice.invoice_number}</span>
  ),
}))
vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
vi.mock('@refinedev/core', () => ({
  useList: ({ resource }: { resource: string }) => ({
    result: { data: resource === 'clients' ? clients : companies },
  }),
  useInfiniteList: () => ({
    query: {
      data: { pages: [{ data: clients }] },
      isFetching: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    },
  }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))

// Company and client ids are UUIDs, as in the database: the URL only keeps UUIDs.
const CO1 = 'a1b2c3d4-0000-4000-8000-0000000000c1'
const CL1 = 'a1b2c3d4-0000-4000-8000-0000000000e1'
const companies = [{ id: CO1, name: 'The Tidy Team' }]
const clients = [{ id: CL1, name: 'Ellen Park' }]

function row(overrides: Partial<InvoiceListRow>): InvoiceListRow {
  return {
    id: 'i1',
    invoice_number: 'TT-20261201-01',
    invoice_date: '2026-12-01',
    due_date: null,
    bill_to_name: 'Maids in Pink',
    bill_to_kind: 'company',
    issued_by_name: 'The Tidy Team',
    total: 1234.5,
    status_id: PAID_STATUS_ID,
    status_name: 'Paid',
    paid_on: '2026-12-05',
    updated_at: '2026-12-05T10:00:00.123456+00:00',
    issued_by_color: 'red',
    bill_to_color: 'magenta',
    linked_jobs: [],
    paid_amount: 0,
    ...overrides,
  }
}

const rows = [
  row({
    linked_jobs: [
      { id: 'j1', schedule: '2026-11-06T14:00:00+00:00', client_name: 'Wren Whitcombe' },
    ],
  }),
  row({
    id: 'i2',
    invoice_number: 'TT-20261202-01',
    invoice_date: '2026-12-02',
    bill_to_name: 'Ellen Park',
    bill_to_kind: 'client',
    bill_to_color: null,
    total: 210,
    status_id: SENT_STATUS_ID,
    status_name: 'Sent',
    paid_on: null,
    linked_jobs: [{ id: 'j2', schedule: '2026-12-01T09:00:00+00:00', client_name: 'Ellen Park' }],
  }),
  row({ id: 'i3', invoice_number: 'TT-20261203-01', status_id: VOID_STATUS_ID, paid_on: null }),
]

function LocationProbe() {
  return <div data-testid="location">{useLocation().search}</div>
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <InvoiceList />
      <LocationProbe />
    </MemoryRouter>,
  )
}

function location() {
  return screen.getByTestId('location').textContent
}

beforeEach(() => {
  useInvoices.mockReturnValue({
    data: { rows, total: rows.length },
    isFetching: false,
    error: null,
  })
})

describe('InvoiceList', () => {
  it('asks for the default page: newest first, voided hidden', () => {
    renderAt('/invoices')
    expect(useInvoices).toHaveBeenLastCalledWith(DEFAULT_INVOICE_QUERY)
  })

  it('asks for the page of the URL query', () => {
    renderAt(`/invoices?q=maids&status=${SENT_STATUS_ID}&void=1&sort=client&dir=asc&page=2`)
    expect(useInvoices).toHaveBeenLastCalledWith({
      ...DEFAULT_INVOICE_QUERY,
      search: 'maids',
      statusIds: [SENT_STATUS_ID],
      showVoid: true,
      sortBy: 'client',
      sortDir: 'asc',
      page: 2,
    })
  })

  it('shows the number, date, bill-to with its kind, total in CAD, status and actions', () => {
    renderAt('/invoices')
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(within(first).getByText('Dec 1, 2026')).toBeInTheDocument()
    expect(within(first).getByText('Maids in Pink')).toBeInTheDocument()
    expect(within(first).getByText('Company')).toBeInTheDocument()
    expect(within(first).getByText('$1,234.50')).toBeInTheDocument()
    expect(within(first).getByText('Paid')).toHaveClass('ant-tag-green')
    expect(within(first).getByText('actions for TT-20261201-01')).toBeInTheDocument()
    const second = screen.getByRole('row', { name: /TT-20261202-01/ })
    expect(within(second).getByText('Client')).toBeInTheDocument()
  })

  it('shows who bills (Bill From) and who is billed (Billed To) as company pills', () => {
    renderAt('/invoices')
    expect(screen.getByRole('columnheader', { name: /Bill From/ })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /Billed To/ })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(within(first).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    expect(within(first).getByText('Maids in Pink')).toHaveClass('ant-tag-magenta')
    const second = screen.getByRole('row', { name: /TT-20261202-01/ })
    expect(within(second).getByText('Ellen Park')).not.toHaveClass('ant-tag')
  })

  it('links each cleaning job to its page, naming the client when a company is billed', () => {
    renderAt('/invoices')
    expect(screen.getByRole('columnheader', { name: /Cleaning Jobs/ })).toBeInTheDocument()
    const first = screen.getByRole('row', { name: /TT-20261201-01/ })
    expect(
      within(first).getByRole('link', { name: 'Nov 6, 2026 — Wren Whitcombe' }),
    ).toHaveAttribute('href', '/cleaning-jobs/show/j1')
    const second = screen.getByRole('row', { name: /TT-20261202-01/ })
    expect(within(second).getByRole('link', { name: 'Dec 1, 2026' })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j2',
    )
  })

  it('asks for the invoices of the Bill From companies in the URL', () => {
    renderAt(`/invoices?issuer=${CO1}`)
    expect(useInvoices).toHaveBeenLastCalledWith({ ...DEFAULT_INVOICE_QUERY, issuerIds: [CO1] })
    expect(screen.getByRole('combobox', { name: 'Bill From' })).toBeInTheDocument()
  })

  it('asks for the invoices of the Billed To recipients in the URL', () => {
    renderAt(`/invoices?billTo=${CL1}`)
    expect(useInvoices).toHaveBeenLastCalledWith({ ...DEFAULT_INVOICE_QUERY, billToIds: [CL1] })
    expect(screen.getByRole('combobox', { name: 'Billed To' })).toBeInTheDocument()
  })

  it('sorts by Bill From and writes it to the URL', async () => {
    renderAt('/invoices')
    await userEvent.click(screen.getByRole('columnheader', { name: /Bill From/ }))
    expect(location()).toBe('?sort=issuer&dir=asc')
  })

  it('mutes a voided invoice', () => {
    renderAt('/invoices?void=1')
    expect(screen.getByRole('row', { name: /TT-20261203-01/ })).toHaveStyle({ opacity: '0.55' })
    expect(screen.getByRole('row', { name: /TT-20261201-01/ })).not.toHaveStyle({ opacity: '0.55' })
  })

  it('writes the search to the URL on Enter, back on page 1', async () => {
    renderAt('/invoices?page=3')
    await userEvent.type(screen.getByLabelText('Search invoices'), 'park{Enter}')
    expect(location()).toBe('?q=park')
  })

  it('writes "Show voided" to the URL', async () => {
    renderAt('/invoices')
    await userEvent.click(screen.getByRole('switch'))
    expect(location()).toBe('?void=1')
  })

  it('sorts by a column header and writes it to the URL', async () => {
    renderAt('/invoices')
    await userEvent.click(screen.getByRole('columnheader', { name: /Total/ }))
    expect(location()).toBe('?sort=total&dir=asc')
  })

  it('says when there are no invoices, and offers to clear filters when filtered', async () => {
    useInvoices.mockReturnValue({ data: { rows: [], total: 0 }, isFetching: false, error: null })
    const { unmount } = renderAt('/invoices')
    expect(screen.getByText('No invoices yet')).toBeInTheDocument()
    unmount()
    renderAt('/invoices?q=nobody')
    expect(screen.getByText('No invoices match these filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('')
  })

  it('treats a Bill From filter as a filter, and clears it', async () => {
    useInvoices.mockReturnValue({ data: { rows: [], total: 0 }, isFetching: false, error: null })
    renderAt(`/invoices?issuer=${CO1}`)
    expect(screen.getByText('No invoices match these filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('')
  })

  it('treats a Billed To filter as a filter, and clears it', async () => {
    useInvoices.mockReturnValue({ data: { rows: [], total: 0 }, isFetching: false, error: null })
    renderAt(`/invoices?billTo=${CL1}`)
    expect(screen.getByText('No invoices match these filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('')
  })

  it('shows partial payment progress on a Partially Paid invoice when paid_amount > 0', () => {
    useInvoices.mockReturnValue({
      data: {
        rows: [row({ id: 'i2', status_id: PARTIALLY_PAID_STATUS_ID, total: 200, paid_amount: 80 })],
        total: 1,
      },
      isFetching: false,
      error: null,
    })
    renderAt('/invoices')
    expect(screen.getByText('Partially Paid')).toBeInTheDocument()
    expect(screen.getByText('40% paid ($80.00)')).toBeInTheDocument()
  })

  it('shows a load error', () => {
    useInvoices.mockReturnValue({ data: undefined, isFetching: false, error: new Error('boom') })
    renderAt('/invoices')
    expect(screen.getByText('boom')).toBeInTheDocument()
  })
})
