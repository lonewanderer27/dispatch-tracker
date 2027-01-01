// render-invoice edge function (T3C-B73).
// - The gateway verifies the caller's JWT (verify_jwt = true in config.jsonc), and the function reads with
//   that same token, so row level security decides what the caller can see.
// - POST { invoice_id } renders a saved invoice as it was issued (its stored template, lines and totals).
// - POST { draft } renders an unsaved invoice for the live preview. The draft is
//   { issued_by_company_id, client_id | null, bill_to_company_id | null, variant, invoice_date, due_date,
//     notes, terms_and_conditions, tip?, lines: [{ description?, service_date?, customer_name?, service_address?, quantity, unit_price }] }.
//   Totals come from the database function price_invoice_lines, the same one a save uses.
// - Returns { html }: the template with every placeholder filled.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { renderInvoice, UnsafeTemplateError } from './render.ts'
import type { Address, RenderInput, RenderLine } from './view.ts'

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const VOID_STATUS_ID = '20000000-0000-0000-0000-000000000004'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

class HttpError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// deno-lint-ignore no-explicit-any
type Db = SupabaseClient<any, 'public', any>

const LOGO_FILE = 'logo.png'

export function assetsBaseUrl(companyId: string): string {
  const configured = Deno.env.get('ASSETS_PUBLIC_URL')?.trim()
  const raw =
    configured && configured.length > 0 ? configured : (Deno.env.get('SUPABASE_URL') ?? '')
  // Inside the local edge-runtime container SUPABASE_URL is http://kong:8000, which the browser on
  // the host cannot resolve; map it to the local API gateway (supabase/config.jsonc api.port).
  const base = raw
    .replace(/^http:\/\/kong:8000(?=\/|$)/, 'http://127.0.0.1:54321')
    .replace(/\/$/, '')
  return `${base}/storage/v1/object/public/invoice-assets/${companyId}`
}

async function hasCompanyLogo(db: Db, companyId: string): Promise<boolean> {
  const { data, error } = await db.storage
    .from('invoice-assets')
    .list(companyId, { limit: 100, search: LOGO_FILE })
  if (error) return false
  return (data ?? []).some((file) => file.name === LOGO_FILE)
}

async function billingDetails(db: Db, companyId: string) {
  const { data, error } = await db
    .from('company_billing_details')
    .select(
      'name, invoice_email, address_line_1, address_line_2, city, province_state, postal_code, country_code',
    )
    .eq('company_id', companyId)
    .maybeSingle()
  if (error) throw new HttpError(500, error.message)
  const address: Address | null = data
    ? {
        address_line_1: data.address_line_1,
        address_line_2: data.address_line_2,
        city: data.city,
        province_state: data.province_state,
        postal_code: data.postal_code,
        country_code: data.country_code,
      }
    : null
  return {
    billingName: (data?.name as string | null) ?? null,
    invoiceEmail: (data?.invoice_email as string | null) ?? null,
    address,
  }
}

async function companyContact(
  db: Db,
  companyId: string,
): Promise<{ name: string; contactNo: string | null }> {
  const { data, error } = await db
    .from('companies')
    .select('name, contact_no')
    .eq('id', companyId)
    .maybeSingle()
  if (error) throw new HttpError(500, error.message)
  if (!data) throw new HttpError(404, 'company not found')
  return { name: data.name as string, contactNo: (data.contact_no as string | null) ?? null }
}

// The job a client's invoice reads its contact and address from: the invoice's own job when it has one,
// else the client's most recent job. Both parts are null when there is no job.
async function clientJobContact(
  db: Db,
  clientId: string,
  jobId: string | null,
): Promise<{ address: Address | null; contactNo: string | null }> {
  let query = db
    .from('cleaning_jobs')
    .select(
      'contacts(contact_no), properties(address_line_1, address_line_2, city, province_state, postal_code, country_code)',
    )
  query = jobId
    ? query.eq('id', jobId)
    : query.eq('client_id', clientId).order('schedule', { ascending: false }).limit(1)
  const { data, error } = await query.maybeSingle()
  if (error) throw new HttpError(500, error.message)
  const contact = data?.contacts as { contact_no: string | null } | null | undefined
  const property = data?.properties as Address | null | undefined
  return { address: property ?? null, contactNo: contact?.contact_no ?? null }
}

// Who is billed: a client (name, plus the address and contact number of its job) or a company (name,
// address, invoice email and contact number).
async function loadBillTo(
  db: Db,
  clientId: string | null,
  companyId: string | null,
  jobId: string | null = null,
) {
  if (clientId) {
    const [job, name] = await Promise.all([
      clientJobContact(db, clientId, jobId),
      clientName(db, clientId),
    ])
    return {
      name,
      address: job.address,
      email: null,
      contactNo: job.contactNo,
    }
  }
  const [company, billing] = await Promise.all([
    companyContact(db, companyId as string),
    billingDetails(db, companyId as string),
  ])
  return {
    name: company.name,
    address: billing.address,
    email: billing.invoiceEmail,
    contactNo: company.contactNo,
  }
}

async function clientName(db: Db, clientId: string): Promise<string> {
  const { data, error } = await db.from('clients').select('name').eq('id', clientId).maybeSingle()
  if (error) throw new HttpError(500, error.message)
  if (!data) throw new HttpError(404, 'client not found')
  return data.name as string
}

interface Rendered {
  template: string
  input: RenderInput
}

async function loadSaved(db: Db, invoiceId: string): Promise<Rendered> {
  const { data: inv, error } = await db
    .from('invoices')
    .select(
      '*, invoice_lines(*), invoice_templates(template), invoice_cleaning_jobs(cleaning_job_id)',
    )
    .eq('id', invoiceId)
    .maybeSingle()
  if (error) throw new HttpError(500, error.message)
  if (!inv) throw new HttpError(404, 'invoice not found')

  const issuerId = inv.issued_by_company_id as string
  const linkedJobs = inv.invoice_cleaning_jobs as Array<{ cleaning_job_id?: string }> | undefined
  const firstJobId = Array.isArray(linkedJobs) ? (linkedJobs[0]?.cleaning_job_id ?? null) : null
  const [issuerBilling, billTo, issuer, hasLogo] = await Promise.all([
    billingDetails(db, issuerId),
    loadBillTo(db, inv.client_id, inv.bill_to_company_id, firstJobId),
    companyContact(db, issuerId),
    hasCompanyLogo(db, issuerId),
  ])

  const showQty = typeof inv.show_qty === 'boolean' ? inv.show_qty : true
  const showHours = typeof inv.show_hours === 'boolean' ? inv.show_hours : false

  const lines = [...(inv.invoice_lines as Array<Record<string, unknown>>)]
    .sort((a, b) => Number(a.position) - Number(b.position))
    .map((l): RenderLine => {
      const quantity = l.quantity == null ? null : Number(l.quantity)
      const hours = l.hours == null ? null : Number(l.hours)
      const multiplier = showQty ? (quantity ?? 0) : (hours ?? 0)
      return {
        description: l.description == null ? null : String(l.description),
        service_date: l.service_date == null ? null : String(l.service_date),
        customer_name: l.customer_name == null ? null : String(l.customer_name),
        service_address: l.service_address == null ? null : String(l.service_address),
        quantity,
        hours,
        unit_price: Number(l.unit_price),
        amount: Math.round(multiplier * Number(l.unit_price) * 100) / 100,
      }
    })

  return {
    template: (inv.invoice_templates as { template: string }).template,
    input: {
      invoiceNumber: inv.invoice_number,
      invoiceDate: inv.invoice_date,
      dueDate: inv.due_date,
      notes: inv.notes,
      termsAndConditions: inv.terms_and_conditions,
      voided: inv.invoice_status_id === VOID_STATUS_ID,
      issuer: {
        name: issuer.name,
        billingName: issuerBilling.billingName,
        invoiceEmail: issuerBilling.invoiceEmail,
        contactNo: issuer.contactNo,
        address: issuerBilling.address,
      },
      billTo,
      gstPercent: Number(inv.gst_percent),
      subtotal: Number(inv.subtotal),
      gstAmount: Number(inv.gst_amount),
      tip: Number(inv.tip ?? 0),
      total: Number(inv.total),
      showQty,
      showHours,
      totalHours: Number(
        inv.total_hours ??
          (showHours ? lines.reduce((sum, line) => sum + Number(line.hours ?? 0), 0) : 0),
      ),
      lines,
      assetsUrl: assetsBaseUrl(issuerId),
      hasLogo,
    },
  }
}

function asId(value: unknown, field: string): string | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string' || !UUID_PATTERN.test(value))
    throw new HttpError(400, `${field} must be a uuid`)
  return value
}

async function findDraftTemplate(
  db: Db,
  issuerId: string,
  variant: string,
  billToCompanyId: string | null,
): Promise<{ template: string; defaultShowQty: boolean; defaultShowHours: boolean }> {
  if (billToCompanyId) {
    const { data: specific, error: specificError } = await db
      .from('invoice_templates')
      .select('template, default_show_qty, default_show_hours')
      .eq('company_id', issuerId)
      .eq('company_billed_to_id', billToCompanyId)
      .eq('variant', variant)
      .eq('draft', false)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (specificError) throw new HttpError(500, specificError.message)
    if (specific) {
      return {
        template: specific.template as string,
        defaultShowQty:
          typeof specific.default_show_qty === 'boolean' ? specific.default_show_qty : false,
        defaultShowHours:
          typeof specific.default_show_hours === 'boolean' ? specific.default_show_hours : true,
      }
    }
  }

  const { data: fallback, error: fallbackError } = await db
    .from('invoice_templates')
    .select('template, default_show_qty, default_show_hours')
    .eq('company_id', issuerId)
    .is('company_billed_to_id', null)
    .eq('variant', variant)
    .eq('draft', false)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (fallbackError) throw new HttpError(500, fallbackError.message)
  if (!fallback) throw new HttpError(404, 'no approved template for that company and variant')
  return {
    template: fallback.template as string,
    defaultShowQty:
      typeof fallback.default_show_qty === 'boolean' ? fallback.default_show_qty : true,
    defaultShowHours:
      typeof fallback.default_show_hours === 'boolean' ? fallback.default_show_hours : false,
  }
}

async function loadDraft(db: Db, draft: Record<string, unknown>): Promise<Rendered> {
  const issuerId = asId(draft.issued_by_company_id, 'issued_by_company_id')
  const clientId = asId(draft.client_id, 'client_id')
  const billToCompanyId = asId(draft.bill_to_company_id, 'bill_to_company_id')
  if (!issuerId) throw new HttpError(400, 'issued_by_company_id is required')
  if ((clientId === null) === (billToCompanyId === null)) {
    throw new HttpError(400, 'set exactly one of client_id and bill_to_company_id')
  }
  if (typeof draft.variant !== 'string' || draft.variant.trim() === '')
    throw new HttpError(400, 'variant is required')
  if (typeof draft.invoice_date !== 'string' || !DATE_PATTERN.test(draft.invoice_date)) {
    throw new HttpError(400, 'invoice_date must be YYYY-MM-DD')
  }
  if (
    draft.due_date != null &&
    (typeof draft.due_date !== 'string' || !DATE_PATTERN.test(draft.due_date))
  ) {
    throw new HttpError(400, 'due_date must be YYYY-MM-DD')
  }

  const rawTip = draft.tip ?? 0
  if (typeof rawTip !== 'number' || !Number.isFinite(rawTip) || rawTip < 0) {
    throw new HttpError(400, 'tip must be 0 or more')
  }

  const templateRow = await findDraftTemplate(db, issuerId, draft.variant, billToCompanyId)
  const showQty = typeof draft.show_qty === 'boolean' ? draft.show_qty : templateRow.defaultShowQty
  const showHours =
    typeof draft.show_hours === 'boolean' ? draft.show_hours : templateRow.defaultShowHours
  if (!showQty && !showHours) {
    throw new HttpError(400, 'set at least one of show_qty or show_hours')
  }

  const [{ data: priced, error: priceError }, issuerBilling, billTo, issuer, hasLogo] =
    await Promise.all([
      db.rpc('price_invoice_lines', {
        p_lines: draft.lines,
        p_company_id: issuerId,
        p_tip: rawTip,
        p_show_qty: showQty,
        p_show_hours: showHours,
      }),
      billingDetails(db, issuerId),
      loadBillTo(db, clientId, billToCompanyId),
      companyContact(db, issuerId),
      hasCompanyLogo(db, issuerId),
    ])
  if (priceError) throw new HttpError(priceError.code === '22023' ? 422 : 500, priceError.message)

  const pricedLines = (priced.lines as RenderLine[]).map((l) => ({
    description: l.description ?? null,
    service_date: l.service_date ?? null,
    customer_name: l.customer_name ?? null,
    service_address: l.service_address ?? null,
    quantity: l.quantity == null ? null : Number(l.quantity),
    hours: l.hours == null ? null : Number(l.hours),
    unit_price: Number(l.unit_price),
    amount: Number(l.amount),
  }))

  return {
    template: templateRow.template,
    input: {
      // An edited draft already has its number (display only); a new one gets it on save.
      invoiceNumber:
        typeof draft.invoice_number === 'string' && draft.invoice_number.trim() !== ''
          ? draft.invoice_number
          : null,
      invoiceDate: draft.invoice_date,
      dueDate: (draft.due_date as string | null | undefined) ?? null,
      notes: typeof draft.notes === 'string' ? draft.notes : null,
      termsAndConditions:
        typeof draft.terms_and_conditions === 'string' ? draft.terms_and_conditions : null,
      voided: false,
      issuer: {
        name: issuer.name,
        billingName: issuerBilling.billingName,
        invoiceEmail: issuerBilling.invoiceEmail,
        contactNo: issuer.contactNo,
        address: issuerBilling.address,
      },
      billTo,
      gstPercent: Number(priced.gst_percent),
      subtotal: Number(priced.subtotal),
      gstAmount: Number(priced.gst_amount),
      tip: Number(priced.tip ?? 0),
      total: Number(priced.total),
      showQty,
      showHours,
      totalHours: Number(
        priced.total_hours ??
          (showHours ? pricedLines.reduce((sum, line) => sum + Number(line.hours ?? 0), 0) : 0),
      ),
      lines: pricedLines,
      assetsUrl: assetsBaseUrl(issuerId),
      hasLogo,
    },
  }
}

export type DbFactory = (authorization: string) => Db

function defaultDb(authorization: string): Db {
  return createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  })
}

export async function handler(req: Request, makeDb: DbFactory = defaultDb): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }
  if (req.method !== 'POST') {
    return json(405, { error: 'method not allowed' })
  }

  const authorization = req.headers.get('Authorization')
  if (!authorization) return json(401, { error: 'missing authorization' })

  const body: unknown = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return json(400, { error: 'body must be a JSON object' })
  const { invoice_id: invoiceId, draft } = body as Record<string, unknown>

  try {
    const db = makeDb(authorization)
    let loaded: Rendered
    if (typeof invoiceId === 'string') {
      if (!UUID_PATTERN.test(invoiceId)) return json(400, { error: 'invoice_id must be a uuid' })
      loaded = await loadSaved(db, invoiceId)
    } else if (draft && typeof draft === 'object') {
      loaded = await loadDraft(db, draft as Record<string, unknown>)
    } else {
      return json(400, { error: 'send invoice_id or draft' })
    }
    return json(200, { html: renderInvoice(loaded.template, loaded.input) })
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.message })
    if (err instanceof UnsafeTemplateError) return json(422, { error: err.message })
    return json(500, { error: 'could not render the invoice' })
  }
}

if (import.meta.main) {
  Deno.serve((req) => handler(req))
}
