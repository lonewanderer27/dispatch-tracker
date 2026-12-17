import { Edit } from '@refinedev/antd'
import { App } from 'antd'
import { useEffect, useMemo } from 'react'
import { Navigate, useParams } from 'react-router'
import { InvoiceForm } from '@/features/invoices/components/InvoiceForm'
import { InvoiceNotFound } from '@/features/invoices/components/InvoiceNotFound'
import { useInvoice } from '@/features/invoices/hooks/useInvoice'
import { DRAFT_STATUS_ID } from '@/features/invoices/utils/invoiceStatus'
import { invoiceToFormValues } from '@/features/invoices/utils/invoiceToFormValues'

/**
 * Edits a draft invoice in the same form as Create, prefilled. Saving sends the updated_at it
 * loaded, so a newer save by someone else is never overwritten (40001). A sent, paid or void
 * invoice cannot be edited: the page goes to its View page with a notice.
 */
export function InvoiceEdit() {
  const { id } = useParams()
  const { message } = App.useApp()
  const { data: invoice, isLoading, error } = useInvoice(id)
  const notDraft = invoice ? invoice.invoice_status_id !== DRAFT_STATUS_ID : false
  const initialValues = useMemo(() => (invoice ? invoiceToFormValues(invoice) : null), [invoice])

  useEffect(() => {
    if (notDraft) void message.info('Only a draft invoice can be edited.')
  }, [notDraft, message])

  if (invoice && notDraft) return <Navigate to={`/invoices/show/${invoice.id}`} replace />
  if (!isLoading && (error || !invoice)) return <InvoiceNotFound error={error} />

  return (
    <Edit
      title={invoice ? `Edit invoice ${invoice.invoice_number}` : 'Edit invoice'}
      isLoading={isLoading}
      canDelete={false}
      headerButtons={() => null}
      footerButtons={() => null}
    >
      {invoice && initialValues ? (
        <InvoiceForm
          key={invoice.id}
          invoiceId={invoice.id}
          invoiceNumber={invoice.invoice_number}
          expectedUpdatedAt={invoice.updated_at}
          initialValues={initialValues}
        />
      ) : null}
    </Edit>
  )
}
