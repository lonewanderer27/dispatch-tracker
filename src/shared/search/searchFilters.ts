import type { CrudFilter, CrudFilters } from '@refinedev/core'

// What the search form submits. `q` is empty or missing when the box is blank.
export interface SearchValues {
  q?: string
}

// Turns what the user typed into Refine filters. The text is split into words. A row must match
// every word (one `or` filter each), and a word may match any of `fields`. A blank text returns no
// filters, which shows every row. `"` and `\` are removed because the Supabase data provider
// quotes values inside an `or` filter and they would break that quoting. Each filter needs its own
// `key`: Refine compares top-level `or` filters by key, so keyless ones collapse into the first.
export function searchFilters(text: string | undefined, fields: string[]): CrudFilters {
  const words = (text ?? '')
    .replace(/["\\]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0)
  return words.map((word, index): CrudFilter => ({
    key: `search-${String(index)}`,
    operator: 'or',
    value: fields.map((field) => ({ field, operator: 'contains', value: word })),
  }))
}

// Reads the words back out of the filters `searchFilters` built, so a reload can put them in the
// box again. Only the `or` filters of that shape count; any other filter is ignored, so a filter
// added by hand is not turned into search text. The words come back in the order they were typed.
export function searchText(filters: CrudFilters | undefined): string {
  const words: string[] = []
  for (const filter of filters ?? []) {
    if (filter.operator !== 'or' || !Array.isArray(filter.value)) continue
    const [first] = filter.value
    if (first && typeof first.value === 'string') words.push(first.value)
  }
  return words.join(' ')
}
