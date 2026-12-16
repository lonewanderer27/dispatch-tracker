import { Create } from '@refinedev/antd'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { InvoiceForm } from '@/features/invoices/components/InvoiceForm'
import { invoicePrefillValues } from '@/features/invoices/utils/invoicePrefill'
import { parseInvoicePrefill } from '@/shared/invoice-prefill/invoicePrefill'

/**
 * A new invoice. The form has its own Save as draft and Save buttons, so the page has none.
 * A link may carry prefill values (a Done cleaning job's Invoice action): the billed client, the
 * issuing company and one line, read from the URL once so a rerender never resets typing.
 */
export function InvoiceCreate() {
  const [params] = useSearchParams()
  const [prefill] = useState(() => parseInvoicePrefill(params))
  const [initialValues] = useState(() => invoicePrefillValues(prefill))
  return (
    <Create title="Create invoice" footerButtons={() => null}>
      <InvoiceForm
        invoiceId={null}
        expectedUpdatedAt={null}
        initialValues={initialValues}
        replaceDraftIds={prefill.replaceDraftIds ?? null}
        replaceDraftNumbers={prefill.replaceDraftNumbers ?? null}
      />
    </Create>
  )
}
