import { Alert, Flex, Table, Typography, type TableColumnsType } from 'antd'
import { Link } from 'react-router'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { formatCad, formatInvoiceDate } from '@/shared/invoice-check/invoiceFormat'
import {
  DRAFT_STATUS_ID,
  invoiceStatus,
  PAID_STATUS_ID,
  PARTIALLY_PAID_STATUS_ID,
} from '@/shared/invoice-check/invoiceStatus'

export interface ExistingInvoicesNoticeProps {
  /** Non-empty list of existing invoices matching the checked cleaning job(s). */
  invoices: ExistingJobInvoice[]
  /** Optional map from cleaning job id to display label when checking multiple jobs. */
  jobLabels?: Record<string, string>
  /** Total number of cleaning jobs checked (clarifies single vs multi-job copy). */
  checkedJobCount?: number
  /** Number of checked jobs that are not on any Sent/Paid invoice. */
  remainingJobCount?: number
  /** Whether the caller allows excluding Sent/Paid jobs and continuing with remaining jobs. */
  canExcludeSent?: boolean
}

/**
 * Reusable alert and summary table showing existing invoices linked to one or more cleaning
 * jobs. Shared by `ExistingInvoicesModal` and the post-Done invoice step.
 */
export function ExistingInvoicesNotice({
  invoices,
  jobLabels,
  checkedJobCount,
  remainingJobCount = 0,
  canExcludeSent = false,
}: ExistingInvoicesNoticeProps) {
  const hasMultipleJobs =
    (checkedJobCount ?? 0) > 1 ||
    jobLabels !== undefined ||
    invoices.some((row) => row.cleaning_job_ids.length > 1)
  const hasNonDraft = invoices.some((row) => row.status_id !== DRAFT_STATUS_ID)
  const hasPaid = invoices.some(
    (row) => row.status_id === PAID_STATUS_ID || row.status_id === PARTIALLY_PAID_STATUS_ID,
  )
  const hasOtherDraftJobs =
    !hasNonDraft && invoices.some((row) => row.total_job_count > row.cleaning_job_ids.length)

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

  return (
    <>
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
            canExcludeSent && remainingJobCount > 0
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
        dataSource={invoices}
        columns={columns}
      />
    </>
  )
}
