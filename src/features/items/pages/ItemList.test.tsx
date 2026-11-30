import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ItemList } from '@/features/items/pages/ItemList'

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
