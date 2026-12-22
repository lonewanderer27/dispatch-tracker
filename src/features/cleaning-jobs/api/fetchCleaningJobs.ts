import type { AppSupabaseClient } from '@/shared/supabase'
import type { CleaningJobQuery } from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import type { CleaningJobListRow } from '@/types/db'

interface CleaningJobPage {
  rows: CleaningJobListRow[]
  total: number
}

/**
 * Calls get_cleaning_jobs: one page of jobs, filtered and sorted in the database. The time zone is
 * the one the user sees dates in, so "current week" and custom days match the Scheduled Date column.
 */
export async function fetchCleaningJobs(
  client: AppSupabaseClient,
  query: CleaningJobQuery,
  timeZone: string,
): Promise<CleaningJobPage> {
  const { filters } = query
  const { data, error } = await client.rpc('get_cleaning_jobs', {
    p_cleaner_ids: filters.cleanerIds.length > 0 ? filters.cleanerIds : undefined,
    p_company_ids: filters.companyIds.length > 0 ? filters.companyIds : undefined,
    p_client_ids: filters.clientIds.length > 0 ? filters.clientIds : undefined,
    p_cleaning_type_ids: filters.cleaningTypeIds.length > 0 ? filters.cleaningTypeIds : undefined,
    p_cleaning_status_ids:
      filters.cleaningStatusIds.length > 0 ? filters.cleaningStatusIds : undefined,
    p_search: filters.search.trim() === '' ? undefined : filters.search,
    p_ratings: filters.ratings.length > 0 ? filters.ratings : undefined,
    p_date_range: filters.dateRange === 'all' ? undefined : filters.dateRange,
    p_date_from: filters.dateRange === 'custom' ? (filters.dateFrom ?? undefined) : undefined,
    p_date_to: filters.dateRange === 'custom' ? (filters.dateTo ?? undefined) : undefined,
    p_time_zone: timeZone,
    p_sort_by: query.sortBy,
    p_sort_dir: query.sortDir,
    p_page: query.page,
    p_page_size: query.pageSize,
    ...(filters.uninvoicedOnly ? { p_uninvoiced_only: true } : {}),
    ...(filters.recurringTypeIds.length > 0
      ? { p_recurring_type_ids: filters.recurringTypeIds }
      : {}),
    ...(filters.paymentStatuses.length > 0 ? { p_payment_statuses: filters.paymentStatuses } : {}),
  })
  if (error) throw new Error(error.message)
  const rows = data as unknown as CleaningJobListRow[]
  return { rows, total: rows[0]?.total_count ?? 0 }
}
