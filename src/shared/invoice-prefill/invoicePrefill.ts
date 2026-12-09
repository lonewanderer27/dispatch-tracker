// The values a Create invoice link may carry, so another page (a Done cleaning job's Invoice action)
// can open the form prefilled. They travel as URL search params, so refresh and Back keep them.
// Pure. Params: issuer, client, description, amount. A bad value is dropped; it never throws.
import { isUuid } from '@/shared/url/urlParams'

/** The longest item description the invoice form accepts. */
const MAX_DESCRIPTION_LENGTH = 500

export interface InvoicePrefill {
  /** The company that issues the invoice (cleaning_jobs.company_id). */
  issuerId?: string
  /** Who is billed (cleaning_jobs.client_id). */
  clientId?: string
  /** The single line's description (a cleaning job's notes, or its cleaning type names). */
  description?: string
  /** The single line's unit price (a cleaning job's rate). */
  amount?: number
}

/** A price with up to two decimals, 0 or more, at most nine digits before the point. */
function parseAmount(raw: string | null): number | undefined {
  if (raw === null || !/^\d{1,9}(\.\d{1,2})?$/.test(raw)) return undefined
  return Number(raw)
}

/** Writes the prefill as URL params. Empty or invalid values are left out. */
export function buildInvoicePrefillParams(prefill: InvoicePrefill): URLSearchParams {
  const params = new URLSearchParams()
  if (prefill.issuerId !== undefined && isUuid(prefill.issuerId)) {
    params.set('issuer', prefill.issuerId)
  }
  if (prefill.clientId !== undefined && isUuid(prefill.clientId)) {
    params.set('client', prefill.clientId)
  }
  const description = prefill.description?.trim().slice(0, MAX_DESCRIPTION_LENGTH) ?? ''
  if (description !== '') params.set('description', description)
  if (prefill.amount !== undefined && Number.isFinite(prefill.amount) && prefill.amount >= 0) {
    params.set('amount', String(prefill.amount))
  }
  return params
}

/** Reads a prefill from URL params. Anything missing or invalid is left undefined. */
export function parseInvoicePrefill(params: URLSearchParams): InvoicePrefill {
  const issuer = params.get('issuer')
  const client = params.get('client')
  const description = params.get('description')?.trim().slice(0, MAX_DESCRIPTION_LENGTH) ?? ''
  return {
    issuerId: issuer !== null && isUuid(issuer) ? issuer : undefined,
    clientId: client !== null && isUuid(client) ? client : undefined,
    description: description === '' ? undefined : description,
    amount: parseAmount(params.get('amount')),
  }
}
