import { App, Form, Input, Modal, Typography } from 'antd'
import { voidInvoice } from '@/features/invoices/api/voidInvoice'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import type { InvoiceRef } from '@/features/invoices/utils/invoiceStatus'
import { errorMessage, isConflict } from '@/features/invoices/utils/rpcError'

interface Values {
  reason?: string
}

interface Props {
  invoice: InvoiceRef
  onClose: () => void
}

/**
 * Voids a Draft or Sent invoice, with an optional reason. Voiding is final: the invoice is kept
 * (never deleted) with a VOID status and its number is not reused. Mounted only while it is open.
 */
export function VoidInvoiceModal({ invoice, onClose }: Props) {
  const { message } = App.useApp()
  const [form] = Form.useForm<Values>()
  const { mutateAsync, isPending } = useInvoiceMutation(voidInvoice)

  const onFinish = async (values: Values) => {
    try {
      await mutateAsync({
        invoiceId: invoice.id,
        expectedStatusId: invoice.status_id,
        reason: values.reason?.trim() ? values.reason.trim() : null,
      })
      void message.success(
        `Invoice ${invoice.invoice_number} voided. Turn on "Show voided" in the invoices list to see it.`,
      )
      onClose()
    } catch (error) {
      void message.error(errorMessage(error, 'Could not void the invoice'))
      // The invoice changed since it was loaded: the screen reloads, so this form is stale.
      if (isConflict(error)) onClose()
    }
  }

  return (
    <Modal
      open
      title={`Void ${invoice.invoice_number}?`}
      okText="Void invoice"
      okButtonProps={{ danger: true }}
      confirmLoading={isPending}
      onOk={() => {
        form.submit()
      }}
      onCancel={onClose}
    >
      <Typography.Paragraph>
        Voiding cannot be undone. The invoice is kept with a VOID status, its number is not reused,
        and it is hidden from the list until &quot;Show voided&quot; is on.
      </Typography.Paragraph>
      <Form<Values> form={form} layout="vertical" onFinish={(values) => void onFinish(values)}>
        <Form.Item name="reason" label="Reason">
          <Input.TextArea rows={3} maxLength={500} placeholder="Why it is voided (optional)" />
        </Form.Item>
      </Form>
    </Modal>
  )
}
