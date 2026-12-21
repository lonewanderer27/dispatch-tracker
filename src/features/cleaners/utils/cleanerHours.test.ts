import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import {
  findCurrentHours,
  formatEffectivePeriod,
  formatHoursLabel,
  isDateInRange,
  parseDateRange,
  periodStatus,
  sortCleanerHours,
  toCapacityHoursPayload,
  todayInTimeZone,
} from '@/features/cleaners/utils/cleanerHours'
import type { CleanerHoursSummary } from '@/types/db'

describe('todayInTimeZone', () => {
  it('formats the calendar date in the given IANA zone', () => {
    // 2026-12-22 02:00 UTC is still 2026-12-21 19:00 in America/Edmonton (UTC-7).
    const instant = new Date('2026-12-22T02:00:00Z')
    expect(todayInTimeZone('America/Edmonton', instant)).toBe('2026-12-21')
    expect(todayInTimeZone('UTC', instant)).toBe('2026-12-22')
  })
})

describe('parseDateRange and isDateInRange', () => {
  it('parses an ongoing range [YYYY-MM-DD,)', () => {
    expect(parseDateRange('[2026-01-01,)')).toEqual({
      startInclusive: '2026-01-01',
      endInclusive: null,
    })
    expect(isDateInRange('2025-12-31', '[2026-01-01,)')).toBe(false)
    expect(isDateInRange('2026-01-01', '[2026-01-01,)')).toBe(true)
    expect(isDateInRange('2030-05-01', '[2026-01-01,)')).toBe(true)
  })

  it('parses a bounded canonical range [start,end) with exclusive upper bound', () => {
    expect(parseDateRange('[2026-03-01,2026-03-16)')).toEqual({
      startInclusive: '2026-03-01',
      endInclusive: '2026-03-15',
    })
    expect(isDateInRange('2026-03-15', '[2026-03-01,2026-03-16)')).toBe(true)
    expect(isDateInRange('2026-03-16', '[2026-03-01,2026-03-16)')).toBe(false)
  })

  it('returns null for empty or invalid ranges', () => {
    expect(parseDateRange('empty')).toBeNull()
    expect(parseDateRange('')).toBeNull()
    expect(isDateInRange('2026-03-01', 'empty')).toBe(false)
  })
})

describe('findCurrentHours, sortCleanerHours, periodStatus', () => {
  const entries: CleanerHoursSummary[] = [
    { id: 'h3', hours: 25, effective_period: '[2027-01-01,)' },
    { id: 'h1', hours: 40, effective_period: '[2026-01-01,2026-12-01)' },
    { id: 'h2', hours: 32, effective_period: '[2026-12-01,2027-01-01)' },
  ]

  it('finds the entry covering today', () => {
    expect(findCurrentHours(entries, '2026-12-21')?.id).toBe('h2')
    expect(findCurrentHours(entries, '2025-12-31')).toBeNull()
  })

  it('sorts chronologically by start date', () => {
    expect(sortCleanerHours(entries).map((e) => e.id)).toEqual(['h1', 'h2', 'h3'])
  })

  it('classifies past, current, and upcoming periods', () => {
    expect(periodStatus('[2026-01-01,2026-12-01)', '2026-12-21')).toBe('past')
    expect(periodStatus('[2026-12-01,2027-01-01)', '2026-12-21')).toBe('current')
    expect(periodStatus('[2027-01-01,)', '2026-12-21')).toBe('upcoming')
  })
})

describe('formatting and payload helpers', () => {
  it('formats periods clearly', () => {
    expect(formatEffectivePeriod('[2026-01-01,)')).toBe('From Jan 1, 2026 (ongoing)')
    expect(formatEffectivePeriod('[2026-03-01,2026-03-16)')).toBe('Mar 1, 2026 – Mar 15, 2026')
    expect(formatEffectivePeriod('[2026-03-01,2026-03-02)')).toBe('Mar 1, 2026')
    expect(formatEffectivePeriod('(,2026-06-01)')).toBe('Until May 31, 2026')
  })

  it('formats hours with singular or plural unit', () => {
    expect(formatHoursLabel(1)).toBe('1 hr')
    expect(formatHoursLabel(40)).toBe('40 hrs')
    expect(formatHoursLabel(0)).toBe('0 hrs')
  })

  it('returns null fields when hours are omitted and ISO dates when provided', () => {
    expect(
      toCapacityHoursPayload({
        hours: null,
        effective_from: dayjs('2026-12-21'),
        effective_to: null,
      }),
    ).toEqual({ hours: null, effectiveFrom: null, effectiveTo: null })

    expect(
      toCapacityHoursPayload({
        hours: 32,
        effective_from: dayjs('2026-12-21'),
        effective_to: dayjs('2026-12-31'),
      }),
    ).toEqual({ hours: 32, effectiveFrom: '2026-12-21', effectiveTo: '2026-12-31' })
  })
})
