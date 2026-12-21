import { useQuery } from '@tanstack/react-query'
import { getCleanersHours } from '@/features/cleaning-jobs/api/getCleanersHours'
import { cleaningJobKeys, STALE_TIME_MS } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import { supabase } from '@/shared/supabase'

/** Queries get_cleaners_hours for [dateFrom, dateTo] in timeZone when enabled and dates are set. */
export function useCleanersHours(
  dateFrom: string | undefined,
  dateTo: string | undefined,
  timeZone: string,
  enabled = true,
  cleaningStatusIds?: string[],
) {
  return useQuery({
    queryKey: cleaningJobKeys.cleanerHours(dateFrom, dateTo, timeZone, cleaningStatusIds),
    queryFn: () =>
      getCleanersHours(supabase, {
        dateFrom: dateFrom ?? '',
        dateTo: dateTo ?? '',
        timeZone,
        cleaningStatusIds,
      }),
    enabled: enabled && Boolean(dateFrom) && Boolean(dateTo),
    staleTime: STALE_TIME_MS,
  })
}
