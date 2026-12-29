import type { CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'

/** Cached results stay fresh for 30 seconds, then refresh in the background when used again. */
export const STALE_TIME_MS = 30_000

/** React Query keys for every cleaning-jobs query. `all` is what a save invalidates. */
export const cleaningJobKeys = {
  all: ['cleaning-jobs'] as const,
  list: (query: CleaningJobQuery, timeZone: string) =>
    [...cleaningJobKeys.all, 'list', query, timeZone] as const,
  address: (propertyId: string | undefined) =>
    [...cleaningJobKeys.all, 'address', propertyId] as const,
  cleaners: (cleaningJobId: string | undefined) =>
    [...cleaningJobKeys.all, 'cleaners', cleaningJobId] as const,
  cleanerHours: (
    dateFrom: string | undefined,
    dateTo: string | undefined,
    timeZone: string,
    cleaningStatusIds?: readonly string[],
  ) =>
    [
      ...cleaningJobKeys.all,
      'cleaner-hours',
      dateFrom,
      dateTo,
      timeZone,
      cleaningStatusIds ?? null,
    ] as const,
  feedbacks: (cleaningJobId: string | undefined) =>
    [...cleaningJobKeys.all, 'feedbacks', cleaningJobId] as const,
  hourDurations: (cleaningJobId: string | undefined) =>
    [...cleaningJobKeys.all, 'hour-durations', cleaningJobId] as const,
}
