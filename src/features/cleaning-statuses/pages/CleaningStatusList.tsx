import { useState } from 'react'
import { CreateButton, DeleteButton, EditButton, List, useTable } from '@refinedev/antd'
import { useCan, useInvalidate, useUpdate } from '@refinedev/core'
import { Button, Space, Table, message } from 'antd'
import { CloseOutlined, DragOutlined, SaveOutlined } from '@ant-design/icons'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import type { CleaningStatus } from '@/types/db'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { CleaningStatusRow } from '@/features/cleaning-statuses/components/CleaningStatusRow'

export function CleaningStatusList() {
  const { tableProps } = useTable<CleaningStatus>({
    syncWithLocation: true,
    sorters: { initial: [{ field: 'sort_order', order: 'asc' }] },
  })
  const { mutateAsync: updateRow } = useUpdate<CleaningStatus>()
  const invalidate = useInvalidate()
  const { data: canEdit } = useCan({ resource: 'cleaning_statuses', action: 'edit' })

  // `draft` is null when not editing; otherwise the reordered rows held in state.
  const [draft, setDraft] = useState<CleaningStatus[] | null>(null)
  const [saving, setSaving] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const serverRows = (tableProps.dataSource ?? []) as CleaningStatus[]
  const isEditing = draft !== null
  const rows = draft ?? serverRows

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const current = draft ?? serverRows
    const from = current.findIndex((r) => r.id === active.id)
    const to = current.findIndex((r) => r.id === over.id)
    if (from < 0 || to < 0) return
    // Re-number sort_order in state using the existing values, so the order values stay in the same slots.
    const slots = current.map((r) => r.sort_order)
    const moved = arrayMove(current, from, to).map((r, i) => ({
      ...r,
      sort_order: slots[i] ?? r.sort_order,
    }))
    setDraft(moved)
  }

  const cancel = () => {
    setDraft(null)
  }

  const save = async () => {
    if (!draft) return
    const original = new Map(serverRows.map((r) => [r.id, r.sort_order]))
    const changed = draft.filter((r) => original.get(r.id) !== r.sort_order)
    setSaving(true)
    try {
      await Promise.all(
        changed.map((r) =>
          updateRow({
            resource: 'cleaning_statuses',
            id: r.id,
            values: { sort_order: r.sort_order },
            successNotification: false,
          }),
        ),
      )
      await invalidate({ resource: 'cleaning_statuses', invalidates: ['list', 'many', 'detail'] })
      message.success('Order saved')
      setDraft(null)
    } catch {
      message.error('Could not save the new order')
    } finally {
      setSaving(false)
    }
  }

  return (
    <List
      headerButtons={
        <Space>
          {isEditing ? (
            <>
              <Button icon={<CloseOutlined />} onClick={cancel} disabled={saving}>
                Cancel
              </Button>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                onClick={() => void save()}
                loading={saving}
              >
                Save
              </Button>
            </>
          ) : (
            <Button
              icon={<DragOutlined />}
              onClick={() => {
                setDraft(serverRows)
              }}
              disabled={canEdit?.can !== true || serverRows.length < 2}
            >
              Reorder
            </Button>
          )}
          <CreateButton />
        </Space>
      }
    >
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={rows.map((r) => r.id)} strategy={verticalListSortingStrategy}>
          <Table<CleaningStatus>
            {...tableProps}
            size="small"
            dataSource={rows}
            rowKey="id"
            components={isEditing ? { body: { row: CleaningStatusRow } } : undefined}
          >
            <Table.Column<CleaningStatus> dataIndex="sort_order" title="Order" width={120} />
            <Table.Column<CleaningStatus>
              dataIndex="name"
              title="Name"
              render={(name: string, record) => (
                <ColorMotifTag motif={record.color_motif}>{name}</ColorMotifTag>
              )}
            />
            <Table.Column<CleaningStatus>
              title="Actions"
              width={200}
              render={(_, record) => (
                <Space>
                  <EditButton hideText size="small" recordItemId={record.id} disabled={isEditing} />
                  <DeleteButton
                    hideText
                    size="small"
                    recordItemId={record.id}
                    disabled={isEditing}
                  />
                </Space>
              )}
            />
          </Table>
        </SortableContext>
      </DndContext>
    </List>
  )
}
