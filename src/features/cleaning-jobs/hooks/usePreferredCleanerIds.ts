import { useList } from '@refinedev/core'

/** A preferred_cleaners row, reduced to the cleaner. */
interface PreferredLink {
  cleaner_id: string
}

/**
 * The ids of a client's preferred cleaners (preferred_cleaners rows). Loads nothing until a client
 * is chosen. While loading, or when the query fails, the set is empty, so the caller shows the
 * normal list.
 */
export function usePreferredCleanerIds(clientId: string | undefined): Set<string> {
  const { result } = useList<PreferredLink>({
    resource: 'preferred_cleaners',
    pagination: { mode: 'off' },
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    meta: { select: 'cleaner_id' },
    queryOptions: { enabled: Boolean(clientId) },
  })
  if (!clientId) return new Set()
  return new Set(result.data.map((link) => link.cleaner_id))
}
