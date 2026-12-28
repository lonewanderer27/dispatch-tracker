// The Clients list's query model (search, sort, page). Pure data: no database calls.
export type ClientSortKey = 'name' | 'company' | 'created_at'
export type ClientSortDirection = 'asc' | 'desc'

export interface ClientQuery {
  /** Words typed in the search box. Each word must match the client name or one of its contacts. */
  search: string
  /** Companies the list is limited to. Empty means every company. */
  companyIds: string[]
  sortBy: ClientSortKey
  sortDir: ClientSortDirection
  page: number
  pageSize: number
}

export const CLIENT_PAGE_SIZES: readonly number[] = [10, 25, 50]

export const DEFAULT_CLIENT_QUERY: ClientQuery = {
  search: '',
  companyIds: [],
  sortBy: 'name',
  sortDir: 'asc',
  page: 1,
  pageSize: 10,
}
