import type { Dayjs } from 'dayjs'

export interface WeekDateRange {
  dateFrom: string
  dateTo: string
}

function addDaysUtc(year: number, month: number, day: number, offsetDays: number): string {
  return new Date(Date.UTC(year, month - 1, day + offsetDays)).toISOString().slice(0, 10)
}

/**
 * Returns the Monday–Sunday calendar week (`YYYY-MM-DD`) containing `schedule`.
 * `schedule` is already a wall-clock Dayjs in the user's preferred time zone.
 */
export function cleanerHoursWeek(schedule: Dayjs | null | undefined): WeekDateRange | null {
  if (!schedule?.isValid()) return null
  const isoDate = schedule.format('YYYY-MM-DD')
  const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number)
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
  return {
    dateFrom: addDaysUtc(year, month, day, offsetToMonday),
    dateTo: addDaysUtc(year, month, day, offsetToMonday + 6),
  }
}
