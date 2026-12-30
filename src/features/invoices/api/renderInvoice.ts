import { FunctionsHttpError } from '@supabase/supabase-js'
import type { AppSupabaseClient } from '@/shared/supabase'

/** One line of an unsaved invoice, as the form holds it. */
export interface InvoiceLineInput {
  description: string | null
  service_date?: string | null
  customer_name?: string | null
  service_address?: string | null
  quantity: number | null
  hours: number | null
  unit_price: number
}

/** An unsaved invoice for the live preview. Exactly one of client_id and bill_to_company_id is set. */
export interface RenderDraft {
  issued_by_company_id: string
  client_id: string | null
  bill_to_company_id: string | null
  variant: string
  /** `YYYY-MM-DD` */
  invoice_date: string
  due_date: string | null
  notes: string | null
  terms_and_conditions: string | null
  tip?: number
  show_qty: boolean
  show_hours: boolean
  /** An edited draft's number, shown in place of the draft's empty number; display only. */
  invoice_number?: string
  lines: InvoiceLineInput[]
}

/** What render-invoice takes: a saved invoice by id, or a draft for the preview (0022). */
export type RenderBody = { invoice_id: string } | { draft: RenderDraft }

/** The message of a failed call: the function's `{ error }` text when it sent one. */
async function failureMessage(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body: unknown = await (error.context as Response).json().catch(() => null)
    if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
      return body.error
    }
  }
  return error instanceof Error ? error.message : 'The invoice could not be rendered'
}

/**
 * Calls the render-invoice edge function and returns the invoice as one HTML page, filled from
 * the database (the browser never computes money). Throws with the function's message, for
 * example "The issuing company has no GST rate set".
 */
export async function renderInvoice(client: AppSupabaseClient, body: RenderBody): Promise<string> {
  const result = await client.functions.invoke<{ html: string }>('render-invoice', { body })
  if (result.error) throw new Error(await failureMessage(result.error as unknown))
  const html: unknown = result.data?.html
  if (typeof html !== 'string') throw new Error('The invoice could not be rendered')
  return html
}
