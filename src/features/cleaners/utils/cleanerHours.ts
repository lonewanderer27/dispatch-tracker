import type { Dayjs } from 'dayjs'
import type { CleanerHoursSummary } from '@/types/db'

export interface ParsedDateRange {
  startInclusive: string | null
  endInclusive: string | null
}

export interface CapacityHoursFormValues {
  hours?: number | null
  effective_from?: Dayjs | null
  effective_to?: Dayjs | null
}

export interface CapacityHoursPayload {
  hours: number | null
  effectiveFrom: string | null
  effectiveTo: string | null
}

function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + days))
  return dt.toISOString().slice(0, 10)
}

function formatIsoDate(isoDate: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** Today's YYYY-MM-DD wall-clock date in the given IANA time zone. */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** Parses a PostgreSQL daterange string (e.g. "[2026-01-01,)") into inclusive ISO bounds. */
export function parseDateRange(period: string): ParsedDateRange | null {
  if (!period || period === 'empty') return null
  const match = /^([[(])([^,]*),([^)\]]*)([)\]])$/.exec(period.trim())
  if (!match) return null
  const [, openBracket = '[', rawStart = '', rawEnd = '', closeBracket = ')'] = match
  const trimmedStart = rawStart.trim()
  const trimmedEnd = rawEnd.trim()
  const startInclusive = trimmedStart
    ? openBracket === '['
      ? trimmedStart
      : addDaysIso(trimmedStart, 1)
    : null
  const endInclusive = trimmedEnd
    ? closeBracket === ']'
      ? trimmedEnd
      : addDaysIso(trimmedEnd, -1)
    : null
  if (startInclusive !== null && endInclusive !== null && startInclusive > endInclusive) {
    return null
  }
  return { startInclusive, endInclusive }
}

/** True when `isoDate` (YYYY-MM-DD) falls inside the PostgreSQL daterange `period`. */
export function isDateInRange(isoDate: string, period: string): boolean {
  const parsed = parseDateRange(period)
  if (!parsed) return false
  if (parsed.startInclusive !== null && isoDate < parsed.startInclusive) return false
  if (parsed.endInclusive !== null && isoDate > parsed.endInclusive) return false
  return true
}

/** Finds the capacity hours entry active on `todayIso`, or null if none covers that date. */
export function findCurrentHours(
  entries: readonly CleanerHoursSummary[],
  todayIso: string,
): CleanerHoursSummary | null {
  return entries.find((entry) => isDateInRange(todayIso, entry.effective_period)) ?? null
}

/** Sorts capacity hours entries chronologically by effective start date (unbounded start first). */
export function sortCleanerHours(entries: readonly CleanerHoursSummary[]): CleanerHoursSummary[] {
  return [...entries].sort((a, b) => {
    const startA = parseDateRange(a.effective_period)?.startInclusive ?? ''
    const startB = parseDateRange(b.effective_period)?.startInclusive ?? ''
    return startA.localeCompare(startB)
  })
}

export type PeriodStatus = 'current' | 'upcoming' | 'past'

/** Classifies a daterange relative to `todayIso`. */
export function periodStatus(period: string, todayIso: string): PeriodStatus | null {
  const parsed = parseDateRange(period)
  if (!parsed) return null
  if (isDateInRange(todayIso, period)) return 'current'
  if (parsed.startInclusive !== null && parsed.startInclusive > todayIso) return 'upcoming'
  return 'past'
}

/** Human-readable label for a PostgreSQL daterange effective period. */
export function formatEffectivePeriod(period: string): string {
  const parsed = parseDateRange(period)
  if (!parsed) return 'Invalid period'
  const { startInclusive, endInclusive } = parsed
  if (startInclusive !== null && endInclusive !== null) {
    if (startInclusive === endInclusive) return formatIsoDate(startInclusive)
    return `${formatIsoDate(startInclusive)} – ${formatIsoDate(endInclusive)}`
  }
  if (startInclusive !== null) return `From ${formatIsoDate(startInclusive)} (ongoing)`
  if (endInclusive !== null) return `Until ${formatIsoDate(endInclusive)}`
  return 'Always'
}

/** Formats an integer hours count with unit ("1 hr", "40 hrs"). */
export function formatHoursLabel(hours: number): string {
  return `${String(hours)} ${hours === 1 ? 'hr' : 'hrs'}`
}

/** Extracts RPC-ready capacity fields; returns nulls when hours are left blank. */
export function toCapacityHoursPayload(values: CapacityHoursFormValues): CapacityHoursPayload {
  if (values.hours === null || values.hours === undefined) {
    return { hours: null, effectiveFrom: null, effectiveTo: null }
  }
  return {
    hours: values.hours,
    effectiveFrom: values.effective_from ? values.effective_from.format('YYYY-MM-DD') : null,
    effectiveTo: values.effective_to ? values.effective_to.format('YYYY-MM-DD') : null,
  }
}
