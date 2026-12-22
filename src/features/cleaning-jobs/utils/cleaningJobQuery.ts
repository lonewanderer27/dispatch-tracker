// The Cleaning Jobs list's filter and query model. Pure data: no database calls.
export type CleaningJobSortKey =
  'schedule' | 'client' | 'status' | 'cleaning_type' | 'recurring_type' | 'rating' | 'rate'
type SortDirection = 'asc' | 'desc'
export type DateRangeKey =
  | 'all'
  | 'next_month'
  | 'current_week'
  | 'current_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'custom'

export const DATE_RANGE_LABELS: Record<DateRangeKey, string> = {
  all: 'All',
  next_month: 'Next month',
  current_week: 'This week',
  current_month: 'This month',
  last_3_months: 'Last 3 months',
  last_6_months: 'Last 6 months',
  custom: 'Custom range',
}

export interface CleaningJobFilters {
  cleanerIds: string[]
  companyIds: string[]
  clientIds: string[]
  cleaningTypeIds: string[]
  cleaningStatusIds: string[]
  recurringTypeIds: string[]
  search: string
  ratings: number[]
  dateRange: DateRangeKey
  /** Custom range only. Calendar days as YYYY-MM-DD, read in the user's time zone. */
  dateFrom: string | null
  dateTo: string | null
  /** When true, hide jobs already linked to a non-void invoice. */
  uninvoicedOnly?: boolean
}

export interface CleaningJobQuery {
  filters: CleaningJobFilters
  sortBy: CleaningJobSortKey
  sortDir: SortDirection
  page: number
  pageSize: number
}

export const EMPTY_FILTERS: CleaningJobFilters = {
  cleanerIds: [],
  companyIds: [],
  clientIds: [],
  cleaningTypeIds: [],
  cleaningStatusIds: [],
  recurringTypeIds: [],
  search: '',
  ratings: [],
  dateRange: 'all',
  dateFrom: null,
  dateTo: null,
}

export const DEFAULT_QUERY: CleaningJobQuery = {
  filters: EMPTY_FILTERS,
  sortBy: 'schedule',
  sortDir: 'desc',
  page: 1,
  pageSize: 10,
}

/** True when any filter is set. A feedback search of only spaces does not count. */
/**
 * Whether the date filter narrows the list. A custom range with neither date set narrows nothing,
 * so it does not count as a filter.
 */
export function isDateFilterActive(filters: CleaningJobFilters): boolean {
  if (filters.dateRange === 'custom') return filters.dateFrom !== null || filters.dateTo !== null
  return filters.dateRange !== 'all'
}

export function hasActiveFilters(filters: CleaningJobFilters): boolean {
  return (
    filters.cleanerIds.length > 0 ||
    filters.companyIds.length > 0 ||
    filters.clientIds.length > 0 ||
    filters.cleaningTypeIds.length > 0 ||
    filters.cleaningStatusIds.length > 0 ||
    filters.recurringTypeIds.length > 0 ||
    filters.search.trim() !== '' ||
    filters.ratings.length > 0 ||
    isDateFilterActive(filters)
  )
}
