import { FileTextOutlined } from '@ant-design/icons'
import { EditButton, Show } from '@refinedev/antd'
import { useCan, useOne } from '@refinedev/core'
import { Button, Descriptions, Flex, Space, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { JobFeedbackSection } from '@/features/cleaning-jobs/components/JobFeedbackSection'
import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'
import { contactSummary } from '@/features/cleaning-jobs/utils/createJobForm'
import type { EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'
import { invoiceCreateUrl } from '@/features/cleaning-jobs/utils/invoiceCreateUrl'
import { SHOW_JOB_SELECT } from '@/features/cleaning-jobs/utils/showJobQuery'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { ExistingInvoicesModal } from '@/shared/invoice-check/ExistingInvoicesModal'
import {
  fetchInvoicesForCleaningJobs,
  type ExistingJobInvoice,
} from '@/shared/invoice-check/fetchInvoicesForCleaningJobs'
import { formatCad } from '@/shared/invoice-check/invoiceFormat'
import { DRAFT_STATUS_ID, invoiceStatus } from '@/shared/invoice-check/invoiceStatus'
import { useInvoiceCreationCheck } from '@/shared/invoice-check/useInvoiceCreationCheck'
import { buildInvoiceJobLabels } from '@/shared/invoice-prefill/invoicePrefill'
import { useJobInvoicePrefillOptions } from '@/shared/invoice-prefill/useJobInvoicePrefillOptions'
import { AddressLink } from '@/shared/maps/AddressLink'
import { supabase } from '@/shared/supabase'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

const CAD = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })

/** A cleaning job as loaded for the show screen (see SHOW_JOB_SELECT). */
type ShowJobRow = Omit<EditJobRow, 'cleaning_job_cleaning_types'> & {
  contacts: {
    first_name: string
    last_name: string | null
    contact_no: string | null
    messenger_link: string | null
    whatsapp: string | null
  } | null
  cleaning_statuses: { name: string; color_motif: string } | null
  cleaning_job_cleaning_types: {
    cleaning_types: { name: string; color_motif: string } | null
  }[]
}

/** The cleaner's name as the database stores it: "first middle last", skipping missing parts. */
function cleanerFullName(cleaner: {
  first_name: string
  middle_name: string | null
  last_name: string
}) {
  return [cleaner.first_name, cleaner.middle_name, cleaner.last_name].filter(Boolean).join(' ')
}

/** A text value, or a dash when it is missing or blank. */
function orDash(value: string | null | undefined): string {
  const text = value?.trim() ?? ''
  return text === '' ? '-' : text
}

/**
 * Every field of one job, read-only, in three groups (when and what, client, job details), with its
 * notes in full and its feedback. Edit is in the header.
 */
export function CleaningJobShow() {
  const { id } = useParams()
  const { timeZone } = usePreferredTimeZone()
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  const invoiceCheck = useInvoiceCreationCheck()
  const jobPrefillOptions = useJobInvoicePrefillOptions()
  const { result: job, query } = useOne<ShowJobRow>({
    resource: 'cleaning_jobs',
    id,
    meta: { select: SHOW_JOB_SELECT },
    queryOptions: { enabled: id !== undefined },
  })
  const address = useCompleteAddress(job?.property_id)
  const [linkedInvoices, setLinkedInvoices] = useState<ExistingJobInvoice[]>([])

  useEffect(() => {
    if (!id) return
    let cancelled = false
    void fetchInvoicesForCleaningJobs(supabase, [id])
      .then((rows) => {
        if (!cancelled) setLinkedInvoices(rows)
      })
      .catch(() => {
        if (!cancelled) setLinkedInvoices([])
      })
    return () => {
      cancelled = true
    }
  }, [id])

  const visibleInvoices = id ? linkedInvoices : []
  const lockedInvoice = visibleInvoices.find((inv) => inv.status_id !== DRAFT_STATUS_ID)
  const canInvoice =
    job?.cleaning_statuses?.name === 'Done' &&
    canCreateInvoice?.can === true &&
    Boolean(job.clients?.company_id)

  return (
    <Show
      resource="cleaning_jobs"
      recordItemId={id}
      canDelete={false}
      isLoading={query.isLoading}
      headerButtons={
        lockedInvoice ? (
          <Link to={`/invoices/show/${lockedInvoice.id}`}>
            <Button type="primary" icon={<FileTextOutlined />}>
              View invoice
            </Button>
          </Link>
        ) : canInvoice && job.clients ? (
          <Button
            type="primary"
            icon={<FileTextOutlined />}
            loading={invoiceCheck.isChecking}
            onClick={() => {
              if (!job.clients) return
              void invoiceCheck.checkAndProceed({
                cleaningJobIds: [job.id],
                createUrl: invoiceCreateUrl(
                  {
                    id: job.id,
                    company_id: job.clients.company_id,
                    client_id: job.client_id,
                    client_name: job.clients.name,
                    address: address.data ?? null,
                    schedule: job.schedule,
                    description: job.description ?? '',
                    rate: job.rate,
                    cleaning_types: job.cleaning_job_cleaning_types.flatMap((row) =>
                      row.cleaning_types ? [row.cleaning_types] : [],
                    ),
                  },
                  { ...jobPrefillOptions, timeZone },
                ),
                jobLabels: buildInvoiceJobLabels(
                  [
                    {
                      id: job.id,
                      schedule: job.schedule,
                      rate: job.rate,
                      client_name: job.clients.name,
                    },
                  ],
                  timeZone,
                ),
              })
            }}
          >
            Create invoice
          </Button>
        ) : (
          <EditButton resource="cleaning_jobs" recordItemId={id} />
        )
      }
    >
      <Typography.Title level={5}>When and what</Typography.Title>
      <Descriptions bordered column={1} size="small">
        <Descriptions.Item label="Date and time">
          {job ? formatSchedule(job.schedule, timeZone) : '-'}
        </Descriptions.Item>
        <Descriptions.Item label="Status">
          {job?.cleaning_statuses ? (
            <ColorMotifTag motif={job.cleaning_statuses.color_motif}>
              {job.cleaning_statuses.name}
            </ColorMotifTag>
          ) : (
            '-'
          )}
        </Descriptions.Item>
        <Descriptions.Item label="Cleaning types">
          <Space wrap>
            {(job?.cleaning_job_cleaning_types ?? []).map((row, index) =>
              row.cleaning_types ? (
                <ColorMotifTag key={index} motif={row.cleaning_types.color_motif}>
                  {row.cleaning_types.name}
                </ColorMotifTag>
              ) : null,
            )}
          </Space>
        </Descriptions.Item>
      </Descriptions>

      <Typography.Title level={5} style={{ marginTop: 24 }}>
        Client
      </Typography.Title>
      <Descriptions bordered column={1} size="small">
        <Descriptions.Item label="Company">
          {job?.clients?.companies?.name ?? '-'}
        </Descriptions.Item>
        <Descriptions.Item label="Client">{job?.clients?.name ?? '-'}</Descriptions.Item>
        <Descriptions.Item label="Contact">
          {job?.contacts ? contactSummary(job.contacts) : '-'}
        </Descriptions.Item>
        <Descriptions.Item label="Messenger">
          {orDash(job?.contacts?.messenger_link)}
        </Descriptions.Item>
        <Descriptions.Item label="WhatsApp">{orDash(job?.contacts?.whatsapp)}</Descriptions.Item>
      </Descriptions>

      <Typography.Title level={5} style={{ marginTop: 24 }}>
        Job details
      </Typography.Title>
      <Descriptions bordered column={1} size="small">
        <Descriptions.Item label="Property address">
          <AddressLink address={address.data} />
        </Descriptions.Item>
        <Descriptions.Item label="Pets">
          <span style={{ whiteSpace: 'pre-wrap' }}>{job?.pets ?? '-'}</span>
        </Descriptions.Item>
        <Descriptions.Item label="Cleaners">
          {job && job.cleaning_job_assignments.length > 0
            ? job.cleaning_job_assignments
                .map((row) => (row.cleaners ? cleanerFullName(row.cleaners) : ''))
                .filter(Boolean)
                .join(', ')
            : 'Unassigned'}
        </Descriptions.Item>
        <Descriptions.Item label="Rate">{job ? CAD.format(job.rate) : '-'}</Descriptions.Item>
        <Descriptions.Item label="Est. hours">{job?.est_hours ?? '-'}</Descriptions.Item>
        <Descriptions.Item label="Invoices">
          {visibleInvoices.length === 0 ? (
            '-'
          ) : (
            <Flex vertical gap={4} align="start">
              {visibleInvoices.map((inv) => (
                <Link key={inv.id} to={`/invoices/show/${inv.id}`}>
                  <Space size={6}>
                    <span>{`${inv.invoice_number} (${formatCad(inv.total)})`}</span>
                    <ColorMotifTag motif={invoiceStatus(inv.status_id)?.motif}>
                      {inv.status_name}
                    </ColorMotifTag>
                  </Space>
                </Link>
              ))}
            </Flex>
          )}
        </Descriptions.Item>
      </Descriptions>

      <Typography.Title level={5} style={{ marginTop: 24 }}>
        Notes
      </Typography.Title>
      <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>
        {job?.description ?? '-'}
      </Typography.Paragraph>

      <JobFeedbackSection jobId={id} clientName={job?.clients?.name ?? ''} timeZone={timeZone} />
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
    </Show>
  )
}
