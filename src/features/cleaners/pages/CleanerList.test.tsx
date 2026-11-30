import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleanerList } from '@/features/cleaners/pages/CleanerList'
import type { CleanerWithCompanies } from '@/types/db'

const { confirm } = vi.hoisted(() => ({
  confirm: vi.fn<(options: { title: string; onOk?: () => void }) => void>(),
}))
// The dialog comes from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return { ...antd, App: { ...antd.App, useApp: () => ({ modal: { confirm } }) } }
})

const useTable = vi.fn()
const removeLink = vi.fn()

vi.mock('@refinedev/antd', () => ({
  List: ({ children, headerButtons }: { children: ReactNode; headerButtons?: () => ReactNode }) => (
    <div>
      {headerButtons?.()}
      {children}
    </div>
  ),
  CreateButton: () => <button>Create</button>,
  EditButton: ({ recordItemId }: { recordItemId: string }) => <button>Edit {recordItemId}</button>,
  DeleteButton: ({ recordItemId }: { recordItemId: string }) => (
    <button>Delete {recordItemId}</button>
  ),
  useTable: (options: unknown) => useTable(options) as unknown,
}))
vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: [{ id: 'co1', name: 'The Tidy Team' }] } }),
  useDelete: () => ({ mutate: removeLink }),
}))

const rows: CleanerWithCompanies[] = [
  {
    id: 'k1',
    first_name: 'Zed',
    middle_name: null,
    last_name: 'Adams',
    company_cleaners: [
      {
        id: 'l1',
        cleaner_id: 'k1',
        company_id: 'co1',
        companies: { name: 'The Tidy Team', color_motif: 'red' },
      },
      {
        id: 'l2',
        cleaner_id: 'k1',
        company_id: 'co2',
        companies: { name: 'Total Home Care', color_motif: 'cyan' },
      },
    ],
  },
  { id: 'k2', first_name: 'Amy', middle_name: null, last_name: 'Brown', company_cleaners: [] },
]

beforeEach(() => {
  vi.clearAllMocks()
  useTable.mockReturnValue({
    tableProps: { dataSource: rows, pagination: false },
    searchFormProps: {},
  })
})

describe('CleanerList', () => {
  it('asks for the company name and colour with each link', () => {
    render(<CleanerList />)
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'cleaners',
        meta: { select: '*, company_cleaners(id, company_id, companies(name, color_motif))' },
      }),
    )
  })

  it('shows each company of a cleaner as a pill in its colour', () => {
    render(<CleanerList />)
    const row = screen.getByRole('row', { name: /Zed Adams/ })
    expect(within(row).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    expect(within(row).getByText('Total Home Care')).toHaveClass('ant-tag-cyan')
  })

  it('says so when a cleaner works for no company', () => {
    render(<CleanerList />)
    expect(
      within(screen.getByRole('row', { name: /Amy Brown/ })).getByText('No company'),
    ).toBeInTheDocument()
  })

  it('gives every cleaner Edit and Delete buttons in the Actions column', () => {
    render(<CleanerList />)
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument()
    const row = screen.getByRole('row', { name: /Zed Adams/ })
    expect(within(row).getByRole('button', { name: 'Edit k1' })).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Delete k1' })).toBeInTheDocument()
  })

  it('asks for confirmation before removing a company link, then removes it', async () => {
    render(<CleanerList />)
    const row = screen.getByRole('row', { name: /Zed Adams/ })
    const pill = within(row).getByText('The Tidy Team').closest('.ant-tag')
    expect(pill).not.toBeNull()
    await userEvent.click(within(pill as HTMLElement).getByRole('img', { name: /close/i }))

    expect(removeLink).not.toHaveBeenCalled()
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Remove Zed Adams from The Tidy Team?', okText: 'Remove' }),
    )
    const options = confirm.mock.calls[0]?.[0]
    options?.onOk?.()
    expect(removeLink).toHaveBeenCalledWith({
      resource: 'company_cleaners',
      id: 'l1',
      invalidates: ['all'],
    })
  })

  it('shows a search box', () => {
    render(<CleanerList />)
    expect(screen.getByRole('textbox', { name: 'Search cleaners' })).toBeInTheDocument()
  })

  it('searches the first, middle and last name', () => {
    render(<CleanerList />)
    const { onSearch } = useTable.mock.lastCall?.[0] as {
      onSearch: (values: { q?: string }) => unknown
    }
    expect(onSearch({ q: 'kit' })).toEqual([
      {
        key: 'search-0',
        operator: 'or',
        value: [
          { field: 'first_name', operator: 'contains', value: 'kit' },
          { field: 'middle_name', operator: 'contains', value: 'kit' },
          { field: 'last_name', operator: 'contains', value: 'kit' },
        ],
      },
    ])
    expect(onSearch({ q: '' })).toEqual([])
  })
})
