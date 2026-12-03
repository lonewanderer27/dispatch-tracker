import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ContactList } from '@/features/contacts/pages/ContactList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'

const useTable = vi.fn()

vi.mock('@refinedev/antd', () => ({
  List: ({ children }: { children: ReactNode }) => <div>{children}</div>,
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

describe('ContactList', () => {
  it('shows a search box', () => {
    render(<ContactList />)
    expect(screen.getByRole('textbox', { name: 'Search contacts' })).toBeInTheDocument()
  })

  it('searches the names and the phone number', () => {
    render(<ContactList />)
    const { onSearch } = useTable.mock.lastCall?.[0] as {
      onSearch: (values: { q?: string }) => unknown
    }
    expect(onSearch({ q: 'kit' })).toEqual([
      {
        key: 'search-0',
        operator: 'or',
        value: [
          { field: 'first_name', operator: 'contains', value: 'kit' },
          { field: 'last_name', operator: 'contains', value: 'kit' },
          { field: 'contact_no', operator: 'contains', value: 'kit' },
        ],
      },
    ])
    expect(onSearch({ q: '' })).toEqual([])
  })
})

describe('ContactList after a reload', () => {
  it('shows the same page after a reload at the same URL', () => {
    useTable.mockClear()
    const { first, second } = renderTwiceAtUrl(<ContactList />, '/contacts?q=kit')
    expect(second).toBe(first)
    const options = new Set(useTable.mock.calls.map((call) => JSON.stringify(call[0])))
    expect(options.size).toBe(1)
  })
})
