import type { CSSProperties, HTMLAttributes } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

interface SortableHeaderCellProps extends HTMLAttributes<HTMLTableCellElement> {
  'data-key'?: string
}

/**
 * A column header (AntD `components.header.cell`) that can be dragged to a new place. The column
 * key comes from `data-key`; a header without one (Actions) is not draggable.
 */
export function SortableHeaderCell({ style, children, ...props }: SortableHeaderCellProps) {
  const id = props['data-key'] ?? ''
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: id === '',
  })

  const cellStyle: CSSProperties = {
    ...style,
    transform: CSS.Translate.toString(transform),
    transition,
    ...(isDragging ? { opacity: 0.6, zIndex: 1 } : {}),
    ...(id === '' ? {} : { cursor: 'grab' }),
  }

  return (
    // The drag attributes give the cell role="button"; a header stays a column header for assistive tech.
    <th
      {...props}
      ref={setNodeRef}
      style={cellStyle}
      {...attributes}
      role={undefined}
      aria-roledescription={undefined}
      {...listeners}
    >
      {children}
    </th>
  )
}
