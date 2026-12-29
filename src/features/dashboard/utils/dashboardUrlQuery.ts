import {
  DASHBOARD_PERIOD_KEYS,
  DEFAULT_DASHBOARD_QUERY,
  type DashboardPeriodKey,
  type DashboardQuery,
} from '@/features/dashboard/utils/dashboardPeriod'
import { isValidIsoDate } from '@/shared/date-range/dateRange'

function readDay(params: URLSearchParams, name: string): string | null {
  const raw = params.get(name)
  return raw !== null && isValidIsoDate(raw) ? raw : null
}

/** Parses URL search params into a DashboardQuery, falling back to defaults on invalid values. */
export function parseDashboardQuery(params: URLSearchParams): DashboardQuery {
  const rawPeriod = params.get('period')
  const period: DashboardPeriodKey =
    DASHBOARD_PERIOD_KEYS.find((key) => key === rawPeriod) ?? DEFAULT_DASHBOARD_QUERY.period
  return {
    period,
    dateFrom: period === 'custom' ? readDay(params, 'from') : null,
    dateTo: period === 'custom' ? readDay(params, 'to') : null,
  }
}

/** Serializes a DashboardQuery to URLSearchParams, omitting defaults so default URL stays clean. */
export function serializeDashboardQuery(query: DashboardQuery): URLSearchParams {
  const params = new URLSearchParams()
  if (query.period !== DEFAULT_DASHBOARD_QUERY.period) {
    params.set('period', query.period)
  }
  if (query.period === 'custom') {
    if (query.dateFrom) params.set('from', query.dateFrom)
    if (query.dateTo) params.set('to', query.dateTo)
  }
  return params
}
