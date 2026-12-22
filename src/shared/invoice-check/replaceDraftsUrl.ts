import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { isUuid, writeList } from '@/shared/url/urlParams'

/**
 * Appends `replaceDrafts` and `replaceDraftNumbers` query params to an invoice creation URL
 * so saving the new invoice voids the superseded draft invoice(s) atomically.
 */
export function appendReplaceDraftsParams(
  url: string,
  drafts: readonly Pick<ExistingJobInvoice, 'id' | 'invoice_number'>[],
): string {
  const validIds = [...new Set(drafts.map((d) => d.id).filter(isUuid))]
  if (validIds.length === 0) return url
  const [pathname = url, search = ''] = url.split('?')
  const params = new URLSearchParams(search)
  writeList(params, 'replaceDrafts', validIds)
  const validNumbers = [
    ...new Set(drafts.map((d) => d.invoice_number.trim()).filter((n) => n !== '')),
  ]
  writeList(params, 'replaceDraftNumbers', validNumbers)
  const query = params.toString()
  return query === '' ? pathname : `${pathname}?${query}`
}
