// Turns the Invoices query into URL search params and back (0014). Pure. A value equal to its
// default is not written, so the default list has a clean URL. A bad value falls back to its
// default; it never throws. Params: q, status, issuer, billTo, void=1, sort, dir, page, size.
import { isUuid, readList, writeList } from '@/shared/url/urlParams'
import {
  DEFAULT_INVOICE_QUERY,
  INVOICE_PAGE_SIZES,
  INVOICE_SORT_KEYS,
  type InvoiceQuery,
} from '@/features/invoices/utils/invoiceQuery'

function readPositiveInt(params: URLSearchParams, name: string): number | null {
  const raw = params.get(name)
  if (raw === null || !/^\d{1,6}$/.test(raw)) return null
  const value = Number(raw)
  return value >= 1 ? value : null
}

/** Reads a query from URL params. Anything missing or invalid becomes its default. */
export function parseInvoiceQuery(params: URLSearchParams): InvoiceQuery {
  const sortParam = params.get('sort')
  const dirParam = params.get('dir')
  const size = readPositiveInt(params, 'size')
  return {
    search: params.get('q') ?? '',
    statusIds: readList(params, 'status', isUuid),
    issuerIds: readList(params, 'issuer', isUuid),
    billToIds: readList(params, 'billTo', isUuid),
    showVoid: params.get('void') === '1',
    sortBy: INVOICE_SORT_KEYS.find((key) => key === sortParam) ?? DEFAULT_INVOICE_QUERY.sortBy,
    sortDir: dirParam === 'asc' || dirParam === 'desc' ? dirParam : DEFAULT_INVOICE_QUERY.sortDir,
    page: readPositiveInt(params, 'page') ?? DEFAULT_INVOICE_QUERY.page,
    pageSize:
      size !== null && INVOICE_PAGE_SIZES.includes(size) ? size : DEFAULT_INVOICE_QUERY.pageSize,
  }
}

/** Writes a query as URL params. Defaults are left out; the order of params is fixed. */
export function serializeInvoiceQuery(query: InvoiceQuery): URLSearchParams {
  const params = new URLSearchParams()
  const search = query.search.trim()
  if (search !== '') params.set('q', search)
  writeList(params, 'status', query.statusIds)
  writeList(params, 'issuer', query.issuerIds)
  writeList(params, 'billTo', query.billToIds)
  if (query.showVoid) params.set('void', '1')
  if (query.sortBy !== DEFAULT_INVOICE_QUERY.sortBy) params.set('sort', query.sortBy)
  if (query.sortDir !== DEFAULT_INVOICE_QUERY.sortDir) params.set('dir', query.sortDir)
  if (query.page !== DEFAULT_INVOICE_QUERY.page) params.set('page', String(query.page))
  if (query.pageSize !== DEFAULT_INVOICE_QUERY.pageSize) params.set('size', String(query.pageSize))
  return params
}
