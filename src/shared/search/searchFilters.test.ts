import { describe, expect, it } from 'vitest'
import { searchFilters, searchText } from '@/shared/search/searchFilters'

describe('searchFilters', () => {
  it('returns no filters for blank text', () => {
    expect(searchFilters(undefined, ['name'])).toEqual([])
    expect(searchFilters('   ', ['name'])).toEqual([])
  })

  it('matches one word against every field', () => {
    expect(searchFilters('Kit', ['name', 'description'])).toEqual([
      {
        key: 'search-0',
        operator: 'or',
        value: [
          { field: 'name', operator: 'contains', value: 'Kit' },
          { field: 'description', operator: 'contains', value: 'Kit' },
        ],
      },
    ])
  })

  it('makes one filter per word so every word must match', () => {
    expect(searchFilters('  ann   lee ', ['first_name', 'last_name'])).toEqual([
      {
        key: 'search-0',
        operator: 'or',
        value: [
          { field: 'first_name', operator: 'contains', value: 'ann' },
          { field: 'last_name', operator: 'contains', value: 'ann' },
        ],
      },
      {
        key: 'search-1',
        operator: 'or',
        value: [
          { field: 'first_name', operator: 'contains', value: 'lee' },
          { field: 'last_name', operator: 'contains', value: 'lee' },
        ],
      },
    ])
  })

  it('gives every word its own key, so Refine keeps them all', () => {
    // Refine compares top-level `or` filters by key and drops the ones that repeat, so a repeated
    // word or a missing key would silently narrow a search to its first word.
    const keys = searchFilters('ann lee', ['name']).map((filter) =>
      filter.operator === 'or' ? filter.key : undefined,
    )
    expect(keys).toEqual(['search-0', 'search-1'])
    expect(new Set(keys).size).toBe(2)
  })

  it('drops quotes and backslashes that would break the or syntax', () => {
    expect(searchFilters('a"b\\c', ['name'])).toEqual([
      {
        key: 'search-0',
        operator: 'or',
        value: [{ field: 'name', operator: 'contains', value: 'a' }],
      },
      {
        key: 'search-1',
        operator: 'or',
        value: [{ field: 'name', operator: 'contains', value: 'b' }],
      },
      {
        key: 'search-2',
        operator: 'or',
        value: [{ field: 'name', operator: 'contains', value: 'c' }],
      },
    ])
  })
})

describe('searchText', () => {
  it('returns the words that searchFilters was given', () => {
    expect(searchText(searchFilters('ann lee', ['first_name', 'last_name']))).toBe('ann lee')
    expect(searchText(searchFilters('Harbour', ['name']))).toBe('Harbour')
  })

  it('returns blank text for no filters', () => {
    expect(searchText(undefined)).toBe('')
    expect(searchText([])).toBe('')
    expect(searchText(searchFilters('   ', ['name']))).toBe('')
  })

  it('ignores filters that did not come from the search box', () => {
    expect(
      searchText([
        { field: 'name', operator: 'contains', value: 'kit' },
        ...searchFilters('ann', ['first_name']),
        { operator: 'and', value: [{ field: 'name', operator: 'eq', value: 'x' }] },
      ]),
    ).toBe('ann')
  })
})
