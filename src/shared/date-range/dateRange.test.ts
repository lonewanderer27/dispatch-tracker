import { describe, expect, it } from 'vitest'
import {
  formatDateRangeInput,
  formatEffectivePeriod,
  isDateInRange,
  isValidIsoDate,
  parseDateRange,
  todayInTimeZone,
} from '@/shared/date-range/dateRange'

describe('isValidIsoDate', () => {
  it('accepts real calendar dates including leap days and rejects impossible dates', () => {
    expect(isValidIsoDate('2024-02-29')).toBe(true)
    expect(isValidIsoDate('2025-02-29')).toBe(false)
    expect(isValidIsoDate('2026-02-31')).toBe(false)
    expect(isValidIsoDate('2026-04-31')).toBe(false)
    expect(isValidIsoDate('2026-13-01')).toBe(false)
    expect(isValidIsoDate('2026/01/01')).toBe(false)
    expect(isValidIsoDate('not-a-date')).toBe(false)
    expect(isValidIsoDate('')).toBe(false)
  })
})

describe('parseDateRange', () => {
  it('parses closed, half-open, exclusive, and unbounded daterange literals', () => {
    expect(parseDateRange('[2026-01-01,2026-01-31]')).toEqual({
      startInclusive: '2026-01-01',
      endInclusive: '2026-01-31',
    })
    expect(parseDateRange('[2026-01-01,2026-02-01)')).toEqual({
      startInclusive: '2026-01-01',
      endInclusive: '2026-01-31',
    })
    expect(parseDateRange('(2026-01-01,2026-01-05]')).toEqual({
      startInclusive: '2026-01-02',
      endInclusive: '2026-01-05',
    })
    expect(parseDateRange('[2026-01-01,)')).toEqual({
      startInclusive: '2026-01-01',
      endInclusive: null,
    })
    expect(parseDateRange('(,2026-03-31]')).toEqual({
      startInclusive: null,
      endInclusive: '2026-03-31',
    })
    expect(parseDateRange('(,)')).toEqual({ startInclusive: null, endInclusive: null })
  })

  it('returns null for empty, inverted, malformed, or impossible calendar dates', () => {
    expect(parseDateRange('')).toBeNull()
    expect(parseDateRange('empty')).toBeNull()
    expect(parseDateRange('not-a-range')).toBeNull()
    expect(parseDateRange('[2026-04-01,2026-03-01]')).toBeNull()
    expect(parseDateRange('(2026-01-01,2026-01-02)')).toBeNull()
    expect(parseDateRange('[2026-02-31,2026-03-10]')).toBeNull()
    expect(parseDateRange('[abc,def]')).toBeNull()
  })
})

describe('formatDateRangeInput', () => {
  it('formats closed, half-bounded, and null ranges', () => {
    expect(formatDateRangeInput(null, null)).toBeNull()
    expect(formatDateRangeInput('2026-01-01', null)).toBe('[2026-01-01,)')
    expect(formatDateRangeInput(null, '2026-03-31')).toBe('(,2026-03-31]')
    expect(formatDateRangeInput('2026-01-01', '2026-03-31')).toBe('[2026-01-01,2026-03-31]')
    expect(formatDateRangeInput('2026-03-31', '2026-03-31')).toBe('[2026-03-31,2026-03-31]')
  })

  it('throws on impossible calendar dates or reversed bounds', () => {
    expect(() => formatDateRangeInput('2026-02-31', null)).toThrow(/valid YYYY-MM-DD/)
    expect(() => formatDateRangeInput(null, '2026-13-01')).toThrow(/valid YYYY-MM-DD/)
    expect(() => formatDateRangeInput('2026-04-01', '2026-03-31')).toThrow(/cannot be before/)
  })
})

describe('isDateInRange', () => {
  it('checks boundaries and rejects invalid isoDate or range strings', () => {
    expect(isDateInRange('2026-01-01', '[2026-01-01,2026-02-01)')).toBe(true)
    expect(isDateInRange('2026-01-31', '[2026-01-01,2026-02-01)')).toBe(true)
    expect(isDateInRange('2026-02-01', '[2026-01-01,2026-02-01)')).toBe(false)
    expect(isDateInRange('2026-02-31', '[2026-01-01,)')).toBe(false)
    expect(isDateInRange('2026-01-15', 'empty')).toBe(false)
  })
})

describe('formatEffectivePeriod', () => {
  it('formats closed, single-day, open, and invalid periods', () => {
    expect(formatEffectivePeriod('[2026-01-01,2026-03-31]')).toBe('Jan 1, 2026 – Mar 31, 2026')
    expect(formatEffectivePeriod('[2026-01-15,2026-01-15]')).toBe('Jan 15, 2026')
    expect(formatEffectivePeriod('[2026-01-01,)')).toBe('From Jan 1, 2026 (ongoing)')
    expect(formatEffectivePeriod('(,2026-03-31]')).toBe('Until Mar 31, 2026')
    expect(formatEffectivePeriod('(,)')).toBe('Always')
    expect(formatEffectivePeriod('[2026-02-31,)')).toBe('Invalid period')
  })
})

describe('todayInTimeZone', () => {
  it('returns the wall-clock calendar date in the given IANA zone', () => {
    const instant = new Date('2026-12-23T02:00:00Z')
    expect(todayInTimeZone('UTC', instant)).toBe('2026-12-23')
    expect(todayInTimeZone('America/Edmonton', instant)).toBe('2026-12-22')
  })
})
