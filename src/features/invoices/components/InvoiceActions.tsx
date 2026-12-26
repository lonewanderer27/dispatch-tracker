import {
  DollarOutlined,
  EditOutlined,
  EyeOutlined,
  StopOutlined,
  UndoOutlined,
} from '@ant-design/icons'
import { useCan } from '@refinedev/core'
import { App, Button, Space, Tooltip } from 'antd'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { unmarkInvoicePaid } from '@/features/invoices/api/unmarkInvoicePaid'
import { MarkPaidModal } from '@/features/invoices/components/MarkPaidModal'
import { VoidInvoiceModal } from '@/features/invoices/components/VoidInvoiceModal'
import { useInvoiceMutation } from '@/features/invoices/hooks/useInvoiceMutation'
import {
  DRAFT_STATUS_ID,
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
  SENT_STATUS_ID,
  type InvoiceRef,
} from '@/features/invoices/utils/invoiceStatus'
import { errorMessage } from '@/features/invoices/utils/rpcError'

interface Props {
  invoice: InvoiceRef
  /** Buttons with their text (the View page) instead of icon buttons (the list). */
  withLabels?: boolean
  /** Leave out View, on the View page itself. */
  hideView?: boolean
}

/**
 * What can be done with an invoice in its status: Draft View, Edit and Void; Sent View, Mark paid
 * and Void; Paid View and Unmark paid (a paid invoice is unmarked before it can be voided); Void
 * View only. There is no Delete. A User (who may not change invoices) sees View only.
 */
export function InvoiceActions({ invoice, withLabels = false, hideView = false }: Props) {
  const navigate = useNavigate()
  const { message, modal } = App.useApp()
  const { data: access } = useCan({ resource: 'invoices', action: 'edit' })
  const canChange = access?.can === true
  const [markingPaid, setMarkingPaid] = useState(false)
  const [voiding, setVoiding] = useState(false)
  const unmark = useInvoiceMutation(unmarkInvoicePaid)
  const status = invoice.status_id

  const action = (
    label: string,
    icon: ReactNode,
    onClick: () => void,
    extra: { danger?: boolean } = {},
  ) => (
    <Tooltip key={label} title={withLabels ? undefined : label}>
      <Button
        size={withLabels ? 'middle' : 'small'}
        icon={icon}
        aria-label={label}
        danger={extra.danger}
        onClick={onClick}
      >
        {withLabels ? label : null}
      </Button>
    </Tooltip>
  )

  const confirmUnmark = () => {
    modal.confirm({
      title: `Unmark ${invoice.invoice_number} as paid?`,
      content: 'It goes back to Sent and all recorded payments for this invoice will be cleared.',
      okText: 'Unmark paid',
      onOk: async () => {
        try {
          await unmark.mutateAsync({ invoiceId: invoice.id, expectedStatusId: status })
          void message.success(`Invoice ${invoice.invoice_number} is Sent again`)
        } catch (error) {
          void message.error(errorMessage(error, 'Could not unmark the invoice'))
        }
      },
    })
  }

  const buttons: ReactNode[] = []
  if (!hideView) {
    buttons.push(
      action('View', <EyeOutlined />, () => {
        void navigate(`/invoices/show/${invoice.id}`)
      }),
    )
  }
  if (canChange && status === DRAFT_STATUS_ID) {
    buttons.push(
      action('Edit', <EditOutlined />, () => {
        void navigate(`/invoices/edit/${invoice.id}`)
      }),
    )
  }
  if (canChange && (status === SENT_STATUS_ID || status === PARTIALLY_PAID_STATUS_ID)) {
    buttons.push(
      action('Mark paid', <DollarOutlined />, () => {
        setMarkingPaid(true)
      }),
    )
  }
  if (canChange && status === PAID_STATUS_ID) {
    buttons.push(action('Unmark paid', <UndoOutlined />, confirmUnmark))
  }
  if (canChange && (status === DRAFT_STATUS_ID || status === SENT_STATUS_ID)) {
    buttons.push(
      action(
        'Void',
        <StopOutlined />,
        () => {
          setVoiding(true)
        },
        { danger: true },
      ),
    )
  }

  return (
    <>
      <Space size={withLabels ? 8 : 4} wrap>
        {buttons}
      </Space>
      {markingPaid ? (
        <MarkPaidModal
          invoice={invoice}
          onClose={() => {
            setMarkingPaid(false)
          }}
        />
      ) : null}
      {voiding ? (
        <VoidInvoiceModal
          invoice={invoice}
          onClose={() => {
            setVoiding(false)
          }}
        />
      ) : null}
    </>
  )
}
