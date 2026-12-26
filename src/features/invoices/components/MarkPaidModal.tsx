import {
  Alert,
  App,
  Button,
  DatePicker,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Segmented,
  Select,
  Space,
  Typography,
  theme,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useState } from 'react'
import { markInvoicePaid } from '@/features/invoices/api/markInvoicePaid'
import { recordInvoicePayment } from '@/features/invoices/api/recordInvoicePayment'
import { useInvoice } from '@/features/invoices/hooks/useInvoice'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import { useInvoicePayments } from '@/features/invoices/hooks/useInvoicePayments'
import { formatCad, isAfterToday, toIsoDate } from '@/features/invoices/utils/invoiceFormat'
import {
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  type InvoiceRef,
} from '@/features/invoices/utils/invoiceStatus'
import { errorMessage, isConflict } from '@/features/invoices/utils/rpcError'

const PAYMENT_METHODS = ['Bank transfer', 'Cheque', 'Cash', 'Card', 'Other'].map((method) => ({
  value: method,
  label: method,
}))

const QUICK_PERCENTS = [25, 50, 75] as const

type PaymentMode = 'full' | 'partial'

interface Values {
  amount?: number | null
  paid_on: Dayjs
  method?: string
  reference?: string
  note?: string
}

interface Props {
  invoice: InvoiceRef
  onClose: () => void
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Records either full settlement or a partial payment against a Sent invoice. Shows the invoice
 * total, paid so far, and remaining balance so the user sees exact impact before submitting.
 * Mounted only while open.
 */
export function MarkPaidModal({ invoice, onClose }: Props) {
  const { message } = App.useApp()
  const { token } = theme.useToken()
  const [form] = Form.useForm<Values>()
  const [mode, setMode] = useState<PaymentMode>('full')
  const needsPaymentsFallback = invoice.paid_amount === undefined
  const { data: payments } = useInvoicePayments(needsPaymentsFallback ? invoice.id : undefined)
  const { data: detail } = useInvoice(invoice.total === undefined ? invoice.id : undefined)

  const markPaid = useInvoiceMutation(markInvoicePaid)
  const recordPartial = useInvoiceMutation(recordInvoicePayment)
  const isPending = markPaid.isPending || recordPartial.isPending

  const invoiceTotal = invoice.total ?? detail?.total ?? 0
  const paidSoFar =
    invoice.paid_amount !== undefined
      ? roundCents(invoice.paid_amount)
      : payments
        ? roundCents(payments.reduce((sum, item) => sum + item.amount, 0))
        : roundCents(detail?.paid_amount ?? 0)
  const remainingBalance = Math.max(0, roundCents(invoiceTotal - paidSoFar))
  const paidPercent =
    invoiceTotal > 0 ? Math.min(100, Math.round((paidSoFar / invoiceTotal) * 100)) : 0
  const isPayable =
    invoice.status_id === SENT_STATUS_ID || invoice.status_id === PARTIALLY_PAID_STATUS_ID
  const isAlreadySettled = !isPayable || (invoiceTotal > 0 && remainingBalance <= 0)
  const canPartial = !isAlreadySettled && remainingBalance > 0

  const enteredAmount = Form.useWatch('amount', form)
  const parsedAmount =
    typeof enteredAmount === 'number' && Number.isFinite(enteredAmount)
      ? roundCents(enteredAmount)
      : null

  const onModeChange = (next: PaymentMode) => {
    setMode(next)
    if (next === 'full') form.setFieldValue('amount', undefined)
  }

  const onFinish = async (values: Values) => {
    if (isAlreadySettled) return
    const paidOn = toIsoDate(values.paid_on)
    const method = values.method ?? null
    const reference = values.reference?.trim() ? values.reference.trim() : null
    const note = values.note?.trim() ? values.note.trim() : null

    try {
      if (mode === 'full') {
        await markPaid.mutateAsync({
          invoiceId: invoice.id,
          expectedStatusId: invoice.status_id,
          paidOn,
          method,
          reference,
          note,
        })
        void message.success(`Invoice ${invoice.invoice_number} marked paid`)
      } else {
        const amount = roundCents(values.amount ?? 0)
        await recordPartial.mutateAsync({
          invoiceId: invoice.id,
          expectedStatusId: invoice.status_id,
          amount,
          paidOn,
          method,
          reference,
          note,
        })
        if (invoiceTotal > 0 && paidSoFar + amount >= invoiceTotal) {
          void message.success(`Invoice ${invoice.invoice_number} marked paid`)
        } else {
          void message.success(
            `Recorded ${formatCad(amount)} payment for ${invoice.invoice_number}`,
          )
        }
      }
      onClose()
    } catch (error) {
      void message.error(errorMessage(error, 'Could not record payment'))
      if (isConflict(error)) onClose()
    }
  }

  const partialImpactMessage = () => {
    if (parsedAmount === null || parsedAmount <= 0 || parsedAmount > remainingBalance) return null
    const nextPaid = roundCents(paidSoFar + parsedAmount)
    const nextRemaining = Math.max(0, roundCents(invoiceTotal - nextPaid))
    if (nextRemaining === 0) {
      return 'Covers the remaining balance — this invoice will be marked Paid.'
    }
    const nextPercent =
      invoiceTotal > 0 ? Math.max(1, Math.min(99, Math.round((nextPaid / invoiceTotal) * 100))) : 0
    return `${String(nextPercent)}% paid of total · ${formatCad(nextRemaining)} remaining (invoice status: Partially Paid)`
  }

  const impact = partialImpactMessage()

  return (
    <Modal
      open
      title={`Record payment — ${invoice.invoice_number}`}
      okText={mode === 'full' ? 'Mark as fully paid' : 'Record partial payment'}
      okButtonProps={{ disabled: isAlreadySettled }}
      confirmLoading={isPending}
      onOk={() => {
        form.submit()
      }}
      onCancel={onClose}
    >
      <div
        style={{
          padding: '12px 14px',
          marginBottom: 16,
          borderRadius: token.borderRadiusLG,
          backgroundColor: token.colorFillAlter,
          border: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <Flex justify="space-between" align="center" wrap gap={12}>
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
              Invoice total
            </Typography.Text>
            <Typography.Text strong>{formatCad(invoiceTotal)}</Typography.Text>
          </div>
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
              Paid so far
            </Typography.Text>
            <Typography.Text>{formatCad(paidSoFar)}</Typography.Text>
          </div>
          <div style={{ textAlign: 'right' }}>
            <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
              Remaining balance
            </Typography.Text>
            <Typography.Text strong style={{ fontSize: 15 }}>
              {formatCad(remainingBalance)}
            </Typography.Text>
          </div>
        </Flex>
        {paidSoFar > 0 ? (
          <Progress
            percent={paidPercent}
            size="small"
            showInfo={false}
            style={{ marginTop: 8, marginBottom: 0 }}
          />
        ) : null}
      </div>

      <Segmented<PaymentMode>
        block
        aria-label="Payment type"
        value={mode}
        onChange={onModeChange}
        style={{ marginBottom: 16 }}
        options={[
          { label: 'Mark as fully paid', value: 'full', disabled: isAlreadySettled },
          { label: 'Partial payment', value: 'partial', disabled: !canPartial },
        ]}
      />

      {isAlreadySettled ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="This invoice is already fully paid and cannot receive additional payments."
        />
      ) : mode === 'full' ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            remainingBalance > 0
              ? `Records the full remaining balance of ${formatCad(remainingBalance)} and marks this invoice Paid.`
              : 'Marks this $0.00 invoice Paid.'
          }
        />
      ) : null}

      <Form<Values>
        form={form}
        layout="vertical"
        initialValues={{ paid_on: dayjs() }}
        onFinish={(values) => void onFinish(values)}
      >
        {mode === 'partial' ? (
          <Form.Item
            name="amount"
            label="Payment amount (CAD)"
            extra={
              <Flex vertical gap={6} style={{ marginTop: 6 }}>
                <Space size={6} wrap>
                  {QUICK_PERCENTS.map((pct) => {
                    const quickAmount = roundCents((invoiceTotal * pct) / 100)
                    if (quickAmount <= 0 || quickAmount > remainingBalance) return null
                    return (
                      <Button
                        key={pct}
                        size="small"
                        onClick={() => {
                          form.setFieldValue('amount', quickAmount)
                        }}
                      >
                        {`${String(pct)}% (${formatCad(quickAmount)})`}
                      </Button>
                    )
                  })}
                </Space>
                {impact ? <Typography.Text type="secondary">{impact}</Typography.Text> : null}
              </Flex>
            }
            rules={[
              { required: true, message: 'Enter the payment amount' },
              {
                validator: (_, value: number | null | undefined) => {
                  if (value === null || value === undefined) return Promise.resolve()
                  if (value <= 0)
                    return Promise.reject(new Error('Amount must be greater than $0.00'))
                  if (roundCents(value) > remainingBalance) {
                    return Promise.reject(
                      new Error(
                        `Amount cannot exceed remaining balance (${formatCad(remainingBalance)})`,
                      ),
                    )
                  }
                  return Promise.resolve()
                },
              },
            ]}
          >
            <InputNumber
              min={0.01}
              precision={2}
              step={10}
              prefix="$"
              placeholder={`Up to ${formatCad(remainingBalance)}`}
              style={{ width: '100%' }}
            />
          </Form.Item>
        ) : null}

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
        <Form.Item name="note" label="Note">
          <Input.TextArea
            rows={2}
            placeholder="Optional payment note (e.g. deposit, e-transfer sender)"
            maxLength={500}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}
