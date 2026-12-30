// The Cleaning Jobs list's filter and query model. Pure data: no database calls.
export type CleaningJobSortKey =
  | 'schedule'
  | 'client'
  | 'status'
  | 'cleaning_type'
  | 'recurring_type'
  | 'payment_status'
  | 'rating'
  | 'hours'
  | 'total_rate'
type SortDirection = 'asc' | 'desc'
export type PaymentStatusFilter = 'no_invoice' | 'draft' | 'awaiting_payment' | 'partial' | 'paid'

export const PAYMENT_STATUS_FILTER_OPTIONS: readonly {
  value: PaymentStatusFilter
  label: string
}[] = [
  { value: 'no_invoice', label: 'No Invoice' },
  { value: 'draft', label: 'Draft Invoice' },
  { value: 'awaiting_payment', label: 'Awaiting Payment' },
  { value: 'partial', label: 'Downpayment' },
  { value: 'paid', label: 'Fully Paid' },
]

export const PAYMENT_STATUS_FILTER_LABELS: Record<PaymentStatusFilter, string> = {
  no_invoice: 'No Invoice',
  draft: 'Draft Invoice',
  awaiting_payment: 'Awaiting Payment',
  partial: 'Downpayment',
  paid: 'Fully Paid',
}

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
  paymentStatuses: PaymentStatusFilter[]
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
  paymentStatuses: [],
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
    filters.paymentStatuses.length > 0 ||
    filters.search.trim() !== '' ||
    filters.ratings.length > 0 ||
    isDateFilterActive(filters)
  )
}
