import { useMemo } from 'react'
import { Flex, Tag } from 'antd'
import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'
import { compareCleaners } from '@/shared/cleaner/cleanerOrder'
import type { Cleaner } from '@/types/db'

interface Props {
  cleaners: Cleaner[]
  /** Stack one cleaner per row instead of wrapping horizontally. */
  vertical?: boolean
}

/**
 * A client's preferred cleaners as full-name tags, in name order. Every cleaner is shown: the tags
 * wrap onto the next line when the cell is narrow (or stack one per row when `vertical` is set),
 * rather than collapse into "+N". Nobody shows a dash.
 */
export function PreferredCleanerTags({ cleaners, vertical = false }: Props) {
  const tags = useMemo(
    () =>
      [...cleaners]
        .sort(compareCleaners)
        .map((cleaner) => ({ id: cleaner.id, label: cleanerLabel(cleaner) })),
    [cleaners],
  )
  if (tags.length === 0) return <>-</>
  return (
    <Flex
      vertical={vertical}
      wrap={!vertical}
      align={vertical ? 'flex-start' : undefined}
      gap={4}
      style={{ minWidth: 0 }}
    >
      {tags.map((tag) => (
        <Tag key={tag.id} style={{ marginInlineEnd: 0 }}>
          {tag.label}
        </Tag>
      ))}
    </Flex>
  )
}
