import { describe, expect, it } from 'vitest'
import { searchFilters } from '@/shared/search/searchFilters'

describe('searchFilters', () => {
  it('returns no filters for blank text', () => {
    expect(searchFilters(undefined, ['name'])).toEqual([])
    expect(searchFilters('   ', ['name'])).toEqual([])
  })

  it('matches one word against every field', () => {
    expect(searchFilters('Kit', ['name', 'description'])).toEqual([
      {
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
        operator: 'or',
        value: [
          { field: 'first_name', operator: 'contains', value: 'ann' },
          { field: 'last_name', operator: 'contains', value: 'ann' },
        ],
      },
      {
        operator: 'or',
        value: [
          { field: 'first_name', operator: 'contains', value: 'lee' },
          { field: 'last_name', operator: 'contains', value: 'lee' },
        ],
      },
    ])
  })

  it('drops quotes and backslashes that would break the or syntax', () => {
    expect(searchFilters('a"b\\c', ['name'])).toEqual([
      { operator: 'or', value: [{ field: 'name', operator: 'contains', value: 'a' }] },
      { operator: 'or', value: [{ field: 'name', operator: 'contains', value: 'b' }] },
      { operator: 'or', value: [{ field: 'name', operator: 'contains', value: 'c' }] },
    ])
  })
})
