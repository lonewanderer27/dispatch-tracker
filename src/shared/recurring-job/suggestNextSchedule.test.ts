import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import { describe, expect, it } from 'vitest'
import {
  isScheduleInPast,
  isScheduleWithinEffectivePeriod,
  shouldPromptAfterDone,
  suggestNextSchedule,
  wallClockToIso,
} from '@/shared/recurring-job/suggestNextSchedule'

dayjs.extend(utc)
dayjs.extend(timezone)

describe('suggestNextSchedule', () => {
  it('adds 7 days for weekly, 14 days for bi_weekly, and 1 month for monthly when upcoming', () => {
    const source = dayjs.tz('2026-01-15 09:00', 'America/Edmonton').toISOString()
    const now = dayjs.tz('2026-01-15 17:00', 'America/Edmonton').toDate()
    expect(
      suggestNextSchedule(source, 'weekly', 'America/Edmonton', now)?.format('YYYY-MM-DD HH:mm'),
    ).toBe('2026-01-22 09:00')
    expect(
      suggestNextSchedule(source, 'bi_weekly', 'America/Edmonton', now)?.format('YYYY-MM-DD HH:mm'),
    ).toBe('2026-01-29 09:00')
    expect(
      suggestNextSchedule(source, 'monthly', 'America/Edmonton', now)?.format('YYYY-MM-DD HH:mm'),
    ).toBe('2026-02-15 09:00')
  })

  it('advances old past jobs by whole cadence steps to the next upcoming date instead of suggesting a past date', () => {
    // Old weekly job from Fri 25 Sep 2026, checked on Tue 22 Dec 2026 -> Fri 25 Dec 2026
    const oldWeekly = dayjs.tz('2026-09-25 09:00', 'America/Edmonton').toISOString()
    const now = dayjs.tz('2026-12-22 15:00', 'America/Edmonton').toDate()
    expect(
      suggestNextSchedule(oldWeekly, 'weekly', 'America/Edmonton', now)?.format('YYYY-MM-DD HH:mm'),
    ).toBe('2026-12-25 09:00')

    // Old bi-weekly job from Mon 2 Nov 2026 -> 16 Nov -> 30 Nov -> 14 Dec -> Mon 28 Dec 2026
    const oldBiWeekly = dayjs.tz('2026-11-02 09:00', 'America/Edmonton').toISOString()
    expect(
      suggestNextSchedule(oldBiWeekly, 'bi_weekly', 'America/Edmonton', now)?.format(
        'YYYY-MM-DD HH:mm',
      ),
    ).toBe('2026-12-28 09:00')

    // Old monthly job from 21 Aug 2026 -> Sep 21 -> Oct 21 -> Nov 21 -> Dec 21 (past) -> Jan 21, 2027
    const oldMonthly = dayjs.tz('2026-08-21 09:00', 'America/Edmonton').toISOString()
    expect(
      suggestNextSchedule(oldMonthly, 'monthly', 'America/Edmonton', now)?.format(
        'YYYY-MM-DD HH:mm',
      ),
    ).toBe('2027-01-21 09:00')
  })

  it('preserves month-end day-of-month when advancing monthly past short months', () => {
    // Jan 31 -> Feb 28 (past on Mar 15) -> Mar 31 (not clamped to Mar 28)
    const jan31 = '2026-01-31T09:00:00.000Z'
    const mar15 = new Date('2026-03-15T12:00:00.000Z')
    expect(suggestNextSchedule(jan31, 'monthly', 'UTC', mar15)?.format('YYYY-MM-DD HH:mm')).toBe(
      '2026-03-31 09:00',
    )
  })

  it('advances a job earlier today to the next occurrence', () => {
    const earlierToday = '2026-12-22T09:00:00.000Z'
    const laterToday = new Date('2026-12-22T15:00:00.000Z')
    expect(
      suggestNextSchedule(earlierToday, 'weekly', 'UTC', laterToday)?.format('YYYY-MM-DD HH:mm'),
    ).toBe('2026-12-29 09:00')
  })

  it('keeps wall-clock time across DST spring-forward', () => {
    const beforeDst = '2026-03-01T16:00:00.000Z'
    const now = new Date('2026-03-02T00:00:00.000Z')
    const suggested = suggestNextSchedule(beforeDst, 'bi_weekly', 'America/Denver', now)
    expect(suggested?.format('YYYY-MM-DD HH:mm')).toBe('2026-03-15 09:00')
    expect(suggested ? wallClockToIso(suggested, 'America/Denver') : null).toBe(
      '2026-03-15T15:00:00.000Z',
    )
  })

  it('returns undefined for recurring (no definite date), unknown codes, or invalid dates', () => {
    expect(suggestNextSchedule('2026-01-15T16:00:00.000Z', 'recurring', 'UTC')).toBeUndefined()
    expect(suggestNextSchedule('2026-01-15T16:00:00.000Z', 'quarterly', 'UTC')).toBeUndefined()
    expect(suggestNextSchedule('not-a-date', 'weekly', 'UTC')).toBeUndefined()
  })
})

describe('isScheduleInPast', () => {
  it('detects past vs future wall-clock schedules in the target time zone', () => {
    const now = dayjs.tz('2026-12-22 15:00', 'America/Edmonton').toDate()
    expect(isScheduleInPast(dayjs('2026-12-22T14:59:00'), 'America/Edmonton', now)).toBe(true)
    expect(isScheduleInPast(dayjs('2026-12-22T15:01:00'), 'America/Edmonton', now)).toBe(false)
    expect(isScheduleInPast(dayjs('invalid'), 'America/Edmonton', now)).toBe(false)
  })
})

describe('isScheduleWithinEffectivePeriod', () => {
  it('checks inclusive bounds, allows null, and rejects invalid Dayjs objects', () => {
    const date = dayjs('2026-02-01T09:00:00')
    expect(isScheduleWithinEffectivePeriod(date, null)).toBe(true)
    expect(isScheduleWithinEffectivePeriod(date, '[2026-01-01,2026-02-15)')).toBe(true)
    expect(isScheduleWithinEffectivePeriod(date, '[2026-01-01,2026-02-01)')).toBe(false)
    expect(isScheduleWithinEffectivePeriod(dayjs('invalid'), null)).toBe(false)
  })
})

describe('shouldPromptAfterDone', () => {
  it('returns false when next_cleaning_job_id already exists or suggested date passes effective_period', () => {
    const now = new Date('2026-01-29T12:00:00Z')
    expect(shouldPromptAfterDone('2026-01-10T09:00:00Z', 'weekly', null, 'job-2', 'UTC', now)).toBe(
      false,
    )
    expect(
      shouldPromptAfterDone(
        '2026-01-28T09:00:00Z',
        'weekly',
        '[2026-01-01,2026-02-01)',
        null,
        'UTC',
        now,
      ),
    ).toBe(false)
  })

  it('skips prompting for an old job whose effective_period has already expired', () => {
    // Old job from 2026-09-25 with period ending 2026-10-31, marked Done on 2026-12-22
    expect(
      shouldPromptAfterDone(
        '2026-09-25T09:00:00Z',
        'weekly',
        '[2026-09-01,2026-10-31]',
        null,
        'UTC',
        new Date('2026-12-22T12:00:00Z'),
      ),
    ).toBe(false)
  })

  it('prompts for an old job when its advanced future occurrence is still within effective_period', () => {
    expect(
      shouldPromptAfterDone(
        '2026-09-25T09:00:00Z',
        'weekly',
        '[2026-09-01,2027-01-31]',
        null,
        'UTC',
        new Date('2026-12-22T12:00:00Z'),
      ),
    ).toBe(true)
  })

  it('prompts for recurring only while today is on or before effective_period end', () => {
    expect(
      shouldPromptAfterDone(
        '2026-01-10T09:00:00Z',
        'recurring',
        '[2026-01-01,2026-02-01)',
        null,
        'UTC',
        new Date('2026-01-31T12:00:00Z'),
      ),
    ).toBe(true)
    expect(
      shouldPromptAfterDone(
        '2026-01-10T09:00:00Z',
        'recurring',
        '[2026-01-01,2026-02-01)',
        null,
        'UTC',
        new Date('2026-02-01T12:00:00Z'),
      ),
    ).toBe(false)
    expect(
      shouldPromptAfterDone(
        '2026-01-10T09:00:00Z',
        'recurring',
        '[2026-01-01,)',
        null,
        'UTC',
        new Date('2029-02-01T12:00:00Z'),
      ),
    ).toBe(true)
  })

  it('returns false if effectivePeriod is malformed', () => {
    expect(
      shouldPromptAfterDone(
        '2026-01-10T09:00:00Z',
        'recurring',
        '[2026-02-31,)',
        null,
        'UTC',
        new Date('2026-01-15T12:00:00Z'),
      ),
    ).toBe(false)
  })
})
