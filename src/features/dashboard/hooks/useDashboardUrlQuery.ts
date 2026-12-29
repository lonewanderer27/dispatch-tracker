import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import {
  resolveDashboardWindow,
  type DashboardQuery,
  type ResolvedDateWindow,
} from '@/features/dashboard/utils/dashboardPeriod'
import {
  parseDashboardQuery,
  serializeDashboardQuery,
} from '@/features/dashboard/utils/dashboardUrlQuery'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

/** Keeps the dashboard period filter in URL search params and resolves concrete date bounds. */
export function useDashboardUrlQuery(): {
  query: DashboardQuery
  window: ResolvedDateWindow
  timeZone: string
  setQuery: (next: DashboardQuery) => void
} {
  const [searchParams, setSearchParams] = useSearchParams()
  const { timeZone } = usePreferredTimeZone()

  const query = useMemo(() => parseDashboardQuery(searchParams), [searchParams])
  const window = useMemo(() => resolveDashboardWindow(query, timeZone), [query, timeZone])

  const setQuery = useCallback(
    (next: DashboardQuery) => {
      setSearchParams(serializeDashboardQuery(next), { replace: true })
    },
    [setSearchParams],
  )

  return { query, window, timeZone, setQuery }
}
