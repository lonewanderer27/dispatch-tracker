import { describe, expect, it } from 'vitest'
import { DEFAULT_DASHBOARD_QUERY } from '@/features/dashboard/utils/dashboardPeriod'
import {
  parseDashboardQuery,
  serializeDashboardQuery,
} from '@/features/dashboard/utils/dashboardUrlQuery'

describe('dashboardUrlQuery', () => {
  it('reads empty params as default and serializes default as empty', () => {
    expect(parseDashboardQuery(new URLSearchParams())).toEqual(DEFAULT_DASHBOARD_QUERY)
    expect(serializeDashboardQuery(DEFAULT_DASHBOARD_QUERY).toString()).toBe('')
  })

  it('round-trips non-default periods and custom dates', () => {
    const query = { period: 'custom' as const, dateFrom: '2026-11-01', dateTo: '2026-11-30' }
    const params = serializeDashboardQuery(query)
    expect(params.toString()).toBe('period=custom&from=2026-11-01&to=2026-11-30')
    expect(parseDashboardQuery(params)).toEqual(query)
  })

  it('falls back on bad period or invalid calendar dates', () => {
    expect(parseDashboardQuery(new URLSearchParams('period=bogus&from=2026-02-31&to=bad'))).toEqual(
      DEFAULT_DASHBOARD_QUERY,
    )
    expect(
      parseDashboardQuery(new URLSearchParams('period=custom&from=2026-02-31&to=2026-12-01')),
    ).toEqual({ period: 'custom', dateFrom: null, dateTo: '2026-12-01' })
  })
})
