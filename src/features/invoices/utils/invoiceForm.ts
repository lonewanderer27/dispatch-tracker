// The Create and Edit invoice form: its values, its defaults, and how they become the render-invoice
// draft and the save_invoice input. Pure: no database calls, and no money is computed here.
import dayjs, { type Dayjs } from 'dayjs'
import type { InvoiceLineInput, RenderDraft } from '@/features/invoices/api/renderInvoice'
import type { SaveInvoiceInput } from '@/features/invoices/api/saveInvoice'
import { toIsoDate } from '@/features/invoices/utils/invoiceFormat'

/**
 * The notes a new invoice starts with, editable before Save. The Tidy Team templates print the
 * same wording when an invoice has no notes (see supabase/seeds/invoice_templates/).
 */
export const DEFAULT_INVOICE_NOTES =
  'It was great doing business with you!\n\nBusiness No.: 750172363\nLicense No.: 750172363-RT0001'

/**
 * The terms and conditions a new invoice starts with, editable before Save. The Tidy Team
 * templates print the same sentence when an invoice has none.
 */
export const DEFAULT_INVOICE_TERMS = 'Please make the payment by the due date.'

export interface InvoiceLineValues {
  description?: string
  service_date?: Dayjs | null
  customer_name?: string
  service_address?: string
  quantity?: number | null
  hours?: number | null
  unit_price?: number | null
}

export interface InvoiceFormValues {
  issued_by_company_id?: string
  /** Who is billed: one of the clients, or a company. */
  bill_to_kind: 'client' | 'company'
  client_id?: string
  bill_to_company_id?: string
  /** Linked cleaning jobs saved in invoice_cleaning_jobs. */
  cleaning_job_ids?: string[]
  /** The template style (invoice_templates.variant). */
  variant?: string
  /** Whether the Qty column/input is enabled (defaults from the template). */
  show_qty: boolean
  /** Whether the Hours column/input and Total Manpower Hours are enabled (defaults from the template). */
  show_hours: boolean
  invoice_date?: Dayjs
  due_date?: Dayjs | null
  tip?: number | null
  notes?: string
  terms_and_conditions?: string
  lines?: InvoiceLineValues[]
}

/**
 * A new invoice: billed to a client, dated today, with the default notes and terms, Qty enabled,
 * and one empty line of quantity 1.
 */
export function newInvoiceValues(): InvoiceFormValues {
  return {
    bill_to_kind: 'client',
    cleaning_job_ids: [],
    show_qty: true,
    show_hours: false,
    invoice_date: dayjs(),
    due_date: null,
    tip: null,
    notes: DEFAULT_INVOICE_NOTES,
    terms_and_conditions: DEFAULT_INVOICE_TERMS,
    lines: [
      {
        description: '',
        service_date: null,
        customer_name: '',
        service_address: '',
        quantity: 1,
        hours: null,
        unit_price: null,
      },
    ],
  }
}

function trimmedOrNull(text: string | undefined): string | null {
  const trimmed = text?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

function mapLineInput(
  line: InvoiceLineValues | undefined,
  options: { showQty: boolean; showHours: boolean },
): InvoiceLineInput {
  return {
    description: trimmedOrNull(line?.description),
    service_date: line?.service_date ? toIsoDate(line.service_date) : null,
    customer_name: trimmedOrNull(line?.customer_name),
    service_address: trimmedOrNull(line?.service_address),
    quantity: options.showQty ? (line?.quantity ?? 0) : null,
    hours: options.showHours ? (line?.hours ?? 0) : null,
    unit_price: line?.unit_price ?? 0,
  }
}

/** A line the database will accept: description/service detail, enabled Qty/Hours > 0, price >= 0. */
function completeLine(
  line: InvoiceLineValues | undefined,
  options: { showQty: boolean; showHours: boolean },
): InvoiceLineInput | null {
  if (!options.showQty && !options.showHours) return null
  const mapped = mapLineInput(line, options)
  const hasText =
    mapped.description !== null ||
    mapped.service_date !== null ||
    mapped.customer_name !== null ||
    mapped.service_address !== null
  if (!hasText) return null
  if (
    options.showQty &&
    (line?.quantity == null || mapped.quantity == null || mapped.quantity <= 0)
  ) {
    return null
  }
  if (options.showHours && (line?.hours == null || mapped.hours == null || mapped.hours <= 0)) {
    return null
  }
  if (line?.unit_price == null || mapped.unit_price < 0) return null
  return mapped
}

function billTo(values: InvoiceFormValues) {
  return values.bill_to_kind === 'client'
    ? { client_id: values.client_id ?? null, bill_to_company_id: null }
    : { client_id: null, bill_to_company_id: values.bill_to_company_id ?? null }
}

/**
 * The draft the live preview sends to render-invoice, or null while the form cannot be previewed
 * yet (no issuer, no bill-to, no style, no date or no complete line). Incomplete lines are left out
 * of the preview; Save checks every line.
 */
export function toDraft(
  values: InvoiceFormValues | undefined,
  invoiceNumber?: string,
): RenderDraft | null {
  if (!values?.issued_by_company_id || !values.variant || !values.invoice_date) return null
  const showQty = values.show_qty
  const showHours = values.show_hours
  if (!showQty && !showHours) return null
  const who = billTo(values)
  if (!who.client_id && !who.bill_to_company_id) return null
  if (values.tip != null && values.tip < 0) return null
  const lines = (values.lines ?? []).flatMap((line) => {
    const complete = completeLine(line, { showQty, showHours })
    return complete ? [complete] : []
  })
  if (lines.length === 0) return null
  return {
    issued_by_company_id: values.issued_by_company_id,
    ...who,
    variant: values.variant,
    invoice_date: toIsoDate(values.invoice_date),
    due_date: values.due_date ? toIsoDate(values.due_date) : null,
    notes: trimmedOrNull(values.notes),
    terms_and_conditions: trimmedOrNull(values.terms_and_conditions),
    tip: values.tip ?? 0,
    show_qty: showQty,
    show_hours: showHours,
    ...(invoiceNumber ? { invoice_number: invoiceNumber } : {}),
    lines,
  }
}

/**
 * The save_invoice input for validated form values. `templateId` is the current template of the
 * chosen style; `invoiceId` and `expectedUpdatedAt` are null for a new invoice.
 */
export function toSaveInput(
  values: InvoiceFormValues,
  target: {
    invoiceId: string | null
    expectedUpdatedAt: string | null
    templateId: string
    replaceDraftIds?: string[] | null
  },
): SaveInvoiceInput {
  const who = billTo(values)
  const showQty = values.show_qty
  const showHours = values.show_hours
  return {
    invoiceId: target.invoiceId,
    expectedUpdatedAt: target.expectedUpdatedAt,
    issuedByCompanyId: values.issued_by_company_id ?? '',
    clientId: who.client_id,
    billToCompanyId: who.bill_to_company_id,
    templateId: target.templateId,
    invoiceDate: values.invoice_date ? toIsoDate(values.invoice_date) : '',
    dueDate: values.due_date ? toIsoDate(values.due_date) : null,
    notes: trimmedOrNull(values.notes),
    termsAndConditions: trimmedOrNull(values.terms_and_conditions),
    tip: values.tip ?? 0,
    showQty,
    showHours,
    cleaningJobIds: values.cleaning_job_ids ?? [],
    replaceDraftIds: target.replaceDraftIds ?? null,
    lines: (values.lines ?? []).map((line) => mapLineInput(line, { showQty, showHours })),
  }
}
