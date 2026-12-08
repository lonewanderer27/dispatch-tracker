import { App, DatePicker, Form, Input, Modal, Select } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { markInvoicePaid } from '@/features/invoices/api/markInvoicePaid'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import { isAfterToday, toIsoDate } from '@/features/invoices/utils/invoiceFormat'
import type { InvoiceRef } from '@/features/invoices/utils/invoiceStatus'
import { errorMessage, isConflict } from '@/features/invoices/utils/rpcError'

const PAYMENT_METHODS = ['Bank transfer', 'Cheque', 'Cash', 'Card', 'Other'].map((method) => ({
  value: method,
  label: method,
}))

interface Values {
  paid_on: Dayjs
  method?: string
  reference?: string
}

interface Props {
  invoice: InvoiceRef
  onClose: () => void
}

/**
 * Records the payment of a Sent invoice: the day it was paid (today by default, never in the
 * future), how, and an optional reference. Mounted only while it is open.
 */
export function MarkPaidModal({ invoice, onClose }: Props) {
  const { message } = App.useApp()
  const [form] = Form.useForm<Values>()
  const { mutateAsync, isPending } = useInvoiceMutation(markInvoicePaid)

  const onFinish = async (values: Values) => {
    try {
      await mutateAsync({
        invoiceId: invoice.id,
        expectedStatusId: invoice.status_id,
        paidOn: toIsoDate(values.paid_on),
        method: values.method ?? null,
        reference: values.reference?.trim() ? values.reference.trim() : null,
      })
      void message.success(`Invoice ${invoice.invoice_number} marked paid`)
      onClose()
    } catch (error) {
      void message.error(errorMessage(error, 'Could not mark the invoice paid'))
      // The invoice changed since it was loaded: the screen reloads, so this form is stale.
      if (isConflict(error)) onClose()
    }
  }

  return (
    <Modal
      open
      title={`Mark ${invoice.invoice_number} paid`}
      okText="Mark paid"
      confirmLoading={isPending}
      onOk={() => {
        form.submit()
      }}
      onCancel={onClose}
    >
      <Form<Values>
        form={form}
        layout="vertical"
        initialValues={{ paid_on: dayjs() }}
        onFinish={(values) => void onFinish(values)}
      >
        <Form.Item
          name="paid_on"
          label="Paid on"
          rules={[{ required: true, message: 'Pick the day it was paid' }]}
        >
          <DatePicker allowClear={false} disabledDate={isAfterToday} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="method" label="Method">
          <Select allowClear placeholder="How it was paid" options={PAYMENT_METHODS} />
        </Form.Item>
        <Form.Item name="reference" label="Reference">
          <Input placeholder="Cheque number, transfer reference (optional)" maxLength={200} />
        </Form.Item>
      </Form>
    </Modal>
  )
}
