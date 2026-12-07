import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyList } from '@/features/companies/pages/CompanyList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { Company } from '@/types/db'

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
    email: null,
    contact_no: null,
    messenger_link: null,
    whatsapp: null,
    works_for_company_id: worksFor,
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
