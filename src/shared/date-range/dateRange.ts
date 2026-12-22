export interface ParsedDateRange {
  startInclusive: string | null
  endInclusive: string | null
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** True when `isoDate` is a real YYYY-MM-DD calendar date (rejects e.g. "2026-02-31"). */
export function isValidIsoDate(isoDate: string): boolean {
  if (!ISO_DATE_RE.test(isoDate)) return false
  const parsed = new Date(`${isoDate}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === isoDate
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

/**
 * Formats inclusive YYYY-MM-DD bounds into a PostgreSQL daterange literal, or null if both are unset.
 * Validates both dates are real calendar dates and `effectiveFrom <= effectiveTo`.
 */
export function formatDateRangeInput(
  effectiveFrom: string | null,
  effectiveTo: string | null,
): string | null {
  if (effectiveFrom !== null && !isValidIsoDate(effectiveFrom)) {
    throw new Error('Effective start date must be a valid YYYY-MM-DD date')
  }
  if (effectiveTo !== null && !isValidIsoDate(effectiveTo)) {
    throw new Error('Effective end date must be a valid YYYY-MM-DD date')
  }
  if (effectiveFrom && effectiveTo && effectiveFrom > effectiveTo) {
    throw new Error('Effective end date cannot be before the start date')
  }
  if (!effectiveFrom && !effectiveTo) return null
  if (effectiveFrom && !effectiveTo) return `[${effectiveFrom},)`
  if (!effectiveFrom && effectiveTo) return `(,${effectiveTo}]`
  return `[${effectiveFrom ?? ''},${effectiveTo ?? ''}]`
}

/** Parses a PostgreSQL daterange string (e.g. "[2026-01-01,)") into inclusive ISO bounds. */
export function parseDateRange(period: string): ParsedDateRange | null {
  if (!period || period === 'empty') return null
  const match = /^([[(])([^,]*),([^)\]]*)([)\]])$/.exec(period.trim())
  if (!match) return null
  const [, openBracket = '[', rawStart = '', rawEnd = '', closeBracket = ')'] = match
  const trimmedStart = rawStart.trim()
  const trimmedEnd = rawEnd.trim()
  if (trimmedStart && !isValidIsoDate(trimmedStart)) return null
  if (trimmedEnd && !isValidIsoDate(trimmedEnd)) return null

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
  if (!isValidIsoDate(isoDate)) return false
  const parsed = parseDateRange(period)
  if (!parsed) return false
  if (parsed.startInclusive !== null && isoDate < parsed.startInclusive) return false
  if (parsed.endInclusive !== null && isoDate > parsed.endInclusive) return false
  return true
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
