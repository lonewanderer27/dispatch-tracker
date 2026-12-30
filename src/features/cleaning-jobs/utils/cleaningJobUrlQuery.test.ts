import { describe, expect, it } from 'vitest'
import {
  DEFAULT_QUERY,
  type CleaningJobQuery,
} from '@/features/cleaning-jobs/utils/cleaningJobQuery'
import { parseQuery, serializeQuery } from '@/features/cleaning-jobs/utils/cleaningJobUrlQuery'

const DONE = '10000000-0000-0000-0000-000000000004'
const BOOKED = '10000000-0000-0000-0000-000000000001'

function parse(search: string) {
  return parseQuery(new URLSearchParams(search))
}

describe('parseQuery', () => {
  it('returns the default query for an empty URL', () => {
    expect(parse('')).toEqual(DEFAULT_QUERY)
  })

  it('reads every filter, the sort, the page and the page size', () => {
    const query = parse(
      `range=custom&from=2026-11-01&to=2026-11-30&q=oven&status=${DONE},${BOOKED}` +
        `&rating=5,4&sort=client&dir=asc&page=3&size=25`,
    )
    expect(query).toEqual<CleaningJobQuery>({
      filters: {
        ...DEFAULT_QUERY.filters,
        dateRange: 'custom',
        dateFrom: '2026-11-01',
        dateTo: '2026-11-30',
        search: 'oven',
        cleaningStatusIds: [DONE, BOOKED],
        ratings: [5, 4],
      },
      sortBy: 'client',
      sortDir: 'asc',
      page: 3,
      pageSize: 25,
    })
  })

  it('reads the cleaner, company, client, type and recurring id lists', () => {
    const { filters } = parse(
      `cleaner=${DONE}&company=${BOOKED}&client=${DONE}&type=${BOOKED}&recurring=${DONE}`,
    )
    expect(filters.cleanerIds).toEqual([DONE])
    expect(filters.companyIds).toEqual([BOOKED])
    expect(filters.clientIds).toEqual([DONE])
    expect(filters.cleaningTypeIds).toEqual([BOOKED])
    expect(filters.recurringTypeIds).toEqual([DONE])
  })

  it('drops bad ids and duplicates but keeps the good ones', () => {
    expect(parse(`status=nope,${DONE},${DONE},,1234`).filters.cleaningStatusIds).toEqual([DONE])
  })

  it('reads and writes the total_rate and recurring_type sorts', () => {
    const query = parse('sort=total_rate&dir=asc')
    expect(query.sortBy).toBe('total_rate')
    expect(query.sortDir).toBe('asc')
    expect(serializeQuery(query).toString()).toBe('sort=total_rate&dir=asc')

    const recurring = parse('sort=recurring_type&dir=desc')
    expect(recurring.sortBy).toBe('recurring_type')
    expect(recurring.sortDir).toBe('desc')
    expect(serializeQuery(recurring).toString()).toBe('sort=recurring_type')

    const paymentStatus = parse('sort=payment_status&dir=asc')
    expect(paymentStatus.sortBy).toBe('payment_status')
    expect(paymentStatus.sortDir).toBe('asc')
    expect(serializeQuery(paymentStatus).toString()).toBe('sort=payment_status&dir=asc')

    const hours = parse('sort=hours&dir=asc')
    expect(hours.sortBy).toBe('hours')
    expect(hours.sortDir).toBe('asc')
    expect(serializeQuery(hours).toString()).toBe('sort=hours&dir=asc')
  })

  it('falls back to the default for a bad range, sort, direction, page and size', () => {
    expect(parse('range=forever&sort=foo&dir=up&page=abc&size=7')).toEqual(DEFAULT_QUERY)
    expect(parse('page=0').page).toBe(1)
    expect(parse('page=-2').page).toBe(1)
    expect(parse('size=100').pageSize).toBe(10)
  })

  it('keeps only whole ratings from 0 to 5', () => {
    expect(parse('rating=0,3,6,x,2.5,3').filters.ratings).toEqual([0, 3])
  })

  it('reads and writes valid paymentStatuses and drops unknown values', () => {
    const query = parse('payment=awaiting_payment,bogus,partial,awaiting_payment')
    expect(query.filters.paymentStatuses).toEqual(['awaiting_payment', 'partial'])
    expect(serializeQuery(query).toString()).toBe('payment=awaiting_payment%2Cpartial')
  })

  it('ignores from and to unless the range is custom', () => {
    const { filters } = parse('range=current_week&from=2026-11-01&to=2026-11-30')
    expect(filters.dateRange).toBe('current_week')
    expect(filters.dateFrom).toBeNull()
    expect(filters.dateTo).toBeNull()
  })

  it('rejects a custom day that is not a real date', () => {
    const { filters } = parse('range=custom&from=2026-02-31&to=11/30/2026')
    expect(filters.dateRange).toBe('custom')
    expect(filters.dateFrom).toBeNull()
    expect(filters.dateTo).toBeNull()
  })
})

describe('serializeQuery', () => {
  it('writes nothing for the default query', () => {
    expect(serializeQuery(DEFAULT_QUERY).toString()).toBe('')
  })

  it('writes only the values that differ from the default, in a fixed order', () => {
    const query: CleaningJobQuery = {
      filters: {
        ...DEFAULT_QUERY.filters,
        dateRange: 'custom',
        dateFrom: '2026-11-01',
        dateTo: null,
        search: '  oven ',
        cleaningStatusIds: [DONE],
        ratings: [5],
      },
      sortBy: 'status',
      sortDir: 'asc',
      page: 2,
      pageSize: 50,
    }
    expect(serializeQuery(query).toString()).toBe(
      `range=custom&from=2026-11-01&q=oven&status=${DONE}&rating=5&sort=status&dir=asc&page=2&size=50`,
    )
  })

  it('does not write the sort when only the direction differs from the default', () => {
    expect(serializeQuery({ ...DEFAULT_QUERY, sortDir: 'asc' }).toString()).toBe('dir=asc')
  })

  it('round-trips: parse(serialize(query)) gives the query back', () => {
    const query: CleaningJobQuery = {
      filters: {
        ...DEFAULT_QUERY.filters,
        cleanerIds: [DONE, BOOKED],
        clientIds: [BOOKED],
        recurringTypeIds: [DONE],
        ratings: [0, 5],
        dateRange: 'last_3_months',
      },
      sortBy: 'rating',
      sortDir: 'asc',
      page: 4,
      pageSize: 25,
    }
    expect(parseQuery(serializeQuery(query))).toEqual(query)
  })
})
