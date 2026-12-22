import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import {
  isScheduleWithinEffectivePeriod,
  shouldPromptAfterDone,
  suggestNextSchedule,
  wallClockToIso,
} from '@/shared/recurring-job/suggestNextSchedule'

describe('suggestNextSchedule', () => {
  it('adds 7 days for weekly, 14 days for bi_weekly, and 1 month for monthly in wall-clock time', () => {
    const source = '2026-01-15T16:00:00.000Z'
    expect(
      suggestNextSchedule(source, 'weekly', 'America/Edmonton')?.format('YYYY-MM-DD HH:mm'),
    ).toBe('2026-01-22 09:00')
    expect(
      suggestNextSchedule(source, 'bi_weekly', 'America/Edmonton')?.format('YYYY-MM-DD HH:mm'),
    ).toBe('2026-01-29 09:00')
    expect(
      suggestNextSchedule(source, 'monthly', 'America/Edmonton')?.format('YYYY-MM-DD HH:mm'),
    ).toBe('2026-02-15 09:00')
  })

  it('keeps wall-clock time across DST spring-forward', () => {
    const beforeDst = '2026-03-01T16:00:00.000Z'
    const suggested = suggestNextSchedule(beforeDst, 'bi_weekly', 'America/Denver')
    expect(suggested?.format('YYYY-MM-DD HH:mm')).toBe('2026-03-15 09:00')
    expect(suggested ? wallClockToIso(suggested, 'America/Denver') : null).toBe(
      '2026-03-15T15:00:00.000Z',
    )
  })

  it('returns undefined for recurring (no definite date)', () => {
    expect(suggestNextSchedule('2026-01-15T16:00:00.000Z', 'recurring', 'UTC')).toBeUndefined()
  })
})

describe('isScheduleWithinEffectivePeriod', () => {
  it('checks inclusive bounds and allows null', () => {
    const date = dayjs('2026-02-01T09:00:00')
    expect(isScheduleWithinEffectivePeriod(date, null)).toBe(true)
    expect(isScheduleWithinEffectivePeriod(date, '[2026-01-01,2026-02-15)')).toBe(true)
    expect(isScheduleWithinEffectivePeriod(date, '[2026-01-01,2026-02-01)')).toBe(false)
  })
})

describe('shouldPromptAfterDone', () => {
  it('returns false when next_cleaning_job_id already exists or suggested date passes effective_period', () => {
    expect(shouldPromptAfterDone('2026-01-10T09:00:00Z', 'weekly', null, 'job-2', 'UTC')).toBe(
      false,
    )
    expect(
      shouldPromptAfterDone(
        '2026-01-28T09:00:00Z',
        'weekly',
        '[2026-01-01,2026-02-01)',
        null,
        'UTC',
      ),
    ).toBe(false)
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
  })
})
