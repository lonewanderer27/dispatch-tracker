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

function nowWallClockInZone(timeZone: string, now: Date): Dayjs {
  return dayjs(dayjs(now).tz(timeZone).format('YYYY-MM-DDTHH:mm:ss'))
}

/** True when a picked wall-clock `schedule` in `timeZone` is strictly earlier than `now`. */
export function isScheduleInPast(
  schedule: Dayjs,
  timeZone: string,
  now: Date = new Date(),
): boolean {
  if (!schedule.isValid()) return false
  return schedule.isBefore(nowWallClockInZone(timeZone, now))
}

function stepSchedule(base: Dayjs, recurringCode: string, step: number): Dayjs | undefined {
  switch (recurringCode) {
    case 'weekly':
      return base.add(step * 7, 'day')
    case 'bi_weekly':
      return base.add(step * 14, 'day')
    case 'monthly':
      return base.add(step, 'month')
    case 'recurring':
    default:
      return undefined
  }
}

/**
 * Suggests the next upcoming wall-clock Dayjs schedule in `timeZone` for a recurring cleaning job.
 * Advances by whole cadence steps (`+7d`, `+14d`, `+1 month` from the source date) until the
 * suggested date/time is at or after `now` in `timeZone` so old jobs never suggest a past date.
 * Returns undefined for `recurring` (no definite date) or unknown codes.
 */
export function suggestNextSchedule(
  sourceScheduleIso: string,
  recurringCode: string,
  timeZone: string,
  now: Date = new Date(),
): Dayjs | undefined {
  const localWallClock = dayjs(dayjs(sourceScheduleIso).tz(timeZone).format('YYYY-MM-DDTHH:mm:ss'))
  if (!localWallClock.isValid()) return undefined

  const first = stepSchedule(localWallClock, recurringCode, 1)
  if (first === undefined) return undefined

  const nowWallClock = nowWallClockInZone(timeZone, now)
  let step = 1
  let candidate = first
  while (candidate.isBefore(nowWallClock) && step < 1000) {
    step += 1
    const next = stepSchedule(localWallClock, recurringCode, step)
    if (next === undefined) return undefined
    candidate = next
  }
  return candidate
}

/** True when `schedule` (wall-clock YYYY-MM-DD) falls inside `effectivePeriod`, or when unset. */
export function isScheduleWithinEffectivePeriod(
  schedule: Dayjs,
  effectivePeriod: string | null | undefined,
): boolean {
  if (!schedule.isValid()) return false
  if (!effectivePeriod) return true
  return isDateInRange(schedule.format('YYYY-MM-DD'), effectivePeriod)
}

/**
 * True when the post-Done prompt should open: no next job is scheduled yet, and the next
 * upcoming occurrence (or today for `recurring`) is within `effectivePeriod`.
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

  const suggested = suggestNextSchedule(sourceScheduleIso, recurringCode, timeZone, now)
  if (suggested !== undefined) {
    return isScheduleWithinEffectivePeriod(suggested, effectivePeriod)
  }

  const parsed = parseDateRange(effectivePeriod)
  if (!parsed) return false
  if (parsed.endInclusive === null) return true
  return todayInTimeZone(timeZone, now) <= parsed.endInclusive
}
