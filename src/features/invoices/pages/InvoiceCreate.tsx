import { Create } from '@refinedev/antd'
import { useState } from 'react'
import { InvoiceForm } from '@/features/invoices/components/InvoiceForm'
import { newInvoiceValues } from '@/features/invoices/utils/invoiceForm'

/** A new invoice. The form has its own Save as draft and Save buttons, so the page has none. */
export function InvoiceCreate() {
  // Made once, so "today" does not change while the page is open.
  const [initialValues] = useState(newInvoiceValues)
  return (
    <Create title="Create invoice" footerButtons={() => null}>
      <InvoiceForm invoiceId={null} expectedUpdatedAt={null} initialValues={initialValues} />
    </Create>
  )
}
