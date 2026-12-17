// The Invoices query kept in the URL (0014), so refresh, Back and shared links work.
// Same shape as useState: [query, setQuery]. Writes replace the whole query string.
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { InvoiceQuery } from '@/features/invoices/utils/invoiceQuery'
import { parseInvoiceQuery, serializeInvoiceQuery } from '@/features/invoices/utils/invoiceUrlQuery'

export function useInvoiceUrlQuery(): [InvoiceQuery, (next: InvoiceQuery) => void] {
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => parseInvoiceQuery(params), [params])
  const setQuery = useCallback(
    (next: InvoiceQuery) => {
      setParams(serializeInvoiceQuery(next))
    },
    [setParams],
  )
  return [query, setQuery]
}
