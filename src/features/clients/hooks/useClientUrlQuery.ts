// The Clients query (search, sort, page) kept in the URL, so refresh, Back and shared links work.
// Same shape as useState: [query, setQuery]. Writes replace the whole query string.
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { ClientQuery } from '@/features/clients/utils/clientQuery'
import { parseClientQuery, serializeClientQuery } from '@/features/clients/utils/clientUrlQuery'

export function useClientUrlQuery(): [ClientQuery, (next: ClientQuery) => void] {
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => parseClientQuery(params), [params])
  const setQuery = useCallback(
    (next: ClientQuery) => {
      setParams(serializeClientQuery(next))
    },
    [setParams],
  )
  return [query, setQuery]
}
