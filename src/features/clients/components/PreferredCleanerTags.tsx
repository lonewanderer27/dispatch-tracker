import { useMemo } from 'react'
import { cleanerLabel } from '@/shared/cleaner/cleanerLabel'
import { compareCleaners } from '@/shared/cleaner/cleanerOrder'
import { FitTags } from '@/shared/ui/FitTags'
import type { Cleaner } from '@/types/db'

interface Props {
  cleaners: Cleaner[]
}

/** A client's preferred cleaners as full-name tags, in name order. Nobody shows a dash. */
export function PreferredCleanerTags({ cleaners }: Props) {
  const tags = useMemo(
    () =>
      [...cleaners]
        .sort(compareCleaners)
        .map((cleaner) => ({ id: cleaner.id, label: cleanerLabel(cleaner) })),
    [cleaners],
  )
  if (tags.length === 0) return <>-</>
  return <FitTags tags={tags} />
}
