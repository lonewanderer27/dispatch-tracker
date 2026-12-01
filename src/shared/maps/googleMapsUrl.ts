const GOOGLE_MAPS_SEARCH = 'https://www.google.com/maps/search/?api=1&query='

/**
 * Link that opens Google Maps on the given address. Returns null when the address is missing or
 * blank, so callers can show "No address" instead of a dead link.
 */
export function googleMapsSearchUrl(address: string | null | undefined): string | null {
  const trimmed = address?.trim()
  if (!trimmed) return null
  return `${GOOGLE_MAPS_SEARCH}${encodeURIComponent(trimmed)}`
}
