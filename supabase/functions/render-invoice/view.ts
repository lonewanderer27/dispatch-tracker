// Pure helpers for the render-invoice edge function: turn an invoice into the values the template
// placeholders need (docs/architecture/0018-Invoice-Templates.md). No imports, so it runs anywhere.

export interface Address {
  address_line_1: string | null
  address_line_2: string | null
  city: string | null
  province_state: string | null
  postal_code: string | null
  country_code: string | null
}

export interface RenderLine {
  description: string
  quantity: number
  unit_price: number
  amount: number
}

export interface RenderInput {
  // null for a draft that has no number yet.
  invoiceNumber: string | null
  // 'YYYY-MM-DD'
  invoiceDate: string
  dueDate: string | null
  notes: string | null
  termsAndConditions: string | null
  voided: boolean
  issuer: {
    name: string
    invoiceEmail: string | null
    contactNo: string | null
    address: Address | null
  }
  // A company: its billing address, invoice email and contact number. A client: the address of the property
  // and the contact number of the contact on the client's cleaning job (null when it has none); no email.
  billTo: {
    name: string
    address: Address | null
    email: string | null
    contactNo: string | null
  }
  gstPercent: number
  subtotal: number
  gstAmount: number
  total: number
  lines: RenderLine[]
  // Where the company's asset folder is served from, without a trailing slash.
  assetsUrl: string
  // True when invoice-assets/<company id>/logo.png exists in Storage.
  hasLogo: boolean
}

const LOCALE = 'en-CA'
const CURRENCY = 'CAD'

export const NUMBER_PLACEHOLDER = 'Invoice #'

export function formatMoney(value: number): string {
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY }).format(value)
}

// '2026-12-01' becomes 'December 1, 2026'. The date has no time zone, so it is read as UTC and printed as UTC.
export function formatDate(value: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))
}

// '2' stays '2' and '1.50' becomes '1.5'.
export function formatQuantity(value: number): string {
  return String(Number(value))
}

export function formatAddress(address: Address | null): string {
  if (!address) return ''
  return [
    address.address_line_1,
    address.address_line_2,
    address.city,
    address.province_state,
    address.postal_code,
    address.country_code,
  ]
    .map((part) => (part ?? '').trim())
    .filter((part) => part.length > 0)
    .join(', ')
}

// The placeholders 0018 lists, plus the three older ones (line_items, property_address, service_date) that
// the templates of the other companies still use. Money and dates are already formatted. A section
// ({{#notes}}) is false when there is nothing to show.
export function buildView(input: RenderInput): Record<string, unknown> {
  const lines = input.lines.map((line, index) => ({
    position: String(index + 1),
    description: line.description,
    quantity: formatQuantity(line.quantity),
    unit_price: formatMoney(line.unit_price),
    amount: formatMoney(line.amount),
  }))

  return {
    company_name: input.issuer.name,
    company_address: formatAddress(input.issuer.address),
    invoice_number: input.invoiceNumber ?? '',
    // For <title>: a draft with no number names its PDF "Invoice #" (no "Assigned on save").
    invoice_title: input.invoiceNumber ?? NUMBER_PLACEHOLDER,
    date_today: formatDate(input.invoiceDate),
    due_date: input.dueDate ? formatDate(input.dueDate) : '',
    client_full_name: input.billTo.name,
    bill_to_address: formatAddress(input.billTo.address),
    invoice_email: input.issuer.invoiceEmail ?? '',
    company_contact_no: input.issuer.contactNo ?? '',
    billing_name: input.billTo.name,
    billing_address: formatAddress(input.billTo.address),
    billing_email: input.billTo.email ?? '',
    billing_contact_no: input.billTo.contactNo ?? '',
    gst_percent: String(Number(input.gstPercent)),
    subtotal: formatMoney(input.subtotal),
    gst_amount: formatMoney(input.gstAmount),
    total_due: formatMoney(input.total),
    lines,
    line_items: lines.map((line) => `${line.description}: ${line.amount}`).join('\n'),
    notes: input.notes && input.notes.trim().length > 0 ? input.notes : false,
    // The Tidy Team pages print a default sentence when the invoice has no terms and conditions.
    terms_and_conditions:
      input.termsAndConditions && input.termsAndConditions.trim().length > 0
        ? input.termsAndConditions
        : false,
    voided: input.voided,
    assets_url: input.assetsUrl,
    has_logo: input.hasLogo,
    property_address: '',
    service_date: '',
  }
}

// A template may not use {{{name}}} or {{&name}}: those print a value without escaping it.
const UNESCAPED = /\{\{\{|\{\{&/

export function hasUnescapedPlaceholder(template: string): boolean {
  return UNESCAPED.test(template)
}
