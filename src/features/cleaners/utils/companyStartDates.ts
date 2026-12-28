import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import { scheduleIsoDate } from '@/shared/time-zone/timeZone'

dayjs.extend(utc)
dayjs.extend(timezone)

/**
 * Converts a picked calendar day to an ISO timestamp at 12:00 PM in `timeZone`, so the calendar
 * date stays stable across nearby time zones when stored in `company_cleaners.created_at`.
 */
export function startedAtToIso(day: Dayjs, timeZone: string): string {
  return dayjs.tz(`${day.format('YYYY-MM-DD')} 12:00:00`, timeZone).toISOString()
}

/**
 * Builds the `p_company_started_at` map for cleaner RPCs. On edit, links whose YYYY-MM-DD date
 * matches `initialIsoDates` are omitted so the database keeps their original timestamp untouched.
 */
export function buildCompanyStartedAtPayload(params: {
  companyIds: readonly string[]
  pickedDates?: Record<string, Dayjs | null | undefined>
  initialIsoDates?: Record<string, string>
  timeZone: string
}): Record<string, string> | undefined {
  const { companyIds, pickedDates, initialIsoDates, timeZone } = params
  const result: Record<string, string> = {}
  for (const companyId of companyIds) {
    const picked = pickedDates?.[companyId]
    if (!picked?.isValid()) continue
    const pickedYmd = picked.format('YYYY-MM-DD')
    if (initialIsoDates?.[companyId] === pickedYmd) continue
    result[companyId] = startedAtToIso(picked, timeZone)
  }
  return Object.keys(result).length > 0 ? result : undefined
}

/** Extracts initial DatePicker values and YYYY-MM-DD baselines from saved `company_cleaners` rows. */
export function toInitialCompanyStartedAt(
  links: readonly { company_id: string; created_at: string }[],
  timeZone: string,
): { formDates: Record<string, Dayjs>; isoDates: Record<string, string> } {
  const formDates: Record<string, Dayjs> = {}
  const isoDates: Record<string, string> = {}
  for (const link of links) {
    const isoDate = scheduleIsoDate(link.created_at, timeZone)
    isoDates[link.company_id] = isoDate
    formDates[link.company_id] = dayjs(isoDate)
  }
  return { formDates, isoDates }
}
