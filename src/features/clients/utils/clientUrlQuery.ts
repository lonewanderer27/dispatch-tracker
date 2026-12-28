// Turns the Clients query (search, sort, page) into URL search params and back. Pure, so it is easy
// to test. A value equal to its default is not written, so the default list has a clean URL. A bad
// value in a URL falls back to its default; it never throws. `q` is the search text, the same name a
// link from the cleaning jobs list uses to open this list searched for a client.
import { isUuid, readList, writeList } from '@/shared/url/urlParams'
import {
  CLIENT_PAGE_SIZES,
  DEFAULT_CLIENT_QUERY,
  type ClientQuery,
  type ClientSortKey,
} from '@/features/clients/utils/clientQuery'

const SORT_KEYS: readonly ClientSortKey[] = ['name', 'company', 'created_at']

function readPositiveInt(params: URLSearchParams, name: string): number | null {
  const raw = params.get(name)
  if (raw === null || !/^\d{1,6}$/.test(raw)) return null
  const value = Number(raw)
  return value >= 1 ? value : null
}

/** Reads a query from URL params. Anything missing or invalid becomes its default. */
export function parseClientQuery(params: URLSearchParams): ClientQuery {
  const sortParam = params.get('sort')
  const dirParam = params.get('dir')
  const size = readPositiveInt(params, 'size')
  return {
    search: params.get('q') ?? '',
    companyIds: readList(params, 'company', isUuid),
    sortBy: SORT_KEYS.find((key) => key === sortParam) ?? DEFAULT_CLIENT_QUERY.sortBy,
    sortDir: dirParam === 'asc' || dirParam === 'desc' ? dirParam : DEFAULT_CLIENT_QUERY.sortDir,
    page: readPositiveInt(params, 'page') ?? DEFAULT_CLIENT_QUERY.page,
    pageSize:
      size !== null && CLIENT_PAGE_SIZES.includes(size) ? size : DEFAULT_CLIENT_QUERY.pageSize,
  }
}

/** Writes a query as URL params. Defaults are left out; the order of params is fixed. */
export function serializeClientQuery(query: ClientQuery): URLSearchParams {
  const params = new URLSearchParams()
  const search = query.search.trim()
  if (search !== '') params.set('q', search)
  writeList(params, 'company', query.companyIds)
  if (query.sortBy !== DEFAULT_CLIENT_QUERY.sortBy) params.set('sort', query.sortBy)
  if (query.sortDir !== DEFAULT_CLIENT_QUERY.sortDir) params.set('dir', query.sortDir)
  if (query.page !== DEFAULT_CLIENT_QUERY.page) params.set('page', String(query.page))
  if (query.pageSize !== DEFAULT_CLIENT_QUERY.pageSize) params.set('size', String(query.pageSize))
  return params
}
