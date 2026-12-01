import type { CSSProperties, HTMLAttributes } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

interface CleaningStatusRowProps extends HTMLAttributes<HTMLTableRowElement> {
  'data-row-key'?: string
}

/** Table body row (AntD `components.body.row`) that can be dragged with dnd-kit. */
export function CleaningStatusRow({ style, children, ...props }: CleaningStatusRowProps) {
  const id = props['data-row-key'] ?? ''
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  })

  const rowStyle: CSSProperties = {
    ...style,
    transform: CSS.Translate.toString(transform),
    transition,
    cursor: 'grab',
    ...(isDragging ? { opacity: 0.6, position: 'relative', zIndex: 1 } : {}),
  }

  return (
    <tr {...props} ref={setNodeRef} style={rowStyle} {...attributes} {...listeners}>
      {children}
    </tr>
  )
}
