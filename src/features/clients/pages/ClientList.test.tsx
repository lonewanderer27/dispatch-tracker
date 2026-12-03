import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ClientList } from '@/features/clients/pages/ClientList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { ClientRow } from '@/types/db'

const useTable = vi.fn()

vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  EditButton: () => <button type="button">edit</button>,
  DeleteButton: () => <button type="button">delete</button>,
  useTable: (options: unknown) => useTable(options) as unknown,
}))

const rows: ClientRow[] = [
  {
    id: 'c1',
    name: 'Xavier Ashby',
    company_id: 'co1',
    companies: { name: 'The Tidy Team', color_motif: 'red' },
  },
  {
    id: 'c2',
    name: 'Yara Bexley',
    company_id: 'co2',
    companies: { name: 'Total Home Care', color_motif: 'cyan' },
  },
]

describe('ClientList', () => {
  it('asks for the company name and colour with each client', () => {
    useTable.mockReturnValue({ tableProps: { dataSource: rows, pagination: false } })
    render(<ClientList />)
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({ meta: { select: '*, companies(name, color_motif)' } }),
    )
  })

  it('shows each client company as a pill in the company colour', () => {
    useTable.mockReturnValue({ tableProps: { dataSource: rows, pagination: false } })
    render(<ClientList />)
    const first = screen.getByRole('row', { name: /Xavier Ashby/ })
    expect(within(first).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    const second = screen.getByRole('row', { name: /Yara Bexley/ })
    expect(within(second).getByText('Total Home Care')).toHaveClass('ant-tag-cyan')
  })

  it('shows a search box and searches the client name', () => {
    useTable.mockReturnValue({
      tableProps: { dataSource: rows, pagination: false },
      searchFormProps: {},
    })
    render(<ClientList />)
    expect(screen.getByRole('textbox', { name: 'Search clients' })).toBeInTheDocument()
    const { onSearch } = useTable.mock.lastCall?.[0] as {
      onSearch: (values: { q?: string }) => unknown
    }
    expect(onSearch({ q: 'harbour' })).toEqual([
      {
        key: 'search-0',
        operator: 'or',
        value: [{ field: 'name', operator: 'contains', value: 'harbour' }],
      },
    ])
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
