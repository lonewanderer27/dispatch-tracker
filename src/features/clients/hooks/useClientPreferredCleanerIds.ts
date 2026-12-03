import { useList } from '@refinedev/core'
import type { Cleaner } from '@/types/db'

/** A preferred_cleaners row with the cleaner it links to. */
interface PreferredLink {
  cleaner_id: string
  cleaners: Cleaner | null
}

/**
 * The saved preferred cleaners of one client: their ids, and the cleaners themselves (so a saved
 * cleaner who is no longer in the company can still be shown). `isLoaded` is false until the links
 * have loaded, so the form is not filled in with an empty list first. Nothing loads without a client.
 */
export function useClientPreferredCleanerIds(clientId: string | undefined): {
  ids: string[]
  cleaners: Cleaner[]
  isLoaded: boolean
} {
  const { result, query } = useList<PreferredLink>({
    resource: 'preferred_cleaners',
    pagination: { mode: 'off' },
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    meta: { select: 'cleaner_id, cleaners(id, first_name, middle_name, last_name)' },
    queryOptions: { enabled: Boolean(clientId) },
  })
  return {
    ids: result.data.map((link) => link.cleaner_id),
    cleaners: result.data.flatMap((link) => (link.cleaners ? [link.cleaners] : [])),
    isLoaded: query.isSuccess,
  }
}
