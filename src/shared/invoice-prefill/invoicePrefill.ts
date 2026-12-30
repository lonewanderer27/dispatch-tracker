// The values a Create invoice link may carry, so another page (Done cleaning job(s) or a client row)
// can open the form prefilled. They travel as URL search params, so refresh and Back keep them.
// Pure. Params: issuer, client, billTo, billToCompany, description, amount, hours, serviceDate,
// customerName, serviceAddress, lines, jobs, replaceDrafts. Never throws.
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import { DEFAULT_TIME_ZONE, formatSchedule, scheduleIsoDate } from '@/shared/time-zone/timeZone'
import { isUuid, readList, writeList } from '@/shared/url/urlParams'

/** The longest item description or address the invoice form accepts. */
const MAX_DESCRIPTION_LENGTH = 500
const MAX_CUSTOMER_NAME_LENGTH = 200
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export interface InvoicePrefillLine {
  description: string
  amount?: number
  hours?: number
  serviceDate?: string
  customerName?: string
  serviceAddress?: string
}

export interface InvoicePrefill {
  /** The company that issues the invoice (profiles.company_id or fallback). */
  issuerId?: string
  /** Whether the invoice bills a client or a company. */
  billToKind?: 'client' | 'company'
  /** Who is billed when `billToKind` is `'client'` (cleaning_jobs.client_id). */
  clientId?: string
  /** Who is billed when `billToKind` is `'company'` (e.g. a parent company we subcontract for). */
  billToCompanyId?: string
  /** Single line description (used when `lines` has at most 1 item). */
  description?: string
  /** Single line unit price (used when `lines` has at most 1 item). */
  amount?: number
  /** Single line hours (used when `lines` has at most 1 item). */
  hours?: number
  /** Single line service date YYYY-MM-DD (used when `lines` has at most 1 item). */
  serviceDate?: string
  /** Single line customer name (used when `lines` has at most 1 item). */
  customerName?: string
  /** Single line service address (used when `lines` has at most 1 item). */
  serviceAddress?: string
  /** Multiple prefilled lines (used when invoicing multiple jobs at once). */
  lines?: InvoicePrefillLine[]
  /** Cleaning job IDs that this invoice covers (stored in invoice_cleaning_jobs on save). */
  cleaningJobIds?: string[]
  /** Draft invoice IDs to discard (void) atomically when this new invoice is saved. */
  replaceDraftIds?: string[]
  /** Optional draft invoice numbers matching `replaceDraftIds` for display in the form alert. */
  replaceDraftNumbers?: string[]
}

/** Minimal cleaning job shape needed to prefill an invoice URL and job labels. */
export interface InvoiceJobPrefillSource {
  id: string
  company_id: string
  client_id: string
  client_name?: string | null
  address?: string | null
  description: string | null
  /** Flat total rate for the whole job in CAD (not hourly); seeds the invoice line's initial Rate. */
  total_rate: number
  hours?: number | null
  effective_hours?: number | null
  schedule?: string
  cleaning_types: readonly { name: string }[]
}

/** Resolves a job's effective hours from optional hour extensions (`new_hours`) or base `hours`. */
export function effectiveJobHours(
  baseHours: number | null | undefined,
  extensions: readonly { new_hours: number; created_at?: string; id?: string }[] | null | undefined,
): number | null {
  if (extensions && extensions.length > 0) {
    const latest = [...extensions]
      .sort((a, b) => {
        const timeCmp = (a.created_at ?? '').localeCompare(b.created_at ?? '')
        if (timeCmp !== 0) return timeCmp
        if (a.new_hours !== b.new_hours) return a.new_hours - b.new_hours
        return (a.id ?? '').localeCompare(b.id ?? '')
      })
      .at(-1)
    if (latest) return latest.new_hours
  }
  return baseHours ?? null
}

/** A price with up to two decimals, 0 or more, at most nine digits before the point. */
function parseAmount(raw: unknown): number | undefined {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 && raw < 1_000_000_000 ? raw : undefined
  }
  if (typeof raw !== 'string' || !/^\d{1,9}(\.\d{1,2})?$/.test(raw)) return undefined
  return Number(raw)
}

/** Positive hours with up to two decimals. */
function parseHours(raw: unknown): number | undefined {
  const parsed = parseAmount(raw)
  return parsed !== undefined && parsed > 0 ? parsed : undefined
}

function parseIsoDate(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  return ISO_DATE_PATTERN.test(trimmed) ? trimmed : undefined
}

function cleanText(raw: unknown, maxLength: number): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim().slice(0, maxLength)
  return trimmed === '' ? undefined : trimmed
}

function normalizeLine(line: InvoicePrefillLine): InvoicePrefillLine | null {
  const description = line.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
  const amount = parseAmount(line.amount)
  const hours = parseHours(line.hours)
  const serviceDate = parseIsoDate(line.serviceDate)
  const customerName = cleanText(line.customerName, MAX_CUSTOMER_NAME_LENGTH)
  const serviceAddress = cleanText(line.serviceAddress, MAX_DESCRIPTION_LENGTH)
  if (
    description === '' &&
    amount === undefined &&
    hours === undefined &&
    serviceDate === undefined &&
    customerName === undefined &&
    serviceAddress === undefined
  ) {
    return null
  }
  return {
    description,
    ...(amount !== undefined ? { amount } : {}),
    ...(hours !== undefined ? { hours } : {}),
    ...(serviceDate !== undefined ? { serviceDate } : {}),
    ...(customerName !== undefined ? { customerName } : {}),
    ...(serviceAddress !== undefined ? { serviceAddress } : {}),
  }
}

function parseLinesParam(raw: string | null): InvoicePrefillLine[] | undefined {
  if (!raw) return undefined
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return undefined
    const valid = parsed.flatMap((item) => {
      if (typeof item !== 'object' || item === null) return []
      const record = item as {
        description?: unknown
        amount?: unknown
        hours?: unknown
        serviceDate?: unknown
        customerName?: unknown
        serviceAddress?: unknown
      }
      const normalized = normalizeLine({
        description: typeof record.description === 'string' ? record.description : '',
        amount: record.amount as number | undefined,
        hours: record.hours as number | undefined,
        serviceDate: record.serviceDate as string | undefined,
        customerName: record.customerName as string | undefined,
        serviceAddress: record.serviceAddress as string | undefined,
      })
      return normalized ? [normalized] : []
    })
    return valid.length > 0 ? valid : undefined
  } catch {
    return undefined
  }
}

/** Writes the prefill as URL params. Empty or invalid values are left out. */
export function buildInvoicePrefillParams(prefill: InvoicePrefill): URLSearchParams {
  const params = new URLSearchParams()
  if (prefill.issuerId !== undefined && isUuid(prefill.issuerId)) {
    params.set('issuer', prefill.issuerId)
  }
  if (prefill.billToKind === 'company') {
    params.set('billTo', 'company')
    if (prefill.billToCompanyId !== undefined && isUuid(prefill.billToCompanyId)) {
      params.set('billToCompany', prefill.billToCompanyId)
    }
  } else if (prefill.clientId !== undefined && isUuid(prefill.clientId)) {
    params.set('client', prefill.clientId)
  }

  const normalizedLines = (prefill.lines ?? []).flatMap((line) => {
    const clean = normalizeLine(line)
    return clean ? [clean] : []
  })

  if (normalizedLines.length > 1) {
    params.set('lines', JSON.stringify(normalizedLines))
  } else {
    const single = normalizedLines[0]
    const description =
      (single?.description ?? prefill.description)?.trim().slice(0, MAX_DESCRIPTION_LENGTH) ?? ''
    const amount = single?.amount ?? prefill.amount
    const hours = single?.hours ?? parseHours(prefill.hours)
    const serviceDate = single?.serviceDate ?? parseIsoDate(prefill.serviceDate)
    const customerName =
      single?.customerName ?? cleanText(prefill.customerName, MAX_CUSTOMER_NAME_LENGTH)
    const serviceAddress =
      single?.serviceAddress ?? cleanText(prefill.serviceAddress, MAX_DESCRIPTION_LENGTH)
    if (description !== '') params.set('description', description)
    if (amount !== undefined && Number.isFinite(amount) && amount >= 0) {
      params.set('amount', String(amount))
    }
    if (hours !== undefined) params.set('hours', String(hours))
    if (serviceDate !== undefined) params.set('serviceDate', serviceDate)
    if (customerName !== undefined) params.set('customerName', customerName)
    if (serviceAddress !== undefined) params.set('serviceAddress', serviceAddress)
  }

  const jobs = [...new Set((prefill.cleaningJobIds ?? []).filter(isUuid))]
  writeList(params, 'jobs', jobs)
  const replaceDrafts = [...new Set((prefill.replaceDraftIds ?? []).filter(isUuid))]
  writeList(params, 'replaceDrafts', replaceDrafts)
  const draftNumbers = [
    ...new Set((prefill.replaceDraftNumbers ?? []).map((n) => n.trim()).filter((n) => n !== '')),
  ]
  writeList(params, 'replaceDraftNumbers', draftNumbers)
  return params
}

/** Reads a prefill from URL params. Anything missing or invalid is left undefined. */
export function parseInvoicePrefill(params: URLSearchParams): InvoicePrefill {
  const issuer = params.get('issuer')
  const billToRaw = params.get('billTo')
  const billToKind =
    billToRaw === 'company' ? 'company' : billToRaw === 'client' ? 'client' : undefined
  const client = params.get('client')
  const billToCompany = params.get('billToCompany')
  const description = params.get('description')?.trim().slice(0, MAX_DESCRIPTION_LENGTH) ?? ''
  const serviceDate = parseIsoDate(params.get('serviceDate'))
  const customerName = cleanText(params.get('customerName'), MAX_CUSTOMER_NAME_LENGTH)
  const serviceAddress = cleanText(params.get('serviceAddress'), MAX_DESCRIPTION_LENGTH)
  const lines = parseLinesParam(params.get('lines'))
  const jobs = readList(params, 'jobs', isUuid)
  const replaceDrafts = readList(params, 'replaceDrafts', isUuid)
  const replaceDraftNumbers = readList(params, 'replaceDraftNumbers', (item) => item.trim() !== '')
  const hours = parseHours(params.get('hours'))
  return {
    issuerId: issuer !== null && isUuid(issuer) ? issuer : undefined,
    billToKind,
    clientId: client !== null && isUuid(client) ? client : undefined,
    billToCompanyId: billToCompany !== null && isUuid(billToCompany) ? billToCompany : undefined,
    description: description === '' ? undefined : description,
    amount: parseAmount(params.get('amount')),
    ...(hours !== undefined ? { hours } : {}),
    serviceDate,
    customerName,
    serviceAddress,
    lines,
    cleaningJobIds: jobs.length > 0 ? jobs : undefined,
    replaceDraftIds: replaceDrafts.length > 0 ? replaceDrafts : undefined,
    ...(replaceDraftNumbers.length > 0 ? { replaceDraftNumbers } : {}),
  }
}

/** Line description for a cleaning job: its notes, or its cleaning-type names when blank. */
export function jobInvoiceLineDescription(
  job: Pick<InvoiceJobPrefillSource, 'description' | 'cleaning_types'>,
): string {
  const notes = job.description?.trim() ?? ''
  if (notes !== '') return notes
  return job.cleaning_types.map((type) => type.name).join(', ')
}

export interface BuildJobInvoiceUrlOptions {
  /** The signed-in user's company (profiles.company_id), used to prefill Issued by. */
  userCompanyId?: string | null
  /** Parent company ids that `userCompanyId` works for as a subcontractor. */
  worksForCompanyIds?: readonly string[]
  /** Preferred IANA time zone for extracting each job's service date. */
  timeZone?: string
}

/**
 * Builds `/invoices/create?...` prefilled from one or more cleaning jobs within the same company.
 * Returns `'/invoices/create'` (or `'/invoices/create?issuer=...'` if userCompanyId is set) when
 * jobs span multiple companies. When the user's company works for the jobs' company, bills that
 * parent company; otherwise bills the client (if all jobs share one client) or leaves company blank.
 */
export function buildCreateInvoiceUrlFromJobs(
  jobs: readonly InvoiceJobPrefillSource[],
  options: BuildJobInvoiceUrlOptions = {},
): string {
  const first = jobs[0]
  const explicitNoCompany = options.userCompanyId === null
  const userCompanyId = options.userCompanyId ?? undefined
  if (!first) {
    const params = buildInvoicePrefillParams({ issuerId: userCompanyId })
    const query = params.toString()
    return query === '' ? '/invoices/create' : `/invoices/create?${query}`
  }

  const allSameCompany = jobs.every((job) => job.company_id === first.company_id)
  if (!allSameCompany) {
    const params = buildInvoicePrefillParams({ issuerId: userCompanyId })
    const query = params.toString()
    return query === '' ? '/invoices/create' : `/invoices/create?${query}`
  }

  const allSameClient = jobs.every((job) => job.client_id === first.client_id)
  const billParentCompany = Boolean(options.worksForCompanyIds?.includes(first.company_id))
  const issuerId = explicitNoCompany ? undefined : (userCompanyId ?? first.company_id)
  const timeZone = options.timeZone ?? DEFAULT_TIME_ZONE

  const params = buildInvoicePrefillParams({
    issuerId,
    billToKind: billParentCompany ? 'company' : allSameClient ? 'client' : 'company',
    clientId: !billParentCompany && allSameClient ? first.client_id : undefined,
    billToCompanyId: billParentCompany ? first.company_id : undefined,
    lines: jobs.map((job) => {
      const hours = parseHours(job.effective_hours ?? job.hours)
      return {
        description: jobInvoiceLineDescription(job),
        amount: job.total_rate,
        ...(hours !== undefined ? { hours } : {}),
        ...(job.schedule ? { serviceDate: scheduleIsoDate(job.schedule, timeZone) } : {}),
        ...(job.client_name?.trim() ? { customerName: job.client_name.trim() } : {}),
        ...(job.address?.trim() ? { serviceAddress: job.address.trim() } : {}),
      }
    }),
    cleaningJobIds: jobs.map((job) => job.id),
  })
  const query = params.toString()
  return query === '' ? '/invoices/create' : `/invoices/create?${query}`
}

/**
 * Builds `/invoices/create?...` for a client with no selected Done jobs (e.g. blank invoice from
 * Clients list). Bills the parent company when the user's company works for `clientCompanyId`.
 */
export function buildCreateInvoiceUrlForClient(
  clientId: string,
  clientCompanyId: string,
  options: BuildJobInvoiceUrlOptions = {},
): string {
  const explicitNoCompany = options.userCompanyId === null
  const userCompanyId = options.userCompanyId ?? undefined
  const billParentCompany = Boolean(options.worksForCompanyIds?.includes(clientCompanyId))
  const params = buildInvoicePrefillParams({
    issuerId: explicitNoCompany ? undefined : (userCompanyId ?? clientCompanyId),
    billToKind: billParentCompany ? 'company' : 'client',
    clientId: billParentCompany ? undefined : clientId,
    billToCompanyId: billParentCompany ? clientCompanyId : undefined,
  })
  const query = params.toString()
  return query === '' ? '/invoices/create' : `/invoices/create?${query}`
}

/** Human-readable job labels keyed by job id for the multi-job ExistingInvoicesModal column. */
export function buildInvoiceJobLabels(
  jobs: readonly Pick<InvoiceJobPrefillSource, 'id' | 'schedule' | 'total_rate' | 'client_name'>[],
  timeZone: string,
): Record<string, string> {
  const labels: Record<string, string> = {}
  for (const job of jobs) {
    const clientPart = job.client_name ? ` — ${job.client_name}` : ''
    labels[job.id] = job.schedule
      ? `${formatSchedule(job.schedule, timeZone)}${clientPart} (${formatCad(job.total_rate)})`
      : `${job.client_name ? `${job.client_name} ` : ''}(${formatCad(job.total_rate)})`
  }
  return labels
}
