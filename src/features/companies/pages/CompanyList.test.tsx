import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyList } from '@/features/companies/pages/CompanyList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { Company, CompanyListRow, CompanySubcontractor } from '@/types/db'

const useTable = vi.fn()
const mocks = vi.hoisted(() => ({
  setDefaultCompany: vi.fn(),
  invalidate: vi.fn(),
  messageSuccess: vi.fn(),
  messageError: vi.fn(),
}))
const state = vi.hoisted((): { links: CompanySubcontractor[]; canEdit: boolean } => ({
  links: [],
  canEdit: true,
}))

vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: state.links } }),
  useCan: () => ({ data: { can: state.canEdit } }),
  useInvalidate: () => mocks.invalidate,
}))
vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  EditButton: () => <button type="button">edit</button>,
  DeleteButton: () => <button type="button">delete</button>,
  useTable: (options: unknown) => useTable(options) as unknown,
}))
vi.mock('@/shared/supabase', () => ({ supabase: { tag: 'client' } }))
vi.mock('@/features/companies/api/setDefaultCompany', () => ({
  setDefaultCompany: (...args: unknown[]) => mocks.setDefaultCompany(...args) as unknown,
}))
vi.mock('antd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('antd')>()
  return { ...actual, message: { success: mocks.messageSuccess, error: mocks.messageError } }
})

function company(
  id: string,
  name: string,
  color_motif = 'default',
  isDefault = false,
): Company {
  return {
    id,
    name,
    color_motif,
    default: isDefault,
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
  }
}

const ROWS = [
  company('p1', 'Maids in Pink', 'magenta'),
  company('p2', 'Diamond MIP', 'blue'),
  company('s', 'The Tidy Team', 'red', true),
  company('x', 'Solo Co'),
]

function rowsAre(dataSource: Company[], links: CompanySubcontractor[] = []) {
  state.links = links
  useTable.mockReturnValue({ tableProps: { dataSource }, searchFormProps: {}, filters: [] })
}

beforeEach(() => {
  vi.clearAllMocks()
  state.canEdit = true
  mocks.setDefaultCompany.mockResolvedValue(undefined)
  mocks.invalidate.mockResolvedValue(undefined)
  rowsAre([])
})

describe('CompanyList after a reload', () => {
  it('shows the same page after a reload at the same URL', () => {
    useTable.mockClear()
    const { first, second } = renderTwiceAtUrl(<CompanyList />, '/companies?current=2')
    expect(second).toBe(first)
    const options = new Set(useTable.mock.calls.map((call) => JSON.stringify(call[0])))
    expect(options.size).toBe(1)
  })
})

describe('CompanyList subcontractors', () => {
  it('asks for every company, so relationships across all companies resolve', () => {
    render(<CompanyList />)
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({ pagination: { mode: 'off' }, syncWithLocation: true }),
    )
  })

  it('shows Yes for a subcontractor working for multiple parents and shows Works for & Sub-contractors tags', () => {
    rowsAre(ROWS, [
      { company_id: 'p1', subcontractor_id: 's' },
      { company_id: 'p2', subcontractor_id: 's' },
    ])
    render(<CompanyList />)
    expect(screen.getByRole('columnheader', { name: 'Default' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Subcontractor' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Works for' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Sub-contractors' })).toBeInTheDocument()

    const tidyRow = screen.getByRole('row', { name: /^The Tidy Team/ })
    expect(within(tidyRow).getByText('Default')).toBeInTheDocument()
    expect(within(tidyRow).getByText('Yes')).toBeInTheDocument()
    expect(within(tidyRow).getByText('Maids in Pink')).toHaveClass('ant-tag-magenta')
    expect(within(tidyRow).getByText('Diamond MIP')).toHaveClass('ant-tag-blue')

    const maidsRow = screen.getByRole('row', { name: /^Maids in Pink/ })
    expect(within(maidsRow).getAllByText('No')).toHaveLength(2)
    expect(within(maidsRow).getByText('The Tidy Team')).toHaveClass('ant-tag-red')

    const soloRow = screen.getByRole('row', { name: /Solo Co/ })
    expect(within(soloRow).getAllByText('No')).toHaveLength(2)
  })
})

describe('CompanyList default company dropdown', () => {
  it('lets an Admin switch the default company via setDefaultCompany', async () => {
    rowsAre(ROWS)
    render(<CompanyList />)
    const combobox = screen.getByRole('combobox', { name: 'Default company' })
    expect(combobox).toBeEnabled()
    await userEvent.click(combobox)
    const dropdown = document.querySelector<HTMLElement>(
      '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
    )
    if (!dropdown) throw new Error('dropdown not open')
    await userEvent.click(within(dropdown).getByText('Maids in Pink'))

    await waitFor(() => {
      expect(mocks.setDefaultCompany).toHaveBeenCalledWith({ tag: 'client' }, 'p1')
      expect(mocks.invalidate).toHaveBeenCalledWith({ resource: 'companies', invalidates: ['all'] })
      expect(mocks.messageSuccess).toHaveBeenCalledWith('Default company updated')
    })
  })

  it('disables the default company dropdown for users without edit permission', () => {
    state.canEdit = false
    rowsAre(ROWS)
    render(<CompanyList />)
    expect(screen.getByRole('combobox', { name: 'Default company' })).toBeDisabled()
  })
})

const BILLED: CompanyListRow = {
  ...company('b', 'Billed Co'),
  email: 'hello@billed.example',
  contact_no: '+1 780 555 0201',
  messenger_link: null,
  whatsapp: '+17805550201',
  company_billing_details: {
    company_id: 'b',
    invoice_email: 'accounts@billed.example',
    gst_percent: 7.5,
    address_line_1: '100 Sample Avenue NW',
    address_line_2: null,
    city: 'Edmonton',
    province_state: 'AB',
    postal_code: 'T5J 0A1',
    country_code: 'CA',
  },
}

describe('CompanyList billing details', () => {
  it('asks for each company with its billing details embedded', () => {
    render(<CompanyList />)
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({ meta: { select: '*, company_billing_details(*)' } }),
    )
  })

  it('has Email, Invoice, Address, Contact and GST Percent columns', () => {
    render(<CompanyList />)
    for (const name of ['Email', 'Invoice', 'Address', 'Contact', 'GST Percent']) {
      expect(screen.getByRole('columnheader', { name })).toBeInTheDocument()
    }
  })

  it('shows the billing values, with the address on one line', () => {
    rowsAre([BILLED])
    render(<CompanyList />)
    expect(screen.getByText('hello@billed.example')).toBeInTheDocument()
    expect(screen.getByText('accounts@billed.example')).toBeInTheDocument()
    expect(screen.getByText('100 Sample Avenue NW, Edmonton, AB T5J 0A1, CA')).toBeInTheDocument()
    expect(screen.getByText('+1 780 555 0201')).toBeInTheDocument()
    expect(screen.getByText('7.5%')).toBeInTheDocument()
  })

  it('shows Not set and No address for a company with no billing details', () => {
    rowsAre([company('x', 'Solo Co')])
    render(<CompanyList />)
    expect(screen.getAllByText('Not set')).toHaveLength(3)
    expect(screen.getByText('No address')).toBeInTheDocument()
  })
})
