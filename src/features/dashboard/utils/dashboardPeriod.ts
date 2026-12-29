import { isValidIsoDate, todayInTimeZone } from '@/shared/date-range/dateRange'

export type DashboardPeriodKey =
  'this_week' | 'this_month' | 'last_3_months' | 'last_6_months' | 'this_year' | 'custom'

export const DEFAULT_PERIOD: DashboardPeriodKey = 'this_month'

export const DASHBOARD_PERIOD_LABELS: Record<DashboardPeriodKey, string> = {
  this_week: 'This week',
  this_month: 'This month',
  last_3_months: 'Last 3 months',
  last_6_months: 'Last 6 months',
  this_year: 'This year',
  custom: 'Custom range',
}

export const DASHBOARD_PERIOD_KEYS = Object.keys(
  DASHBOARD_PERIOD_LABELS,
) as readonly DashboardPeriodKey[]

export interface DashboardQuery {
  period: DashboardPeriodKey
  dateFrom: string | null
  dateTo: string | null
}

export const DEFAULT_DASHBOARD_QUERY: DashboardQuery = {
  period: DEFAULT_PERIOD,
  dateFrom: null,
  dateTo: null,
}

export interface ResolvedDateWindow {
  dateFrom: string
  dateTo: string
  prevFrom: string
  prevTo: string
}

function parseIsoParts(isoDate: string): [number, number, number] {
  const [y = 2026, m = 1, d = 1] = isoDate.split('-').map(Number)
  return [y, m, d]
}

function toIsoUtc(year: number, month1: number, day: number): string {
  return new Date(Date.UTC(year, month1 - 1, day)).toISOString().slice(0, 10)
}

function addDaysIso(isoDate: string, offsetDays: number): string {
  const [y, m, d] = parseIsoParts(isoDate)
  return toIsoUtc(y, m, d + offsetDays)
}

function monthBounds(year: number, month1: number): { start: string; end: string } {
  const start = toIsoUtc(year, month1, 1)
  const end = toIsoUtc(year, month1 + 1, 0)
  return { start, end }
}

function daysInclusive(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = parseIsoParts(fromIso)
  const [ty, tm, td] = parseIsoParts(toIso)
  const ms = Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)
  return Math.floor(ms / 86_400_000) + 1
}

function isFullMonthRange(fromIso: string, toIso: string): boolean {
  const [, , fd] = parseIsoParts(fromIso)
  const [ty, tm] = parseIsoParts(toIso)
  return fd === 1 && monthBounds(ty, tm).end === toIso
}

export interface TrailingTrendRange {
  dateFrom: string
  dateTo: string
  isTrailingSixMonths: boolean
}

/**
 * Ensures monthly trend charts have at least 6 months of context when a narrow
 * single-month or weekly filter is active, while respecting broader ranges.
 */
export function resolveMonthlyTrendRange(window: ResolvedDateWindow): TrailingTrendRange {
  const [fy, fm] = parseIsoParts(window.dateFrom)
  const [ty, tm] = parseIsoParts(window.dateTo)
  const monthSpan = (ty - fy) * 12 + (tm - fm) + 1
  if (monthSpan < 2) {
    return {
      dateFrom: monthBounds(ty, tm - 5).start,
      dateTo: window.dateTo,
      isTrailingSixMonths: true,
    }
  }
  return {
    dateFrom: window.dateFrom,
    dateTo: window.dateTo,
    isTrailingSixMonths: false,
  }
}

/** Resolves a DashboardQuery into concrete inclusive [dateFrom, dateTo] and comparison bounds. */
export function resolveDashboardWindow(
  query: DashboardQuery,
  timeZone: string,
  now: Date = new Date(),
): ResolvedDateWindow {
  const today = todayInTimeZone(timeZone, now)
  const [year, month, day] = parseIsoParts(today)
  let dateFrom: string
  let dateTo: string

  switch (query.period) {
    case 'this_week': {
      const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
      const offsetToMonday = dow === 0 ? -6 : 1 - dow
      dateFrom = addDaysIso(today, offsetToMonday)
      dateTo = addDaysIso(dateFrom, 6)
      break
    }
    case 'this_month': {
      const bounds = monthBounds(year, month)
      dateFrom = bounds.start
      dateTo = bounds.end
      break
    }
    case 'last_3_months': {
      const startBounds = monthBounds(year, month - 2)
      const endBounds = monthBounds(year, month)
      dateFrom = startBounds.start
      dateTo = endBounds.end
      break
    }
    case 'last_6_months': {
      const startBounds = monthBounds(year, month - 5)
      const endBounds = monthBounds(year, month)
      dateFrom = startBounds.start
      dateTo = endBounds.end
      break
    }
    case 'this_year': {
      dateFrom = `${String(year)}-01-01`
      dateTo = `${String(year)}-12-31`
      break
    }
    case 'custom': {
      const fallback = monthBounds(year, month)
      const validFrom = query.dateFrom && isValidIsoDate(query.dateFrom) ? query.dateFrom : null
      const validTo = query.dateTo && isValidIsoDate(query.dateTo) ? query.dateTo : null
      const rawFrom = validFrom ?? validTo ?? fallback.start
      const rawTo = validTo ?? validFrom ?? fallback.end
      if (rawFrom <= rawTo) {
        dateFrom = rawFrom
        dateTo = rawTo
      } else {
        dateFrom = rawTo
        dateTo = rawFrom
      }
      break
    }
  }

  let prevFrom: string
  const prevTo = addDaysIso(dateFrom, -1)
  if (isFullMonthRange(dateFrom, dateTo)) {
    const [fy, fm] = parseIsoParts(dateFrom)
    const [ty, tm] = parseIsoParts(dateTo)
    const monthSpan = (ty - fy) * 12 + (tm - fm) + 1
    prevFrom = monthBounds(fy, fm - monthSpan).start
  } else {
    const count = daysInclusive(dateFrom, dateTo)
    prevFrom = addDaysIso(dateFrom, -count)
  }
  return { dateFrom, dateTo, prevFrom, prevTo }
}

function shortDate(isoDate: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** Human-readable comparison caption such as "Comparing Dec 1 – Dec 31, 2026 vs Oct 31 – Nov 30, 2026". */
export function formatComparisonCaption(window: ResolvedDateWindow): string {
  return `Comparing ${shortDate(window.dateFrom)} – ${shortDate(window.dateTo)} vs ${shortDate(window.prevFrom)} – ${shortDate(window.prevTo)}`
}
