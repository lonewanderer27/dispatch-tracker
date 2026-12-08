/** The first part of every query key that holds client properties. Invalidate this to refresh them all. */
export const CLIENT_PROPERTIES_KEY = 'client-properties'

/** The query key for the properties of these clients. */
export function clientPropertiesKey(clientIds: string[]): string[] {
  return [CLIENT_PROPERTIES_KEY, ...clientIds]
}
