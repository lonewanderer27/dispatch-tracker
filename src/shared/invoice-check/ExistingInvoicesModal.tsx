import { Alert, Button, Flex, Modal, Space, Table, Typography, type TableColumnsType } from 'antd'
import { Link } from 'react-router'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { formatCad, formatInvoiceDate } from '@/shared/invoice-check/invoiceFormat'
import {
  DRAFT_STATUS_ID,
  invoiceStatus,
  PAID_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'

export interface ExistingInvoicesModalProps {
  /** Non-empty list opens the modal; null or empty keeps it closed. */
  invoices: ExistingJobInvoice[] | null
  /** Optional map from cleaning job id to display label when checking multiple jobs. */
  jobLabels?: Record<string, string>
  /** Total number of cleaning jobs checked (clarifies single vs multi-job copy). */
  checkedJobCount?: number
  /** Number of checked jobs that are not on any Sent/Paid invoice. */
  remainingJobCount?: number
  onClose: () => void
  /**
   * Callback to continue creating a single new invoice and void the matching Draft invoice(s).
   * Ignored when any matched invoice is already Sent or Paid.
   */
  onProceedAnyway?: () => void
  /**
   * Callback when Sent/Paid invoices match some jobs in a multi-job selection, allowing the user
   * to exclude those already-invoiced jobs and continue with the remaining ones.
   */
  onExcludeSentAndProceed?: () => void
}

/**
 * Lists existing invoices that already reference one or more checked cleaning jobs:
 * - When all matches are Drafts: warns that continuing creates a single new invoice and voids
 *   the existing draft invoice(s) when saved (and warns if any draft also covers other jobs).
 * - When any match is already Sent or Paid: blocks creation unless the user excludes those jobs
 *   (when uninvoiced/Draft jobs remain) or voids the sent invoice first.
 */
export function ExistingInvoicesModal({
  invoices,
  jobLabels,
  checkedJobCount,
  remainingJobCount = 0,
  onClose,
  onProceedAnyway,
  onExcludeSentAndProceed,
}: ExistingInvoicesModalProps) {
  const rows = invoices ?? []
  const open = rows.length > 0
  const hasMultipleJobs =
    (checkedJobCount ?? 0) > 1 ||
    jobLabels !== undefined ||
    rows.some((row) => row.cleaning_job_ids.length > 1)
  const hasNonDraft = rows.some((row) => row.status_id !== DRAFT_STATUS_ID)
  const hasPaid = rows.some((row) => row.status_id === PAID_STATUS_ID)
  const canVoidDrafts = !hasNonDraft && onProceedAnyway !== undefined
  const canExcludeSent =
    hasNonDraft && remainingJobCount > 0 && onExcludeSentAndProceed !== undefined
  const singleDraft = !hasNonDraft && rows.length === 1 ? rows[0] : undefined
  const hasOtherDraftJobs =
    !hasNonDraft && rows.some((row) => row.total_job_count > row.cleaning_job_ids.length)

  const columns: TableColumnsType<ExistingJobInvoice> = [
    {
      key: 'number',
      title: 'Invoice #',
      render: (_, record) => (
        <Link to={`/invoices/show/${record.id}`} target="_blank" rel="noopener noreferrer">
          {record.invoice_number}
        </Link>
      ),
    },
    {
      key: 'date',
      title: 'Date',
      render: (_, record) => formatInvoiceDate(record.invoice_date),
    },
    {
      key: 'billTo',
      title: 'Bill to',
      dataIndex: 'bill_to_name',
    },
    ...(jobLabels
      ? [
          {
            key: 'jobs',
            title: 'Cleaning jobs',
            render: (_: unknown, record: ExistingJobInvoice) => {
              const outsideCount = Math.max(
                0,
                record.total_job_count - record.cleaning_job_ids.length,
              )
              return (
                <Flex vertical gap={2}>
                  {record.cleaning_job_ids.map((id) => (
                    <span key={id}>{jobLabels[id] ?? id}</span>
                  ))}
                  {record.status_id === DRAFT_STATUS_ID && outsideCount > 0 ? (
                    <Typography.Text type="warning" style={{ fontSize: 12 }}>
                      + {outsideCount} other {outsideCount === 1 ? 'job' : 'jobs'} on this draft
                    </Typography.Text>
                  ) : null}
                </Flex>
              )
            },
          },
        ]
      : []),
    {
      key: 'status',
      title: 'Status',
      render: (_, record) => (
        <ColorMotifTag motif={invoiceStatus(record.status_id)?.motif}>
          {record.status_name}
        </ColorMotifTag>
      ),
    },
    {
      key: 'total',
      title: 'Total',
      align: 'right',
      render: (_, record) => formatCad(record.total),
    },
    {
      key: 'action',
      title: 'Action',
      render: (_, record) => (
        <Link to={`/invoices/show/${record.id}`} target="_blank" rel="noopener noreferrer">
          View
        </Link>
      ),
    },
  ]

  const proceedLabel = rows.length === 1 ? 'Void draft & continue' : 'Void drafts & continue'

  return (
    <Modal
      open={open}
      width={800}
      title={rows.length === 1 ? 'Existing invoice found' : 'Existing invoices found'}
      onCancel={onClose}
      footer={
        <Space wrap>
          <Button onClick={onClose}>Close</Button>
          {singleDraft ? (
            <Link to={`/invoices/edit/${singleDraft.id}`} target="_blank" rel="noopener noreferrer">
              <Button>Edit existing draft</Button>
            </Link>
          ) : null}
          {canExcludeSent ? (
            <Button type="primary" onClick={onExcludeSentAndProceed}>
              {`Exclude Sent/Paid jobs & continue (${String(remainingJobCount)} remaining)`}
            </Button>
          ) : null}
          {canVoidDrafts ? (
            <Button type="primary" onClick={onProceedAnyway}>
              {proceedLabel}
            </Button>
          ) : null}
        </Space>
      }
    >
      {hasNonDraft ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            hasPaid
              ? 'Cannot create invoice: an existing invoice has already been sent or paid'
              : 'Cannot create invoice: an existing invoice has already been sent'
          }
          description={
            canExcludeSent
              ? `Some selected cleaning jobs already belong to a sent or paid invoice. You can exclude them and continue with the remaining ${String(remainingJobCount)} job(s), or void the existing invoice first.`
              : hasMultipleJobs
                ? 'All selected cleaning jobs already belong to a sent or paid invoice. Void the existing invoice first if you need to re-invoice them.'
                : 'This cleaning job already belongs to a sent or paid invoice. An invoice cannot be created unless you void the existing invoice first.'
          }
        />
      ) : (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            hasMultipleJobs
              ? 'Existing draft invoice(s) found for the selected cleaning jobs'
              : 'An existing draft invoice was found for this cleaning job'
          }
          description={
            <>
              {hasMultipleJobs
                ? 'Continuing will create a single invoice covering all selected cleaning jobs and will void the existing draft invoice(s) listed below once saved.'
                : 'Continuing will create a new invoice and will void the existing draft invoice(s) listed below once saved.'}
              {hasOtherDraftJobs ? (
                <>
                  {' '}
                  <strong>
                    At least one draft also includes cleaning jobs outside your current selection,
                    which will become uninvoiced if voided.
                  </strong>
                </>
              ) : null}
            </>
          }
        />
      )}
      <Table<ExistingJobInvoice>
        size="small"
        rowKey="id"
        pagination={false}
        scroll={{ x: 'max-content' }}
        dataSource={rows}
        columns={columns}
      />
    </Modal>
  )
}
