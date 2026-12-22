import { Button, Modal, Space } from 'antd'
import { Link } from 'react-router'
import { ExistingInvoicesNotice } from '@/shared/invoice-check/ExistingInvoicesNotice'
import type { ExistingJobInvoice } from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { DRAFT_STATUS_ID } from '@/shared/invoice-check/invoiceStatus'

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
  const hasNonDraft = rows.some((row) => row.status_id !== DRAFT_STATUS_ID)
  const canVoidDrafts = !hasNonDraft && onProceedAnyway !== undefined
  const canExcludeSent =
    hasNonDraft && remainingJobCount > 0 && onExcludeSentAndProceed !== undefined
  const singleDraft = !hasNonDraft && rows.length === 1 ? rows[0] : undefined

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
      <ExistingInvoicesNotice
        invoices={rows}
        jobLabels={jobLabels}
        checkedJobCount={checkedJobCount}
        remainingJobCount={remainingJobCount}
        canExcludeSent={canExcludeSent}
      />
    </Modal>
  )
}
