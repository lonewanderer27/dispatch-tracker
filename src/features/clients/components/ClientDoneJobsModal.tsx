import { Alert, Button, Flex, Modal, Space, Table, Tag, Tooltip, type TableColumnsType } from 'antd'
import { useState } from 'react'
import { Link } from 'react-router'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import { DRAFT_STATUS_ID, invoiceStatus } from '@/shared/invoice-check/invoiceStatus'
import {
  jobInvoiceLineDescription,
  type InvoiceJobPrefillSource,
} from '@/shared/invoice-prefill/invoicePrefill'
import { formatSchedule } from '@/shared/time-zone/timeZone'

export interface ClientDoneJobsModalProps {
  open: boolean
  clientName: string
  jobs: InvoiceJobPrefillSource[]
  existingInvoices: ExistingJobInvoice[]
  timeZone: string
  onClose: () => void
  onCreateBlank: () => void
  onCreateForJobs: (selectedJobs: InvoiceJobPrefillSource[]) => void
}

function invoicesByJobMap(
  invoices: readonly ExistingJobInvoice[],
): Map<string, ExistingJobInvoice[]> {
  const map = new Map<string, ExistingJobInvoice[]>()
  for (const invoice of invoices) {
    for (const jobId of invoice.cleaning_job_ids) {
      const list = map.get(jobId) ?? []
      list.push(invoice)
      map.set(jobId, list)
    }
  }
  return map
}

/**
 * Lets the user pick which Done cleaning jobs of a client to include in a new invoice,
 * pre-selecting uninvoiced jobs and disabling jobs already on Sent/Paid invoices.
 */
export function ClientDoneJobsModal({
  open,
  clientName,
  jobs,
  existingInvoices,
  timeZone,
  onClose,
  onCreateBlank,
  onCreateForJobs,
}: ClientDoneJobsModalProps) {
  const byJob = invoicesByJobMap(existingInvoices)

  const isLocked = (jobId: string) =>
    (byJob.get(jobId) ?? []).some((inv) => inv.status_id !== DRAFT_STATUS_ID)

  const [selectionOverride, setSelectionOverride] = useState<{
    jobs: InvoiceJobPrefillSource[]
    ids: string[]
  } | null>(null)
  const defaultSelectedIds = jobs
    .filter((job) => (byJob.get(job.id) ?? []).length === 0)
    .map((job) => job.id)
  const selectedIds = selectionOverride?.jobs === jobs ? selectionOverride.ids : defaultSelectedIds

  const selectedJobs = jobs.filter((job) => selectedIds.includes(job.id))
  const selectedTotal = selectedJobs.reduce((sum, job) => sum + job.total_rate, 0)
  const allLocked = jobs.length > 0 && jobs.every((job) => isLocked(job.id))

  const columns: TableColumnsType<InvoiceJobPrefillSource> = [
    {
      key: 'schedule',
      title: 'Date',
      render: (_, job) => (job.schedule ? formatSchedule(job.schedule, timeZone) : '-'),
    },
    {
      key: 'description',
      title: 'Work',
      render: (_, job) => jobInvoiceLineDescription(job) || '-',
    },
    {
      key: 'total_rate',
      title: 'Total rate',
      align: 'right',
      render: (_, job) => formatCad(job.total_rate),
    },
    {
      key: 'invoice',
      title: 'Invoice',
      render: (_, job) => {
        const linked = byJob.get(job.id) ?? []
        if (linked.length === 0) return <Tag>Uninvoiced</Tag>
        return (
          <Flex vertical gap={4}>
            {linked.map((inv) => (
              <Link
                key={inv.id}
                to={`/invoices/show/${inv.id}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ColorMotifTag motif={invoiceStatus(inv.status_id)?.motif}>
                  {`${inv.invoice_number} (${inv.status_name})`}
                </ColorMotifTag>
              </Link>
            ))}
          </Flex>
        )
      },
    },
  ]

  return (
    <Modal
      open={open}
      width={780}
      title={`Done jobs for ${clientName}`}
      onCancel={onClose}
      footer={
        <Space wrap>
          <Button onClick={onClose}>Cancel</Button>
          <Button onClick={onCreateBlank}>Create blank invoice</Button>
          <Button
            type="primary"
            disabled={selectedJobs.length === 0}
            onClick={() => {
              onCreateForJobs(selectedJobs)
            }}
          >
            {`Create invoice (${String(selectedJobs.length)} selected · ${formatCad(selectedTotal)})`}
          </Button>
        </Space>
      }
    >
      {allLocked ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="All Done jobs for this client are already on a sent or paid invoice."
          description="You can view the existing invoices below or create a blank invoice."
        />
      ) : null}
      <Table<InvoiceJobPrefillSource>
        size="small"
        rowKey="id"
        pagination={false}
        scroll={{ x: 'max-content', y: 360 }}
        dataSource={jobs}
        columns={columns}
        rowSelection={{
          selectedRowKeys: selectedIds,
          getCheckboxProps: (record) => ({
            disabled: isLocked(record.id),
            'aria-label': `Select job ${record.schedule ?? record.id}`,
          }),
          renderCell: (_checked, record, _index, originNode) =>
            isLocked(record.id) ? (
              <Tooltip title="Already on a sent or paid invoice">{originNode}</Tooltip>
            ) : (
              originNode
            ),
          onChange: (keys) => {
            setSelectionOverride({ jobs, ids: keys.map(String) })
          },
        }}
      />
    </Modal>
  )
}
