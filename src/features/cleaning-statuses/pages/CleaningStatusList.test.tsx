import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CleaningStatusList } from '@/features/cleaning-statuses/pages/CleaningStatusList'
import { renderTwiceAtUrl } from '@/test/renderAtUrl'

const updateRow = vi.fn()
const invalidate = vi.fn()
const canState = vi.hoisted(() => ({ edit: true }))
const dnd = vi.hoisted(() => ({
  onDragEnd: null as
    null | ((event: { active: { id: string }; over: { id: string } | null }) => void),
}))

const rows = [
  { id: 's1', name: 'Booked', sort_order: 1, color_motif: 'blue' },
  { id: 's2', name: 'Confirmed', sort_order: 2, color_motif: 'green' },
  { id: 's3', name: 'Done', sort_order: 4, color_motif: 'gray' },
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
// Capture the drag-end handler so a test can simulate a drop without a real pointer.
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

// Rows are queried by class: in edit mode dnd-kit gives each row role="button" for drag a11y.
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

describe('CleaningStatusList reordering', () => {
  it('disables the Reorder button when the user cannot edit cleaning_statuses', () => {
    canState.edit = false
    render(<CleaningStatusList />)
    expect(screen.getByRole('button', { name: /reorder/i })).toBeDisabled()
  })

  it('starts out read-only with a Reorder button', () => {
    render(<CleaningStatusList />)
    expect(screen.getByRole('button', { name: /reorder/i })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()
    expect(names()).toEqual(['Booked', 'Confirmed', 'Done'])
  })

  it('enters edit mode with Save and Cancel, and disables row actions', async () => {
    render(<CleaningStatusList />)
    await userEvent.click(screen.getByRole('button', { name: /reorder/i }))
    expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument()
    for (const button of screen.getAllByRole('button', { name: /^(edit|delete)$/ })) {
      expect(button).toBeDisabled()
    }
  })

  it('moves a row in state and reuses the existing order values', async () => {
    render(<CleaningStatusList />)
    await userEvent.click(screen.getByRole('button', { name: /reorder/i }))
    drop('s3', 's1')
    await waitFor(() => {
      expect(names()).toEqual(['Done', 'Booked', 'Confirmed'])
    })
    expect(orders()).toEqual(['1', '2', '4'])
    expect(updateRow).not.toHaveBeenCalled()
  })

  it('ignores a drop outside the list or onto itself', async () => {
    render(<CleaningStatusList />)
    await userEvent.click(screen.getByRole('button', { name: /reorder/i }))
    drop('s1', null)
    drop('s1', 's1')
    expect(names()).toEqual(['Booked', 'Confirmed', 'Done'])
  })

  it('Cancel restores the saved order without saving', async () => {
    render(<CleaningStatusList />)
    await userEvent.click(screen.getByRole('button', { name: /reorder/i }))
    drop('s3', 's1')
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(names()).toEqual(['Booked', 'Confirmed', 'Done'])
    expect(screen.getByRole('button', { name: /reorder/i })).toBeInTheDocument()
    expect(updateRow).not.toHaveBeenCalled()
  })

  it('Save writes only the rows whose order changed, then leaves edit mode', async () => {
    render(<CleaningStatusList />)
    await userEvent.click(screen.getByRole('button', { name: /reorder/i }))
    // Swap Booked and Confirmed; Done keeps sort_order 4 and is not written.
    drop('s2', 's1')
    await userEvent.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(() => {
      expect(updateRow).toHaveBeenCalledTimes(2)
    })
    expect(updateRow).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'cleaning_statuses',
        id: 's2',
        values: { sort_order: 1 },
      }),
    )
    expect(updateRow).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: 'cleaning_statuses',
        id: 's1',
        values: { sort_order: 2 },
      }),
    )
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /reorder/i })).toBeInTheDocument()
    })
    expect(invalidate).toHaveBeenCalled()
  })

  it('stays in edit mode when saving fails', async () => {
    updateRow.mockRejectedValue(new Error('boom'))
    render(<CleaningStatusList />)
    await userEvent.click(screen.getByRole('button', { name: /reorder/i }))
    drop('s2', 's1')
    await userEvent.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(() => {
      expect(updateRow).toHaveBeenCalled()
    })
    expect(await screen.findByRole('button', { name: /save/i })).toBeEnabled()
    expect(names()).toEqual(['Confirmed', 'Booked', 'Done'])
  })
})

describe('CleaningStatusList after a reload', () => {
  it('shows the same page after a reload at the same URL', () => {
    const { first, second } = renderTwiceAtUrl(
      <CleaningStatusList />,
      '/cleaning-statuses?current=2',
    )
    expect(second).toBe(first)
  })
})
