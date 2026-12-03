// Helpers for list state kept in URL search params. Pure, so easy to test. A list is written as
// comma-separated values in one param; an empty list is not written, so a default view has a clean URL.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True for a uuid such as a company, status or cleaner id. */
export function isUuid(value: string): boolean {
  return UUID.test(value)
}

/**
 * The values of a comma-separated param that pass `accept`, with duplicates removed, in URL order.
 * A missing param gives an empty list.
 */
export function readList(
  params: URLSearchParams,
  name: string,
  accept: (value: string) => boolean,
): string[] {
  const raw = params.get(name) ?? ''
  const values = raw.split(',').filter((value) => value !== '' && accept(value))
  return [...new Set(values)]
}

/**
 * Sets a comma-separated param, or removes it when the list is empty. Mutates and returns `params`,
 * so the caller passes a copy.
 */
export function writeList(
  params: URLSearchParams,
  name: string,
  values: readonly string[],
): URLSearchParams {
  if (values.length === 0) params.delete(name)
  else params.set(name, values.join(','))
  return params
}
