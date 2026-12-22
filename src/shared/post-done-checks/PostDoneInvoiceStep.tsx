import { FileTextOutlined } from '@ant-design/icons'
import { Button, Flex, Space, Typography } from 'antd'
import { Link } from 'react-router'
import { ExistingInvoicesNotice } from '@/shared/invoice-check/ExistingInvoicesNotice'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'

export interface PostDoneInvoiceStepProps {
  existingInvoices: ExistingJobInvoice[]
  hasNextStep: boolean
  onGenerate: () => void
  onSkip: () => void
  onDismiss: () => void
}

/**
 * Step 1 of the post-Done checks modal: asks whether to generate an invoice for the completed
 * cleaning job (or replace an existing draft invoice when one already exists).
 */
export function PostDoneInvoiceStep({
  existingInvoices,
  hasNextStep,
  onGenerate,
  onSkip,
  onDismiss,
}: PostDoneInvoiceStepProps) {
  const hasDrafts = existingInvoices.length > 0
  const singleDraft = existingInvoices.length === 1 ? existingInvoices[0] : undefined
  const generateLabel = hasDrafts
    ? existingInvoices.length === 1
      ? 'Void draft & generate invoice'
      : 'Void drafts & generate invoice'
    : hasNextStep
      ? 'Yes, generate invoice'
      : 'Generate invoice'

  return (
    <Flex vertical gap={12}>
      {hasDrafts ? (
        <ExistingInvoicesNotice invoices={existingInvoices} checkedJobCount={1} />
      ) : null}

      <Typography.Text>
        {hasDrafts
          ? 'Do you want to void the existing draft and generate a new invoice for this cleaning job?'
          : 'Do you want to generate an invoice for this cleaning job?'}
      </Typography.Text>

      {hasNextStep ? (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Choosing yes will open the new invoice form right after the next step.
        </Typography.Text>
      ) : null}

      <Flex justify="space-between" align="center" wrap gap={8} style={{ marginTop: 4 }}>
        <Button onClick={onDismiss}>Dismiss</Button>
        <Space wrap>
          {singleDraft ? (
            <Link to={`/invoices/edit/${singleDraft.id}`} target="_blank" rel="noopener noreferrer">
              <Button>Edit existing draft</Button>
            </Link>
          ) : null}
          {hasNextStep ? <Button onClick={onSkip}>Skip</Button> : null}
          <Button type="primary" icon={<FileTextOutlined />} onClick={onGenerate}>
            {generateLabel}
          </Button>
        </Space>
      </Flex>
    </Flex>
  )
}
