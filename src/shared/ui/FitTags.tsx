import { Tag, Tooltip } from 'antd'
import { useLayoutEffect, useRef, useState } from 'react'
import { fitCount, TAG_GAP } from '@/shared/ui/fitCount'

export interface FitTag {
  id: string
  /** The text on the tag. */
  label: string
  /** Shown on hover over the tag, and for the "+N" tooltip when set. Defaults to the label. */
  title?: string
}

interface Props {
  tags: FitTag[]
}

/**
 * Tags in one row, as many as the cell is wide, in the order given. The rest collapse into a
 * "+N" tag whose tooltip names them. Tags are measured in a hidden copy of the row, so the count
 * follows the width when the window resizes. Renders nothing for an empty list.
 */
export function FitTags({ tags }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const tagRefs = useRef<(HTMLElement | null)[]>([])
  const plusRef = useRef<HTMLElement | null>(null)
  const [available, setAvailable] = useState<number | null>(null)
  const [widths, setWidths] = useState<number[]>([])
  const [plusWidth, setPlusWidth] = useState(0)
  // The widths depend only on the labels, so measure again only when they change.
  const labelKey = tags.map((tag) => tag.label).join('\u0000')

  // Measure the tags once per label list.
  useLayoutEffect(() => {
    setWidths(tags.map((_, i) => tagRefs.current[i]?.offsetWidth ?? 0))
    setPlusWidth(plusRef.current?.offsetWidth ?? 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the labels, not the array
  }, [labelKey])

  // Track the width of the cell, so the count follows a window resize.
  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => {
      setAvailable(el.clientWidth)
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      observer.disconnect()
    }
  }, [])

  if (tags.length === 0) return null

  // Before the first measurement every tag is shown.
  const shownCount =
    available === null || widths.length !== tags.length
      ? tags.length
      : fitCount(widths, plusWidth, available)
  const shown = tags.slice(0, shownCount)
  const rest = tags.slice(shownCount)

  return (
    <>
      <div ref={containerRef} style={{ display: 'flex', gap: TAG_GAP, minWidth: 0 }}>
        {shown.map((tag) => (
          <Tooltip key={tag.id} title={tag.title}>
            <Tag aria-label={tag.title} style={{ marginInlineEnd: 0, flex: 'none' }}>
              {tag.label}
            </Tag>
          </Tooltip>
        ))}
        {rest.length > 0 ? (
          <Tooltip title={rest.map((tag) => tag.title ?? tag.label).join(', ')}>
            <Tag style={{ marginInlineEnd: 0, flex: 'none' }}>{`+${String(rest.length)}`}</Tag>
          </Tooltip>
        ) : null}
      </div>
      {/* Hidden copy used only to measure the tags; never read by the user. */}
      <div
        aria-hidden
        data-measure
        style={{
          position: 'absolute',
          visibility: 'hidden',
          display: 'flex',
          gap: TAG_GAP,
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
        }}
      >
        {tags.map((tag, i) => (
          <Tag
            key={tag.id}
            ref={(el) => {
              tagRefs.current[i] = el
            }}
            style={{ marginInlineEnd: 0 }}
          >
            {tag.label}
          </Tag>
        ))}
        <Tag ref={plusRef} style={{ marginInlineEnd: 0 }}>{`+${String(tags.length)}`}</Tag>
      </div>
    </>
  )
}
