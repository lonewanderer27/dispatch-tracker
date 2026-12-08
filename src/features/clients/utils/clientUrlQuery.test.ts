import { describe, expect, it } from 'vitest'
import { DEFAULT_CLIENT_QUERY, type ClientQuery } from '@/features/clients/utils/clientQuery'
import { parseClientQuery, serializeClientQuery } from '@/features/clients/utils/clientUrlQuery'

describe('parseClientQuery', () => {
  it('reads the defaults from an empty URL', () => {
    expect(parseClientQuery(new URLSearchParams(''))).toEqual(DEFAULT_CLIENT_QUERY)
  })

  it('reads the search text, sort, direction, page and size', () => {
    expect(
      parseClientQuery(new URLSearchParams('q=harbour&sort=company&dir=desc&page=3&size=25')),
    ).toEqual({ search: 'harbour', sortBy: 'company', sortDir: 'desc', page: 3, pageSize: 25 })
  })

  it('falls back to the defaults for bad values, and never throws', () => {
    expect(parseClientQuery(new URLSearchParams('sort=bogus&dir=up&page=0&size=7'))).toEqual(
      DEFAULT_CLIENT_QUERY,
    )
    expect(parseClientQuery(new URLSearchParams('page=abc'))).toEqual(DEFAULT_CLIENT_QUERY)
  })
})

describe('serializeClientQuery', () => {
  it('writes nothing for the default query', () => {
    expect(serializeClientQuery(DEFAULT_CLIENT_QUERY).toString()).toBe('')
  })

  it('writes only what differs from the default, with the search trimmed', () => {
    const query: ClientQuery = { ...DEFAULT_CLIENT_QUERY, search: '  harbour  ', page: 2 }
    expect(serializeClientQuery(query).toString()).toBe('q=harbour&page=2')
  })

  it('round-trips a full query', () => {
    const query: ClientQuery = {
      search: 'amy adams',
      sortBy: 'company',
      sortDir: 'desc',
      page: 4,
      pageSize: 50,
    }
    expect(parseClientQuery(serializeClientQuery(query))).toEqual(query)
  })
})
