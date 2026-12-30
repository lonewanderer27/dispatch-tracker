import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClientDetail } from '@/features/clients/api/fetchClient'
import type { ClientInvoiceRow } from '@/features/clients/api/fetchClientInvoices'
import type { ClientJobRow } from '@/features/clients/api/fetchClientJobs'
import { ClientShow } from '@/features/clients/pages/ClientShow'
import { PAID_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'
import type { ClientProperty } from '@/types/db'

const useClient = vi.fn()
const useClientProperties = vi.fn()
const useClientJobs = vi.fn()
const useClientInvoices = vi.fn()
const startForClient = vi.fn()
const invoiceMock = vi.hoisted(() => ({ canCreateInvoice: false }))

vi.mock('@/features/clients/hooks/useClient', () => ({
  useClient: (id: unknown) => useClient(id) as unknown,
}))
vi.mock('@/features/clients/hooks/useClientProperties', () => ({
  useClientProperties: (ids: unknown) => useClientProperties(ids) as unknown,
}))
vi.mock('@/features/clients/hooks/useClientJobs', () => ({
  useClientJobs: (id: unknown) => useClientJobs(id) as unknown,
}))
vi.mock('@/features/clients/hooks/useClientInvoices', () => ({
  useClientInvoices: (id: unknown) => useClientInvoices(id) as unknown,
}))
vi.mock('@/features/clients/hooks/useClientInvoiceModal', () => ({
  useClientInvoiceModal: () => ({
    canCreateInvoice: invoiceMock.canCreateInvoice,
    invoicingClientId: null,
    isBusy: false,
    startForClient,
    doneJobsModalProps: {
      open: false,
      clientName: '',
      jobs: [],
      existingInvoices: [],
      timeZone: 'UTC',
      onClose: vi.fn(),
      onCreateBlank: vi.fn(),
      onCreateForJobs: vi.fn(),
    },
    existingInvoicesModalProps: {
      invoices: null,
      onClose: vi.fn(),
    },
  }),
}))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'UTC', isLoaded: true }),
}))
vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: [{ id: 'pt1', name: 'House' }] } }),
}))
vi.mock('@refinedev/antd', () => ({
  Show: ({
    title,
    headerButtons,
    children,
  }: {
    title: string
    headerButtons: () => ReactNode
    children: ReactNode
  }) => (
    <div>
      <h1>{title}</h1>
      {headerButtons()}
      {children}
    </div>
  ),
  EditButton: ({ recordItemId }: { recordItemId?: string }) => (
    <a href={`/clients/edit/${recordItemId ?? ''}`}>Edit</a>
  ),
}))

const CLIENT_ID = 'e1000000-0000-0000-0000-000000000004'
const CO_ID = 'b0000000-0000-0000-0000-000000000001'
const PROP_ID = 'd1000000-0000-0000-0000-000000000001'

const CLIENT: ClientDetail = {
  id: CLIENT_ID,
  name: 'Xavier Ashby',
  company_id: CO_ID,
  created_at: '2026-11-01T10:00:00+00:00',
  companies: { id: CO_ID, name: 'The Tidy Team', color_motif: 'red' },
  preferred_cleaners: [
    {
      cleaner_id: 'k1',
      cleaners: { id: 'k1', first_name: 'Amy', middle_name: null, last_name: 'Brown' },
    },
  ],
  contacts: [
    {
      id: 'ct1',
      first_name: 'Zoe',
      last_name: 'Young',
      contact_no: '0400 000 002',
      messenger_link: 'https://m.me/zoe',
      whatsapp: null,
    },
  ],
}

const PROPERTY: ClientProperty = {
  id: PROP_ID,
  client_id: CLIENT_ID,
  property_type_id: 'pt1',
  sqft: 1500,
  address_line_1: '12 Maple Ridge Crescent',
  address_line_2: null,
  city: 'Edmonton',
  province_state: 'AB',
  postal_code: 'T5J 0N3',
  country_code: 'CA',
  parking_instructions: 'Park in driveway',
  summary_address: '12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA',
}

const JOB: ClientJobRow = {
  id: 'j1',
  schedule: '2026-12-01T09:00:00+00:00',
  total_rate: 180,
  hours: 3,
  description: 'Deep clean',
  property_id: PROP_ID,
  cleaning_statuses: { name: 'Done', color_motif: 'green' },
  cleaning_job_cleaning_types: [{ cleaning_types: { name: 'Deep Clean', color_motif: 'blue' } }],
  cleaning_job_assignments: [
    { cleaners: { id: 'k1', first_name: 'Amy', middle_name: null, last_name: 'Brown' } },
  ],
}

const INVOICE: ClientInvoiceRow = {
  id: 'i1',
  invoice_number: 'TT-20261201-01',
  invoice_date: '2026-12-01',
  due_date: '2026-12-15',
  total: 189,
  paid_amount: 189,
  invoice_status_id: PAID_STATUS_ID,
  issuer: { name: 'The Tidy Team', color_motif: 'red' },
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/clients/show/:id" element={<ClientShow />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  invoiceMock.canCreateInvoice = false
  useClient.mockReturnValue({ data: CLIENT, isLoading: false, error: null })
  useClientProperties.mockReturnValue({ properties: [PROPERTY], isLoaded: true, error: null })
  useClientJobs.mockReturnValue({ data: [JOB], isLoading: false, error: null })
  useClientInvoices.mockReturnValue({ data: [INVOICE], isLoading: false, error: null })
})

describe('ClientShow', () => {
  it('shows the client overview, contacts, properties, cleaning jobs and invoices', () => {
    renderAt(`/clients/show/${CLIENT_ID}`)
    expect(useClient).toHaveBeenCalledWith(CLIENT_ID)
    expect(screen.getByRole('heading', { name: 'Xavier Ashby' })).toBeInTheDocument()
    expect(screen.getAllByText('The Tidy Team').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Amy Brown').length).toBeGreaterThan(0)
    expect(screen.getByText('Created')).toBeInTheDocument()
    expect(screen.getByText('Nov 1, 2026')).toBeInTheDocument()

    expect(screen.getByText('Zoe Young')).toBeInTheDocument()
    expect(screen.getByText('0400 000 002')).toBeInTheDocument()
    expect(screen.getByText('https://m.me/zoe')).toBeInTheDocument()

    expect(
      screen.getByRole('link', {
        name: 'Open 12 Maple Ridge Crescent, Edmonton, AB, T5J 0N3, CA in Google Maps',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('House')).toBeInTheDocument()
    expect(screen.getByText('1,500 sq ft')).toBeInTheDocument()
    expect(screen.getByText('Park in driveway')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: /Dec 2026/ })).toHaveAttribute(
      'href',
      '/cleaning-jobs/show/j1',
    )
    expect(screen.getByText('Done')).toBeInTheDocument()
    expect(screen.getByText('Deep Clean')).toBeInTheDocument()
    expect(screen.getByText('$180.00')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'TT-20261201-01' })).toHaveAttribute(
      'href',
      '/invoices/show/i1',
    )
    expect(screen.getByText('Paid')).toBeInTheDocument()
    expect(screen.getByText('$189.00')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'View in Cleaning Jobs' })).toHaveAttribute(
      'href',
      `/cleaning-jobs?range=all&client=${CLIENT_ID}`,
    )
    expect(screen.getByRole('link', { name: 'View in Invoices' })).toHaveAttribute(
      'href',
      `/invoices?billTo=${CLIENT_ID}&void=1`,
    )
  })

  it('starts invoice creation for the client when authorized', async () => {
    invoiceMock.canCreateInvoice = true
    renderAt(`/clients/show/${CLIENT_ID}`)
    await userEvent.click(screen.getByRole('button', { name: /Create invoice/ }))
    expect(startForClient).toHaveBeenCalledWith({
      id: CLIENT_ID,
      name: 'Xavier Ashby',
      company_id: CO_ID,
    })
  })

  it('hides Create invoice when the user cannot create invoices', () => {
    invoiceMock.canCreateInvoice = false
    renderAt(`/clients/show/${CLIENT_ID}`)
    expect(screen.queryByRole('button', { name: /Create invoice/ })).toBeNull()
  })

  it('shows empty states when a client has no contacts, properties, jobs or invoices', () => {
    useClient.mockReturnValue({
      data: { ...CLIENT, preferred_cleaners: [], contacts: [] },
      isLoading: false,
      error: null,
    })
    useClientProperties.mockReturnValue({ properties: [], isLoaded: true, error: null })
    useClientJobs.mockReturnValue({ data: [], isLoading: false, error: null })
    useClientInvoices.mockReturnValue({ data: [], isLoading: false, error: null })

    renderAt(`/clients/show/${CLIENT_ID}`)
    expect(screen.getByText('No contacts')).toBeInTheDocument()
    expect(screen.getByText('No properties')).toBeInTheDocument()
    expect(screen.getByText('No cleaning jobs yet')).toBeInTheDocument()
    expect(screen.getByText('No invoices yet')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'View in Cleaning Jobs' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'View in Invoices' })).toBeNull()
  })

  it('omits Square feet and Parking rows when a property has neither', () => {
    useClientProperties.mockReturnValue({
      properties: [{ ...PROPERTY, sqft: null, parking_instructions: '   ' }],
      isLoaded: true,
      error: null,
    })

    renderAt(`/clients/show/${CLIENT_ID}`)
    expect(screen.getByText('House')).toBeInTheDocument()
    expect(screen.queryByText('Square feet')).toBeNull()
    expect(screen.queryByText('Parking')).toBeNull()
  })

  it('shows ClientNotFound when the client does not exist', () => {
    useClient.mockReturnValue({ data: null, isLoading: false, error: null })
    renderAt('/clients/show/missing')
    expect(screen.getByText('Client not found')).toBeInTheDocument()
  })
})
