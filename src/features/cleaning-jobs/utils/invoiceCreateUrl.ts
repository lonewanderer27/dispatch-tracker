// The Create invoice link of finished cleaning job(s). Delegates URL encoding to
// shared/invoice-prefill so Cleaning Jobs and Clients share one URL builder. Pure.
import {
  buildCreateInvoiceUrlFromJobs,
  type BuildJobInvoiceUrlOptions,
  type InvoiceJobPrefillSource,
} from '@/shared/invoice-prefill/invoicePrefill'

/**
 * The Create invoice URL prefilled from one or more Done cleaning jobs within the same company.
 */
export function invoiceCreateUrl(
  jobs: InvoiceJobPrefillSource | readonly InvoiceJobPrefillSource[],
  options?: BuildJobInvoiceUrlOptions,
): string {
  return buildCreateInvoiceUrlFromJobs(Array.isArray(jobs) ? jobs : [jobs], options)
}
