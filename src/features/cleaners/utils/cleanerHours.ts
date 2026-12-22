import type { Dayjs } from 'dayjs'
import {
  formatEffectivePeriod,
  isDateInRange,
  parseDateRange,
  todayInTimeZone,
  type ParsedDateRange,
} from '@/shared/date-range/dateRange'
import type { CleanerHoursSummary } from '@/types/db'

export { formatEffectivePeriod, isDateInRange, parseDateRange, todayInTimeZone }
export type { ParsedDateRange }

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
