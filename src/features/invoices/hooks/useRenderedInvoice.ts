import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query'
import { renderInvoice, type RenderBody } from '@/features/invoices/api/renderInvoice'
import { invoiceKeys } from '@/features/invoices/utils/invoiceKeys'
import { supabase } from '@/shared/supabase'

/**
 * The invoice as HTML from render-invoice: a saved one (`{ invoice_id }`) or the live preview of a
 * draft (`{ draft }`). Nothing is asked while `body` is null. The last page stays on screen while
 * the next one loads, and a refusal is not retried (its message is shown instead).
 */
export function useRenderedInvoice(body: RenderBody | null) {
  return useQuery({
    queryKey: invoiceKeys.render(body),
    queryFn: body ? () => renderInvoice(supabase, body) : skipToken,
    placeholderData: keepPreviousData,
    retry: false,
  })
}
