import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RecurringTypeList } from '@/features/recurring-types/pages/RecurringTypeList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'

const updateRow = vi.fn()
const invalidate = vi.fn()
const canState = vi.hoisted(() => ({ edit: true }))
const dnd = vi.hoisted(() => ({
  onDragEnd: null as
    null | ((event: { active: { id: string }; over: { id: string } | null }) => void),
}))

const rows = [
  { id: 'rt1', code: 'recurring', name: 'Recurring', sort_order: 1, color_motif: 'gold' },
  { id: 'rt2', code: 'weekly', name: 'Weekly', sort_order: 2, color_motif: 'cyan' },
  { id: 'rt3', code: 'bi_weekly', name: 'Bi-Weekly', sort_order: 3, color_motif: 'geekblue' },
]

vi.mock('@refinedev/antd', () => ({
  List: ({ children, headerButtons }: { children: ReactNode; headerButtons: ReactNode }) => (
    <div>
      {headerButtons}
      {children}
    </div>
  ),
  CreateButton: () => <button type="button">Create</button>,
  EditButton: ({ disabled }: { disabled?: boolean }) => (
    <button type="button" disabled={disabled}>
      edit
    </button>
  ),
  DeleteButton: ({ disabled }: { disabled?: boolean }) => (
    <button type="button" disabled={disabled}>
      delete
    </button>
  ),
  useTable: () => ({ tableProps: { dataSource: rows, pagination: false } }),
}))
vi.mock('@refinedev/core', () => ({
  useCan: () => ({ data: { can: canState.edit } }),
  useUpdate: () => ({ mutateAsync: updateRow }),
  useInvalidate: () => invalidate,
}))
vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>()
  return {
    ...actual,
    DndContext: ({
      children,
      onDragEnd,
    }: {
      children: ReactNode
      onDragEnd: typeof dnd.onDragEnd
    }) => {
      dnd.onDragEnd = onDragEnd
      return <div>{children}</div>
    },
  }
})
vi.mock('@/shared/color-motif/ColorMotifTag', () => ({
  ColorMotifTag: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}))

function cellTexts(column: number) {
  return Array.from(document.querySelectorAll('tbody tr.ant-table-row')).map(
    (row) => row.querySelectorAll('td')[column]?.textContent,
  )
}

function names() {
  return cellTexts(1)
}

function orders() {
  return cellTexts(0)
}

function drop(activeId: string, overId: string | null) {
  dnd.onDragEnd?.({ active: { id: activeId }, over: overId ? { id: overId } : null })
}

beforeEach(() => {
  vi.clearAllMocks()
  canState.edit = true
  updateRow.mockResolvedValue({})
  invalidate.mockResolvedValue(undefined)
})

describe('RecurringTypeList reordering', () => {
  it('disables the Reorder button when the user cannot edit recurring_types', () => {
    canState.edit = false
    render(<RecurringTypeList />)
    expect(screen.getByRole('button', { name: /reorder/i })).toBeDisabled()
  })

  it('starts out read-only with a Reorder button', () => {
    render(<RecurringTypeList />)
    expect(screen.getByRole('button', { name: /reorder/i })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()
    expect(names()).toEqual(['Recurring', 'Weekly', 'Bi-Weekly'])
    expect(cellTexts(2)).toEqual(['recurring', 'weekly', 'bi_weekly'])
  })

  it('moves a row in state and reuses the existing order values', async () => {
    render(<RecurringTypeList />)
    await userEvent.click(screen.getByRole('button', { name: /reorder/i }))
    drop('rt3', 'rt1')
    await waitFor(() => {
      expect(names()).toEqual(['Bi-Weekly', 'Recurring', 'Weekly'])
    })
    expect(orders()).toEqual(['1', '2', '3'])
    expect(updateRow).not.toHaveBeenCalled()
  })

  it('Cancel restores the saved order without saving', async () => {
    render(<RecurringTypeList />)
    await userEvent.click(screen.getByRole('button', { name: /reorder/i }))
    drop('rt3', 'rt1')
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(names()).toEqual(['Recurring', 'Weekly', 'Bi-Weekly'])
    expect(updateRow).not.toHaveBeenCalled()
  })

  it('Save writes only the rows whose order changed, then leaves edit mode', async () => {
    render(<RecurringTypeList />)
    await userEvent.click(screen.getByRole('button', { name: /reorder/i }))
    drop('rt2', 'rt1')
    await userEvent.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(() => {
      expect(updateRow).toHaveBeenCalledTimes(2)
    })
    expect(updateRow).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'recurring_types',
        id: 'rt2',
        values: { sort_order: 1 },
      }),
    )
    expect(updateRow).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'recurring_types',
        id: 'rt1',
        values: { sort_order: 2 },
      }),
    )
    expect(invalidate).toHaveBeenCalled()
  })
})

describe('RecurringTypeList after a reload', () => {
  it('shows the same page after a reload at the same URL', () => {
    const { first, second } = renderTwiceAtUrl(<RecurringTypeList />, '/recurring-types?current=2')
    expect(second).toBe(first)
  })
})
