// Turns the Cleaning Jobs query (filters, sort, page) into URL search params and back. Pure, so it is
// easy to test. A value equal to its default is not written, so the default list has a clean URL.
// A bad value in a URL falls back to its default; it never throws.
import {
  DATE_RANGE_LABELS,
  DEFAULT_QUERY,
  EMPTY_FILTERS,
  PAYMENT_STATUS_FILTER_OPTIONS,
  type CleaningJobFilters,
  type CleaningJobQuery,
  type CleaningJobSortKey,
  type DateRangeKey,
  type PaymentStatusFilter,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { isUuid, readList, writeList } from '@/shared/url/urlParams'

export const PAGE_SIZES: readonly number[] = [10, 25, 50]

const SORT_KEYS: readonly CleaningJobSortKey[] = [
  'schedule',
  'client',
  'status',
  'cleaning_type',
  'recurring_type',
  'payment_status',
  'rating',
  'hours',
  'total_rate',
]
const DATE_RANGE_KEYS = Object.keys(DATE_RANGE_LABELS) as DateRangeKey[]
const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The id filters: field in the filters, its URL param, and the write order. */
const ID_PARAMS: {
  field:
    | 'cleanerIds'
    | 'companyIds'
    | 'cleaningStatusIds'
    | 'clientIds'
    | 'cleaningTypeIds'
    | 'recurringTypeIds'
  param: string
}[] = [
  { field: 'cleanerIds', param: 'cleaner' },
  { field: 'companyIds', param: 'company' },
  { field: 'cleaningStatusIds', param: 'status' },
  { field: 'clientIds', param: 'client' },
  { field: 'cleaningTypeIds', param: 'type' },
  { field: 'recurringTypeIds', param: 'recurring' },
]

const isRating = (value: string) => /^[0-5]$/.test(value)
const VALID_PAYMENT_STATUSES = new Set<string>(
  PAYMENT_STATUS_FILTER_OPTIONS.map((option) => option.value),
)
const isPaymentStatus = (value: string): value is PaymentStatusFilter =>
  VALID_PAYMENT_STATUSES.has(value)

/** A real calendar day as YYYY-MM-DD, else null ("2026-02-31" is not real). */
function readDay(params: URLSearchParams, name: string): string | null {
  const raw = params.get(name)
  if (raw === null || !DAY.test(raw)) return null
  const parsed = new Date(`${raw}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) return null
  return raw
}

function readPositiveInt(params: URLSearchParams, name: string): number | null {
  const raw = params.get(name)
  if (raw === null || !/^\d{1,6}$/.test(raw)) return null
  const value = Number(raw)
  return value >= 1 ? value : null
}

/** Reads a query from URL params. Anything missing or invalid becomes its default. */
export function parseQuery(params: URLSearchParams): CleaningJobQuery {
  const rangeParam = params.get('range')
  const dateRange = DATE_RANGE_KEYS.find((key) => key === rangeParam) ?? EMPTY_FILTERS.dateRange
  const sortParam = params.get('sort')
  const dirParam = params.get('dir')
  const size = readPositiveInt(params, 'size')
  const filters: CleaningJobFilters = {
    cleanerIds: readList(params, 'cleaner', isUuid),
    companyIds: readList(params, 'company', isUuid),
    clientIds: readList(params, 'client', isUuid),
    cleaningTypeIds: readList(params, 'type', isUuid),
    cleaningStatusIds: readList(params, 'status', isUuid),
    recurringTypeIds: readList(params, 'recurring', isUuid),
    paymentStatuses: readList(params, 'payment', isPaymentStatus) as PaymentStatusFilter[],
    search: params.get('q') ?? '',
    ratings: readList(params, 'rating', isRating).map(Number),
    dateRange,
    dateFrom: dateRange === 'custom' ? readDay(params, 'from') : null,
    dateTo: dateRange === 'custom' ? readDay(params, 'to') : null,
    ...(params.get('uninvoiced') === '1' ? { uninvoicedOnly: true } : {}),
  }
  return {
    filters,
    sortBy: SORT_KEYS.find((key) => key === sortParam) ?? DEFAULT_QUERY.sortBy,
    sortDir: dirParam === 'asc' || dirParam === 'desc' ? dirParam : DEFAULT_QUERY.sortDir,
    page: readPositiveInt(params, 'page') ?? DEFAULT_QUERY.page,
    pageSize: size !== null && PAGE_SIZES.includes(size) ? size : DEFAULT_QUERY.pageSize,
  }
}

/** Writes a query as URL params. Defaults are left out; the order of params is fixed. */
export function serializeQuery(query: CleaningJobQuery): URLSearchParams {
  const { filters } = query
  const params = new URLSearchParams()
  if (filters.dateRange !== 'all') params.set('range', filters.dateRange)
  if (filters.dateRange === 'custom') {
    if (filters.dateFrom) params.set('from', filters.dateFrom)
    if (filters.dateTo) params.set('to', filters.dateTo)
  }
  if (filters.search.trim() !== '') params.set('q', filters.search.trim())
  for (const { field, param } of ID_PARAMS) writeList(params, param, filters[field])
  writeList(params, 'payment', filters.paymentStatuses)
  writeList(params, 'rating', filters.ratings.map(String))
  if (filters.uninvoicedOnly) params.set('uninvoiced', '1')
  if (query.sortBy !== DEFAULT_QUERY.sortBy) params.set('sort', query.sortBy)
  if (query.sortDir !== DEFAULT_QUERY.sortDir) params.set('dir', query.sortDir)
  if (query.page !== DEFAULT_QUERY.page) params.set('page', String(query.page))
  if (query.pageSize !== DEFAULT_QUERY.pageSize) params.set('size', String(query.pageSize))
  return params
}
