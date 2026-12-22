import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import { isDateInRange, parseDateRange, todayInTimeZone } from '@/shared/date-range/dateRange'

dayjs.extend(utc)
dayjs.extend(timezone)

/** Converts a wall-clock Dayjs picker value in `timeZone` to a UTC ISO string. */
export function wallClockToIso(schedule: Dayjs, timeZone: string): string {
  return dayjs.tz(schedule.format('YYYY-MM-DD HH:mm:ss'), timeZone).toISOString()
}

/**
 * Suggests the next wall-clock Dayjs schedule in `timeZone` for a recurring cleaning job.
 * Returns undefined for `recurring` (no definite date) or unknown codes.
 */
export function suggestNextSchedule(
  sourceScheduleIso: string,
  recurringCode: string,
  timeZone: string,
): Dayjs | undefined {
  const localWallClock = dayjs(dayjs(sourceScheduleIso).tz(timeZone).format('YYYY-MM-DDTHH:mm:ss'))
  if (!localWallClock.isValid()) return undefined

  switch (recurringCode) {
    case 'weekly':
      return localWallClock.add(7, 'day')
    case 'bi_weekly':
      return localWallClock.add(14, 'day')
    case 'monthly':
      return localWallClock.add(1, 'month')
    case 'recurring':
    default:
      return undefined
  }
}

/** True when `schedule` (wall-clock YYYY-MM-DD) falls inside `effectivePeriod`, or when unset. */
export function isScheduleWithinEffectivePeriod(
  schedule: Dayjs,
  effectivePeriod: string | null | undefined,
): boolean {
  if (!effectivePeriod) return true
  return isDateInRange(schedule.format('YYYY-MM-DD'), effectivePeriod)
}

/**
 * True when the post-Done prompt should open: no next job is scheduled yet, and the next
 * occurrence (or today for `recurring`) is within `effectivePeriod`.
 */
export function shouldPromptAfterDone(
  sourceScheduleIso: string,
  recurringCode: string,
  effectivePeriod: string | null | undefined,
  nextCleaningJobId: string | null,
  timeZone: string,
  now: Date = new Date(),
): boolean {
  if (nextCleaningJobId !== null) return false
  if (!effectivePeriod) return true

  const suggested = suggestNextSchedule(sourceScheduleIso, recurringCode, timeZone)
  if (suggested !== undefined) {
    return isScheduleWithinEffectivePeriod(suggested, effectivePeriod)
  }

  const parsed = parseDateRange(effectivePeriod)
  if (!parsed) return false
  if (parsed.endInclusive === null) return true
  return todayInTimeZone(timeZone, now) <= parsed.endInclusive
}
