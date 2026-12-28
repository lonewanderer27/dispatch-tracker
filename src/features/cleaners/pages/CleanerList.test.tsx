import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router'
import { CleanerList } from '@/features/cleaners/pages/CleanerList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'
import type { CleanerListRow } from '@/types/db'

const { confirm, canState } = vi.hoisted(() => ({
  confirm: vi.fn<(options: { title: string; onOk?: () => void }) => void>(),
  canState: { editHours: true },
}))
// The dialog comes from App.useApp(); the test checks what it is asked to show.
vi.mock('antd', async (importOriginal) => {
  const antd = await importOriginal<typeof import('antd')>()
  return {
    ...antd,
    App: {
      ...antd.App,
      useApp: () => ({ modal: { confirm }, message: { success: vi.fn(), error: vi.fn() } }),
    },
  }
})
vi.mock('@/shared/supabase', () => ({ supabase: {} }))
vi.mock('@/shared/time-zone/usePreferredTimeZone', () => ({
  usePreferredTimeZone: () => ({ timeZone: 'America/Edmonton', isLoaded: true }),
}))

/** The list inside a router. The company filter reads its value from the URL. */
function renderList(url = '/cleaners') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <CleanerList />
    </MemoryRouter>,
  )
}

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
  useCan: () => ({ data: { can: canState.editHours } }),
  useInvalidate: () => vi.fn().mockResolvedValue(undefined),
  useList: () => ({ result: { data: [{ id: TIDY_TEAM_ID, name: 'The Tidy Team' }] } }),
  useDelete: () => ({ mutate: removeLink }),
}))

// A uuid, because the company filter in the URL accepts only uuids (or 'none').
const TIDY_TEAM_ID = '20000000-0000-0000-0000-00000000c001'

const rows: CleanerListRow[] = [
  {
    id: 'k1',
    first_name: 'Zed',
    middle_name: null,
    last_name: 'Adams',
    company_cleaners: [
      {
        id: 'l1',
        cleaner_id: 'k1',
        company_id: TIDY_TEAM_ID,
        created_at: '2026-01-15T19:00:00+00:00',
        companies: { name: 'The Tidy Team', color_motif: 'red' },
      },
      {
        id: 'l2',
        cleaner_id: 'k1',
        company_id: 'co2',
        created_at: '2026-02-20T19:00:00+00:00',
        companies: { name: 'Maids in Pink', color_motif: 'magenta' },
      },
    ],
    cleaners_hours: [{ id: 'h1', hours: 40, effective_period: '[2020-01-01,)' }],
  },
  {
    id: 'k2',
    first_name: 'Amy',
    middle_name: null,
    last_name: 'Brown',
    company_cleaners: [],
    cleaners_hours: [],
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  canState.editHours = true
  useTable.mockReturnValue({
    tableProps: { dataSource: rows, pagination: false },
    searchFormProps: {},
  })
})

describe('CleanerList', () => {
  it('asks for company links and capacity hours with each cleaner', () => {
    renderList()
    expect(useTable).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'cleaners',
        meta: {
          select:
            '*, company_cleaners(id, company_id, created_at, companies(name, color_motif)), cleaners_hours(id, hours, effective_period)',
        },
      }),
    )
  })

  it('shows each company of a cleaner as a pill in its colour with its started date', () => {
    renderList()
    const row = screen.getByRole('row', { name: /Zed Adams/ })
    expect(within(row).getByText('The Tidy Team')).toHaveClass('ant-tag-red')
    expect(within(row).getByText('Started Jan 15, 2026')).toBeInTheDocument()
    expect(within(row).getByText('Maids in Pink')).toHaveClass('ant-tag-magenta')
    expect(within(row).getByText('Started Feb 20, 2026')).toBeInTheDocument()
  })

  it('says so when a cleaner works for no company', () => {
    renderList()
    expect(
      within(screen.getByRole('row', { name: /Amy Brown/ })).getByText('No company'),
    ).toBeInTheDocument()
  })

  it('gives every cleaner Edit and Delete buttons in the Actions column', () => {
    renderList()
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument()
    const row = screen.getByRole('row', { name: /Zed Adams/ })
    expect(within(row).getByRole('button', { name: 'Edit k1' })).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Delete k1' })).toBeInTheDocument()
  })

  it('asks for confirmation before removing a company link, then removes it', async () => {
    renderList()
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
    renderList()
    expect(screen.getByRole('textbox', { name: 'Search cleaners' })).toBeInTheDocument()
  })

  it('searches the first, middle and last name', () => {
    renderList()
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

  it('applies the company filter from the URL', () => {
    // The Tidy Team links only to Zed Adams, so Amy Brown (no company) drops out.
    renderList(`/cleaners?company=${TIDY_TEAM_ID}`)
    expect(screen.getByRole('row', { name: /Zed Adams/ })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /Amy Brown/ })).not.toBeInTheDocument()
  })

  it('shows the Hours column as a button and opens the capacity hours modal on click', async () => {
    renderList()
    expect(screen.getByRole('columnheader', { name: 'Hours' })).toBeInTheDocument()

    const zedRow = screen.getByRole('row', { name: /Zed Adams/ })
    const zedButton = within(zedRow).getByRole('button', { name: '40 hrs' })
    expect(zedButton).toBeEnabled()

    const amyRow = screen.getByRole('row', { name: /Amy Brown/ })
    expect(within(amyRow).getByRole('button', { name: 'Set hours' })).toBeEnabled()

    await userEvent.click(zedButton)
    expect(await screen.findByText('Capacity hours')).toBeInTheDocument()
  })

  it('disables the Hours button for read-only users', () => {
    canState.editHours = false
    renderList()
    const zedRow = screen.getByRole('row', { name: /Zed Adams/ })
    expect(within(zedRow).getByRole('button', { name: '40 hrs' })).toBeDisabled()
    const amyRow = screen.getByRole('row', { name: /Amy Brown/ })
    expect(within(amyRow).getByRole('button', { name: 'Not set' })).toBeDisabled()
  })
})

describe('CleanerList after a reload', () => {
  it('shows the same page after a reload at the same URL', () => {
    useTable.mockClear()
    const { first, second } = renderTwiceAtUrl(<CleanerList />, '/cleaners?q=kit')
    expect(second).toBe(first)
    const options = new Set(useTable.mock.calls.map((call) => JSON.stringify(call[0])))
    expect(options.size).toBe(1)
  })
})
