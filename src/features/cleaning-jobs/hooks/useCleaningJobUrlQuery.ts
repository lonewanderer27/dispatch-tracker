// The Cleaning Jobs query (filters, sort, page) kept in the URL, so refresh, Back and shared links
// work. Same shape as useState: [query, setQuery]. Writes replace the whole query string.
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { parseQuery, serializeQuery } from '@/features/cleaning-jobs/utils/cleaningJobUrlQuery'

export function useCleaningJobUrlQuery(): [CleaningJobQuery, (next: CleaningJobQuery) => void] {
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => parseQuery(params), [params])
  const setQuery = useCallback(
    (next: CleaningJobQuery) => {
      setParams(serializeQuery(next))
    },
    [setParams],
  )
  return [query, setQuery]
}
