import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ItemList } from '@/features/items/pages/ItemList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'

const useTable = vi.fn()

vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  CreateButton: () => <button type="button">create</button>,
  EditButton: () => <button type="button">edit</button>,
  DeleteButton: () => <button type="button">delete</button>,
  useTable: (options: unknown) => useTable(options) as unknown,
}))

beforeEach(() => {
  useTable.mockReset()
  useTable.mockReturnValue({
    tableProps: { dataSource: [], pagination: false },
    searchFormProps: {},
  })
})

describe('ItemList', () => {
  it('shows a search box', () => {
    render(<ItemList />)
    expect(screen.getByRole('textbox', { name: 'Search items' })).toBeInTheDocument()
  })

  it('searches the name and the description', () => {
    render(<ItemList />)
    const { onSearch } = useTable.mock.lastCall?.[0] as {
      onSearch: (values: { q?: string }) => unknown
    }
    expect(onSearch({ q: 'kit' })).toEqual([
      {
        key: 'search-0',
        operator: 'or',
        value: [
          { field: 'name', operator: 'contains', value: 'kit' },
          { field: 'description', operator: 'contains', value: 'kit' },
        ],
      },
    ])
    expect(onSearch({ q: '' })).toEqual([])
  })
})

describe('ItemList after a reload', () => {
  it('shows the same page after a reload at the same URL', () => {
    useTable.mockClear()
    const { first, second } = renderTwiceAtUrl(<ItemList />, '/items?q=kit&current=2')
    expect(second).toBe(first)
    const options = new Set(useTable.mock.calls.map((call) => JSON.stringify(call[0])))
    expect(options.size).toBe(1)
  })
})
