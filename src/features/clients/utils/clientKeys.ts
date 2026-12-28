import type { ClientQuery } from '@/features/clients/utils/clientQuery'

/** Cached pages stay fresh for 30 seconds, as on the Cleaning Jobs list. */
export const CLIENT_LIST_STALE_TIME_MS = 30_000

/**
 * React Query keys for the Clients list page. `clientListKey` is what a save or delete invalidates,
 * so the list shows the change at once.
 */
export const clientListKey = ['clients-list'] as const

export const clientListPageKey = (query: ClientQuery) => [...clientListKey, 'page', query] as const

export const clientDetailKey = (id: string) => ['client-detail', id] as const

export const clientJobsKey = (id: string) => ['client-jobs', id] as const

export const clientInvoicesKey = (id: string) => ['client-invoices', id] as const
