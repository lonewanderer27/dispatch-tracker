/**
 * The order cleaners are listed in everywhere: alphabetical by the name as shown (first name, then
 * last name). Used by the cleaners list (server sort) and by the cleaner pickers (client sort).
 */
export const CLEANER_SORT = [
  { field: 'first_name', order: 'asc' },
  { field: 'last_name', order: 'asc' },
] as const

/** Compares two cleaners in CLEANER_SORT order. */
export function compareCleaners(
  a: { first_name: string; last_name: string },
  b: { first_name: string; last_name: string },
): number {
  return a.first_name.localeCompare(b.first_name) || a.last_name.localeCompare(b.last_name)
}
