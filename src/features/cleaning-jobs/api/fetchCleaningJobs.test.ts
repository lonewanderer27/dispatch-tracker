import { describe, expect, it, vi } from 'vitest'
import type { AppSupabaseClient } from '@/shared/supabase'
import { fetchCleaningJobs } from '@/features/cleaning-jobs/api/fetchCleaningJobs'
import { DEFAULT_QUERY, EMPTY_FILTERS } from '@/features/cleaning-jobs/utils/cleaningJobQuery'

describe('fetchCleaningJobs', () => {
  it('sends no filters, the default sort and the page for an empty query', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) }
    const result = await fetchCleaningJobs(
      client as unknown as AppSupabaseClient,
      DEFAULT_QUERY,
      'America/Edmonton',
    )
    expect(client.rpc).toHaveBeenCalledWith('get_cleaning_jobs', {
      p_cleaner_ids: undefined,
      p_company_ids: undefined,
      p_client_ids: undefined,
      p_cleaning_type_ids: undefined,
      p_cleaning_status_ids: undefined,
      p_search: undefined,
      p_ratings: undefined,
      p_date_range: undefined,
      p_date_from: undefined,
      p_date_to: undefined,
      p_time_zone: 'America/Edmonton',
      p_sort_by: 'schedule',
      p_sort_dir: 'desc',
      p_page: 1,
      p_page_size: 10,
    })
    expect(result).toEqual({ rows: [], total: 0 })
  })

  it('sends the chosen filters and sort and reads the total from the first row', async () => {
    const rows = [{ id: 'j1', total_count: 42 }]
    const client = { rpc: vi.fn().mockResolvedValue({ data: rows, error: null }) }
    const result = await fetchCleaningJobs(
      client as unknown as AppSupabaseClient,
      {
        filters: {
          cleanerIds: ['k1'],
          companyIds: ['co1'],
          clientIds: ['c1'],
          cleaningTypeIds: ['t1'],
          cleaningStatusIds: ['s1'],
          recurringTypeIds: [],
          paymentStatuses: [],
          search: ' oven ',
          ratings: [3, 4],
          dateRange: 'custom',
          dateFrom: '2026-12-01',
          dateTo: '2026-12-31',
        },
        sortBy: 'rating',
        sortDir: 'asc',
        page: 2,
        pageSize: 25,
      },
      'Australia/Sydney',
    )
    expect(client.rpc).toHaveBeenCalledWith('get_cleaning_jobs', {
      p_cleaner_ids: ['k1'],
      p_company_ids: ['co1'],
      p_client_ids: ['c1'],
      p_cleaning_type_ids: ['t1'],
      p_cleaning_status_ids: ['s1'],
      p_search: ' oven ',
      p_ratings: [3, 4],
      p_date_range: 'custom',
      p_date_from: '2026-12-01',
      p_date_to: '2026-12-31',
      p_time_zone: 'Australia/Sydney',
      p_sort_by: 'rating',
      p_sort_dir: 'asc',
      p_page: 2,
      p_page_size: 25,
    })
    expect(result).toEqual({ rows, total: 42 })
  })

  it('sends p_recurring_type_ids when recurringTypeIds is non-empty', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) }
    await fetchCleaningJobs(
      client as unknown as AppSupabaseClient,
      {
        ...DEFAULT_QUERY,
        filters: { ...EMPTY_FILTERS, recurringTypeIds: ['rt-1'] },
      },
      'UTC',
    )
    expect(client.rpc).toHaveBeenCalledWith(
      'get_cleaning_jobs',
      expect.objectContaining({ p_recurring_type_ids: ['rt-1'] }),
    )
  })

  it('sends p_payment_statuses when paymentStatuses is non-empty', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) }
    await fetchCleaningJobs(
      client as unknown as AppSupabaseClient,
      {
        ...DEFAULT_QUERY,
        filters: { ...EMPTY_FILTERS, paymentStatuses: ['awaiting_payment', 'partial'] },
      },
      'UTC',
    )
    expect(client.rpc).toHaveBeenCalledWith(
      'get_cleaning_jobs',
      expect.objectContaining({ p_payment_statuses: ['awaiting_payment', 'partial'] }),
    )
  })

  it('throws the database message when the call fails', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'denied' } }) }
    await expect(
      fetchCleaningJobs(client as unknown as AppSupabaseClient, DEFAULT_QUERY, 'UTC'),
    ).rejects.toThrow('denied')
  })

  it('sends a named range without custom dates and ignores stale custom dates', async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) }
    await fetchCleaningJobs(
      client as unknown as AppSupabaseClient,
      {
        ...DEFAULT_QUERY,
        filters: {
          ...EMPTY_FILTERS,
          dateRange: 'last_3_months',
          dateFrom: '2026-01-01',
          dateTo: '2026-01-31',
        },
      },
      'UTC',
    )
    expect(client.rpc).toHaveBeenCalledWith(
      'get_cleaning_jobs',
      expect.objectContaining({
        p_date_range: 'last_3_months',
        p_date_from: undefined,
        p_date_to: undefined,
        p_time_zone: 'UTC',
      }),
    )
  })
})
