import { describe, expect, it } from 'vitest'
import {
  formatComparisonCaption,
  resolveDashboardWindow,
  resolveMonthlyTrendRange,
} from '@/features/dashboard/utils/dashboardPeriod'

const NOW = new Date('2026-12-29T18:00:00Z') // Tue Dec 29, 2026 in America/Edmonton

describe('resolveDashboardWindow', () => {
  it('computes this_week Monday-Sunday and matching 7-day comparison', () => {
    expect(
      resolveDashboardWindow(
        { period: 'this_week', dateFrom: null, dateTo: null },
        'America/Edmonton',
        NOW,
      ),
    ).toEqual({
      dateFrom: '2026-12-28',
      dateTo: '2027-01-03',
      prevFrom: '2026-12-21',
      prevTo: '2026-12-27',
    })
  })

  it('computes this_month, last_3_months, last_6_months and this_year using full calendar months', () => {
    expect(
      resolveDashboardWindow(
        { period: 'this_month', dateFrom: null, dateTo: null },
        'America/Edmonton',
        NOW,
      ),
    ).toEqual({
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      prevFrom: '2026-11-01',
      prevTo: '2026-11-30',
    })
    expect(
      resolveDashboardWindow(
        { period: 'last_3_months', dateFrom: null, dateTo: null },
        'America/Edmonton',
        NOW,
      ),
    ).toEqual({
      dateFrom: '2026-10-01',
      dateTo: '2026-12-31',
      prevFrom: '2026-07-01',
      prevTo: '2026-09-30',
    })
    expect(
      resolveDashboardWindow(
        { period: 'last_6_months', dateFrom: null, dateTo: null },
        'America/Edmonton',
        NOW,
      ),
    ).toEqual({
      dateFrom: '2026-07-01',
      dateTo: '2026-12-31',
      prevFrom: '2026-01-01',
      prevTo: '2026-06-30',
    })
    expect(
      resolveDashboardWindow(
        { period: 'this_year', dateFrom: null, dateTo: null },
        'America/Edmonton',
        NOW,
      ),
    ).toEqual({
      dateFrom: '2026-01-01',
      dateTo: '2026-12-31',
      prevFrom: '2025-01-01',
      prevTo: '2025-12-31',
    })
  })

  it('handles custom range and swaps inverted bounds safely', () => {
    const win = resolveDashboardWindow(
      { period: 'custom', dateFrom: '2026-12-15', dateTo: '2026-12-01' },
      'America/Edmonton',
      NOW,
    )
    expect(win).toEqual({
      dateFrom: '2026-12-01',
      dateTo: '2026-12-15',
      prevFrom: '2026-11-16',
      prevTo: '2026-11-30',
    })
    expect(formatComparisonCaption(win)).toContain('Dec 1, 2026')
    expect(formatComparisonCaption(win)).toContain('Nov 30, 2026')
  })

  it('expands single-month windows to 6 months for monthly trend charts', () => {
    const monthWin = resolveDashboardWindow(
      { period: 'this_month', dateFrom: null, dateTo: null },
      'America/Edmonton',
      NOW,
    )
    expect(resolveMonthlyTrendRange(monthWin)).toEqual({
      dateFrom: '2026-07-01',
      dateTo: '2026-12-31',
      isTrailingSixMonths: true,
    })
    const qWin = resolveDashboardWindow(
      { period: 'last_3_months', dateFrom: null, dateTo: null },
      'America/Edmonton',
      NOW,
    )
    expect(resolveMonthlyTrendRange(qWin)).toEqual({
      dateFrom: '2026-10-01',
      dateTo: '2026-12-31',
      isTrailingSixMonths: false,
    })
  })
})
