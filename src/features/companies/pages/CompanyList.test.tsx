import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyList } from '@/features/companies/pages/CompanyList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { Company, CompanyListRow } from '@/types/db'

const useTable = vi.fn()

vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  EditButton: () => <button type="button">edit</button>,
  DeleteButton: () => <button type="button">delete</button>,
  useTable: (options: unknown) => useTable(options) as unknown,
}))

function company(id: string, name: string, worksFor: string | null = null): Company {
  return {
    id,
    name,
    color_motif: 'default',
    works_for_company_id: worksFor,
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
  }
}

const ROWS = [company('p', 'Parent Co'), company('s', 'Sub Co', 'p'), company('x', 'Solo Co')]

function rowsAre(dataSource: Company[]) {
  useTable.mockReturnValue({ tableProps: { dataSource }, searchFormProps: {}, filters: [] })
}

beforeEach(() => {
  useTable.mockReset()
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
  it('asks for every company, so a parent and its subcontractors are on one page', () => {
    render(<CompanyList />)
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({ pagination: { mode: 'off' }, syncWithLocation: true }),
    )
  })

  it('shows Yes for a subcontractor and No for the others', () => {
    rowsAre(ROWS)
    render(<CompanyList />)
    expect(screen.getByRole('columnheader', { name: 'Subcontractor' })).toBeInTheDocument()
    expect(screen.getAllByText('Yes')).toHaveLength(1)
    expect(screen.getAllByText('No')).toHaveLength(2)
  })

  it('shows a subcontractor under its parent, expanded, and not twice', () => {
    rowsAre(ROWS)
    render(<CompanyList />)
    expect(screen.getAllByText('Sub Co')).toHaveLength(1)
    const rows = screen.getAllByRole('row').map((row) => row.textContent)
    expect(rows.findIndex((text) => text.includes('Sub Co'))).toBe(
      rows.findIndex((text) => text.includes('Parent Co')) + 1,
    )
  })

  it('expands a parent whose subcontractors arrive after the page opened', () => {
    const view = render(<CompanyList />)
    expect(screen.queryByText('Sub Co')).not.toBeInTheDocument()
    rowsAre(ROWS)
    view.rerender(<CompanyList />)
    expect(screen.getByText('Sub Co')).toBeInTheDocument()
  })

  it('collapses and expands a parent when asked, and keeps the choice on a refetch', async () => {
    rowsAre(ROWS)
    const view = render(<CompanyList />)
    await userEvent.click(screen.getByRole('button', { name: 'Collapse row' }))
    await waitFor(() => {
      expect(screen.queryByText('Sub Co')).not.toBeInTheDocument()
    })

    rowsAre([...ROWS])
    view.rerender(<CompanyList />)
    expect(screen.queryByText('Sub Co')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Expand row' }))
    expect(screen.getByText('Sub Co')).toBeInTheDocument()
  })
})

// The contact details (email, contact number, messenger link, WhatsApp) are on the company; the
// address and billing details are on its billing row.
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
