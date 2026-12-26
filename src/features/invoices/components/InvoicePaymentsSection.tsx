import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import { useCan } from '@refinedev/core'
import { App, Button, Card, Empty, Flex, Progress, Table, Typography, theme } from 'antd'
import { useState } from 'react'
import { deleteInvoicePayment } from '@/features/invoices/api/deleteInvoicePayment'
import type { InvoicePayment } from '@/features/invoices/api/fetchInvoicePayments'
import { MarkPaidModal } from '@/features/invoices/components/MarkPaidModal'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import { formatCad, formatInvoiceDate } from '@/features/invoices/utils/invoiceFormat'
import {
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  VOID_STATUS_ID,
} from '@/features/invoices/utils/invoiceStatus'
import { errorMessage } from '@/features/invoices/utils/rpcError'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'

interface Props {
  invoice: {
    id: string
    invoice_number: string
    invoice_status_id: string
    total: number
  }
  payments: InvoicePayment[]
  isLoading: boolean
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Payment history and balance summary for a non-Draft invoice on View Invoice. Lists every
 * recorded payment chronologically, shows progress toward the invoice total, and lets an Admin
 * record another payment (while Sent) or remove an individual payment (while Sent or Paid).
 */
export function InvoicePaymentsSection({ invoice, payments, isLoading }: Props) {
  const { message, modal } = App.useApp()
  const { token } = theme.useToken()
  const { data: access } = useCan({ resource: 'invoices', action: 'edit' })
  const canChange = access?.can === true
  const [recording, setRecording] = useState(false)
  const removePayment = useInvoiceMutation(deleteInvoicePayment)

  const paidTotal = roundCents(payments.reduce((sum, item) => sum + item.amount, 0))
  const remaining = Math.max(0, roundCents(invoice.total - paidTotal))
  const isPaid =
    invoice.invoice_status_id === PAID_STATUS_ID ||
    (invoice.total > 0 && paidTotal >= invoice.total)
  const isPartial = !isPaid && paidTotal > 0 && invoice.total > 0
  const percent = isPaid
    ? 100
    : isPartial
      ? Math.max(1, Math.min(99, Math.round((paidTotal / invoice.total) * 100)))
      : 0

  const statusPill = isPaid ? (
    <ColorMotifTag motif="green">Fully Paid</ColorMotifTag>
  ) : isPartial ? (
    <ColorMotifTag motif="orange">{`${String(percent)}% Downpayment`}</ColorMotifTag>
  ) : (
    <ColorMotifTag motif="blue">Awaiting Payment</ColorMotifTag>
  )

  const confirmRemove = (payment: InvoicePayment) => {
    const remainingPayments = payments.length - 1
    const content =
      invoice.invoice_status_id === PAID_STATUS_ID
        ? remainingPayments > 0
          ? `Removing this payment from ${formatInvoiceDate(payment.paid_on)} will return invoice ${invoice.invoice_number} to Partially Paid.`
          : `Removing this payment from ${formatInvoiceDate(payment.paid_on)} will return invoice ${invoice.invoice_number} to Sent.`
        : invoice.invoice_status_id === PARTIALLY_PAID_STATUS_ID && remainingPayments === 0
          ? `Removing the last payment from ${formatInvoiceDate(payment.paid_on)} will return invoice ${invoice.invoice_number} to Sent.`
          : `This removes the payment recorded on ${formatInvoiceDate(payment.paid_on)}.`
    modal.confirm({
      title: `Remove ${formatCad(payment.amount)} payment?`,
      content,
      okText: 'Remove payment',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await removePayment.mutateAsync({ paymentId: payment.id })
          void message.success('Payment removed')
        } catch (error) {
          void message.error(errorMessage(error, 'Could not remove payment'))
        }
      },
    })
  }

  return (
    <>
      <Card
        size="small"
        style={{ marginTop: 24 }}
        title={
          <Flex align="center" gap={8} wrap>
            <span>Payments</span>
            {statusPill}
          </Flex>
        }
        extra={
          canChange &&
          (invoice.invoice_status_id === SENT_STATUS_ID ||
            invoice.invoice_status_id === PARTIALLY_PAID_STATUS_ID) &&
          remaining > 0 ? (
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={() => {
                setRecording(true)
              }}
            >
              Record payment
            </Button>
          ) : null
        }
      >
        <div
          style={{
            padding: '10px 12px',
            marginBottom: 12,
            borderRadius: token.borderRadius,
            backgroundColor: token.colorFillAlter,
            border: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <Flex justify="space-between" wrap gap={12}>
            <div>
              <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Paid
              </Typography.Text>
              <Typography.Text strong>{formatCad(paidTotal)}</Typography.Text>
            </div>
            <div>
              <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Invoice total
              </Typography.Text>
              <Typography.Text>{formatCad(invoice.total)}</Typography.Text>
            </div>
            <div style={{ textAlign: 'right' }}>
              <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                Remaining
              </Typography.Text>
              <Typography.Text strong>{formatCad(remaining)}</Typography.Text>
            </div>
          </Flex>
          <Progress
            percent={percent}
            size="small"
            showInfo={false}
            status={isPaid ? 'success' : 'active'}
            style={{ marginTop: 8, marginBottom: 0 }}
          />
        </div>

        <Table<InvoicePayment>
          size="small"
          rowKey="id"
          loading={isLoading}
          pagination={false}
          dataSource={payments}
          locale={{
            emptyText: (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No payments recorded yet" />
            ),
          }}
        >
          <Table.Column<InvoicePayment>
            key="paid_on"
            title="Paid on"
            render={(_, record) => formatInvoiceDate(record.paid_on)}
          />
          <Table.Column<InvoicePayment>
            key="payment_method"
            title="Method"
            render={(_, record) => record.payment_method ?? '-'}
          />
          <Table.Column<InvoicePayment>
            key="payment_reference"
            title="Reference"
            render={(_, record) => record.payment_reference ?? '-'}
          />
          <Table.Column<InvoicePayment>
            key="note"
            title="Note"
            render={(_, record) =>
              record.note ? <span style={{ whiteSpace: 'pre-wrap' }}>{record.note}</span> : '-'
            }
          />
          <Table.Column<InvoicePayment>
            key="amount"
            title="Amount"
            align="right"
            render={(_, record) => (
              <Typography.Text strong>{formatCad(record.amount)}</Typography.Text>
            )}
          />
          {canChange && invoice.invoice_status_id !== VOID_STATUS_ID ? (
            <Table.Column<InvoicePayment>
              key="actions"
              title=""
              width={44}
              render={(_, record) => (
                <Button
                  size="small"
                  type="text"
                  danger
                  aria-label={`Remove ${formatCad(record.amount)} payment`}
                  icon={<DeleteOutlined />}
                  onClick={() => {
                    confirmRemove(record)
                  }}
                />
              )}
            />
          ) : null}
        </Table>
      </Card>

      {recording ? (
        <MarkPaidModal
          invoice={{
            id: invoice.id,
            invoice_number: invoice.invoice_number,
            status_id: invoice.invoice_status_id,
            total: invoice.total,
            paid_amount: paidTotal,
          }}
          onClose={() => {
            setRecording(false)
          }}
        />
      ) : null}
    </>
  )
}
