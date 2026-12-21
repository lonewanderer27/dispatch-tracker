import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import { cleanerHoursWeek } from '@/features/cleaning-jobs/utils/cleanerHoursWeek'

describe('cleanerHoursWeek', () => {
  it('returns null when schedule is missing or invalid', () => {
    expect(cleanerHoursWeek(undefined)).toBeNull()
    expect(cleanerHoursWeek(null)).toBeNull()
    expect(cleanerHoursWeek(dayjs('invalid'))).toBeNull()
  })

  it('returns Monday–Sunday for a mid-week date', () => {
    expect(cleanerHoursWeek(dayjs('2026-12-23T10:30:00'))).toEqual({
      dateFrom: '2026-12-21',
      dateTo: '2026-12-27',
    })
  })

  it('keeps Monday as the start of the week and Sunday as the end', () => {
    expect(cleanerHoursWeek(dayjs('2026-12-21T00:00:00'))).toEqual({
      dateFrom: '2026-12-21',
      dateTo: '2026-12-27',
    })
    expect(cleanerHoursWeek(dayjs('2026-12-27T23:45:00'))).toEqual({
      dateFrom: '2026-12-21',
      dateTo: '2026-12-27',
    })
  })

  it('crosses month and year boundaries cleanly', () => {
    expect(cleanerHoursWeek(dayjs('2026-12-31T14:00:00'))).toEqual({
      dateFrom: '2026-12-28',
      dateTo: '2027-01-03',
    })
  })
})
