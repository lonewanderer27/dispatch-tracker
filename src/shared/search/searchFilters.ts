import type { CrudFilter, CrudFilters } from '@refinedev/core'

// What the search form submits. `q` is empty or missing when the box is blank.
export interface SearchValues {
  q?: string
}

// Turns what the user typed into Refine filters. The text is split into words. A row must match
// every word (one `or` filter each), and a word may match any of `fields`. A blank text returns no
// filters, which shows every row. `"` and `\` are removed because the Supabase data provider
// quotes values inside an `or` filter and they would break that quoting.
export function searchFilters(text: string | undefined, fields: string[]): CrudFilters {
  const words = (text ?? '')
    .replace(/["\\]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0)
  return words.map((word): CrudFilter => ({
    operator: 'or',
    value: fields.map((field) => ({ field, operator: 'contains', value: word })),
  }))
}
