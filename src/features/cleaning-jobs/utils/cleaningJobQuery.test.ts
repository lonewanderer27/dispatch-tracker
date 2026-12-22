import { describe, expect, it } from 'vitest'
import { EMPTY_FILTERS, hasActiveFilters } from '@/features/cleaning-jobs/utils/cleaningJobQuery'

describe('hasActiveFilters', () => {
  it('is false for the empty filters and for a blank search', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, search: '   ' })).toBe(false)
  })

  it('is true when any filter is set', () => {
    expect(hasActiveFilters({ ...EMPTY_FILTERS, ratings: [5] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, cleanerIds: ['k1'] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, cleaningStatusIds: ['s1'] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, recurringTypeIds: ['rt1'] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, paymentStatuses: ['partial'] })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, search: 'oven' })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, dateRange: 'current_week' })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, dateRange: 'custom' })).toBe(false)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, dateRange: 'custom', dateTo: '2026-01-31' })).toBe(
      true,
    )
  })
})
