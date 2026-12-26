import { EditOutlined, FileTextOutlined } from '@ant-design/icons'
import { EditButton, Show } from '@refinedev/antd'
import { useCan, useOne } from '@refinedev/core'
import { Button, Card, Col, Descriptions, Flex, Row, Space, Tag, Typography } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { EditJobRecurringModal } from '@/features/cleaning-jobs/components/EditJobRecurringModal'
import { JobFeedbackSection } from '@/features/cleaning-jobs/components/JobFeedbackSection'
import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'
import { contactSummary } from '@/features/cleaning-jobs/utils/createJobForm'
import { unwrapRecurringJob, type EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'
import { formatEffectivePeriod } from '@/shared/date-range/dateRange'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'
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
import { pickActiveInvoice } from '@/shared/status-stepper/lifecycleStatus'
import { StatusStepper } from '@/shared/status-stepper/StatusStepper'
import { supabase } from '@/shared/supabase'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'

const CAD = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })
const DESCRIPTION_STYLES = { label: { width: 150 } } as const

function SectionTitle({ children }: { children: string }) {
  return (
    <Typography.Title level={5} style={{ margin: 0 }}>
      {children}
    </Typography.Title>
  )
}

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
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
  const { data: canEditJob } = useCan({ resource: 'cleaning_jobs', action: 'edit' })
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
  const [recurringModalOpen, setRecurringModalOpen] = useState(false)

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
  const activeInvoice = pickActiveInvoice(visibleInvoices)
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
        <Space wrap>
          {lockedInvoice ? (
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
          ) : null}
          <EditButton resource="cleaning_jobs" recordItemId={id} />
        </Space>
      }
    >
      {job ? (
        <StatusStepper
          jobs={[
            {
              id: job.id,
              cleaning_status_id: job.cleaning_status_id,
              status_name: job.cleaning_statuses?.name,
              created_at: job.created_at,
            },
          ]}
          invoice={activeInvoice}
          timeZone={timeZone}
          style={{ maxWidth: 1400 }}
        />
      ) : null}
      {(() => {
        const recurring = unwrapRecurringJob(job?.recurring_cleaning_jobs)
        const assignedCleaners = (job?.cleaning_job_assignments ?? [])
          .map((row) => (row.cleaners ? cleanerFullName(row.cleaners) : ''))
          .filter(Boolean)
        const notesText = job?.description?.trim() ? job.description : null

        return (
          <Row gutter={[24, 24]} style={{ maxWidth: 1400 }}>
            <Col xs={24} lg={14}>
              <Flex vertical gap={16}>
                <Card size="small" title={<SectionTitle>When and what</SectionTitle>}>
                  <Descriptions bordered column={1} size="small" styles={DESCRIPTION_STYLES}>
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
                      <Space wrap size={[4, 4]}>
                        {(job?.cleaning_job_cleaning_types ?? []).map((row, index) =>
                          row.cleaning_types ? (
                            <ColorMotifTag key={index} motif={row.cleaning_types.color_motif}>
                              {row.cleaning_types.name}
                            </ColorMotifTag>
                          ) : null,
                        )}
                      </Space>
                    </Descriptions.Item>
                    <Descriptions.Item label="Recurring">
                      <Space wrap align="center">
                        {!recurring?.recurring_types ? (
                          <ColorMotifTag motif="default">One-Time</ColorMotifTag>
                        ) : (
                          <>
                            <ColorMotifTag motif={recurring.recurring_types.color_motif}>
                              {recurring.recurring_types.name}
                            </ColorMotifTag>
                            {recurring.effective_period ? (
                              <Typography.Text type="secondary">
                                {formatEffectivePeriod(recurring.effective_period)}
                              </Typography.Text>
                            ) : null}
                          </>
                        )}
                        {canEditJob?.can === true && job ? (
                          <Button
                            type="link"
                            size="small"
                            icon={<EditOutlined />}
                            style={{ paddingInline: 4 }}
                            onClick={() => {
                              setRecurringModalOpen(true)
                            }}
                          >
                            {recurring?.recurring_types ? 'Edit' : 'Set recurring'}
                          </Button>
                        ) : null}
                      </Space>
                    </Descriptions.Item>
                  </Descriptions>
                </Card>

                <Card size="small" title={<SectionTitle>Client</SectionTitle>}>
                  <Descriptions bordered column={1} size="small" styles={DESCRIPTION_STYLES}>
                    <Descriptions.Item label="Company">
                      {job?.clients?.companies?.name ?? '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Client">
                      {job?.clients?.name ?? '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Contact">
                      {job?.contacts ? contactSummary(job.contacts) : '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Messenger">
                      {orDash(job?.contacts?.messenger_link)}
                    </Descriptions.Item>
                    <Descriptions.Item label="WhatsApp">
                      {orDash(job?.contacts?.whatsapp)}
                    </Descriptions.Item>
                  </Descriptions>
                </Card>

                <Card size="small" title={<SectionTitle>Job details</SectionTitle>}>
                  <Descriptions bordered column={1} size="small" styles={DESCRIPTION_STYLES}>
                    <Descriptions.Item label="Property address">
                      <AddressLink address={address.data} />
                    </Descriptions.Item>
                    <Descriptions.Item label="Pets">
                      <span style={{ whiteSpace: 'pre-wrap' }}>{job?.pets ?? '-'}</span>
                    </Descriptions.Item>
                    <Descriptions.Item label="Cleaners">
                      {assignedCleaners.length > 0 ? (
                        <Space wrap size={[4, 4]}>
                          {assignedCleaners.map((name) => (
                            <Tag key={name} style={{ marginInlineEnd: 0 }}>
                              {name}
                            </Tag>
                          ))}
                        </Space>
                      ) : (
                        <Typography.Text type="secondary">Unassigned</Typography.Text>
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label="Rate">
                      {job ? CAD.format(job.rate) : '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Est. hours">
                      {job?.est_hours ?? '-'}
                    </Descriptions.Item>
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
                </Card>
              </Flex>
            </Col>

            <Col xs={24} lg={10}>
              <Flex vertical gap={16}>
                {job && recurring?.recurring_types ? (
                  <Card size="small" title={<SectionTitle>Duplicate recurring clean</SectionTitle>}>
                    <ScheduleNextCleaningJob
                      key={job.id}
                      sourceJobId={job.id}
                      sourceSchedule={job.schedule}
                      clientName={job.clients?.name}
                      recurringType={recurring.recurring_types}
                      effectivePeriod={recurring.effective_period}
                      nextCleaningJobId={recurring.next_cleaning_job_id}
                      timeZone={timeZone}
                      canSchedule={canCreateJob?.can === true}
                      showSummary={false}
                    />
                  </Card>
                ) : null}

                <Card size="small" title={<SectionTitle>Notes</SectionTitle>}>
                  <Typography.Paragraph
                    type={notesText ? undefined : 'secondary'}
                    style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}
                  >
                    {notesText ?? 'No notes'}
                  </Typography.Paragraph>
                </Card>

                <Card size="small" title={<SectionTitle>Feedback</SectionTitle>}>
                  <JobFeedbackSection
                    hideHeading
                    jobId={id}
                    clientName={job?.clients?.name ?? ''}
                    timeZone={timeZone}
                  />
                </Card>
              </Flex>
            </Col>
          </Row>
        )
      })()}

      {recurringModalOpen && job ? (
        <EditJobRecurringModal
          jobId={job.id}
          currentRecurring={unwrapRecurringJob(job.recurring_cleaning_jobs)}
          onClose={() => {
            setRecurringModalOpen(false)
          }}
        />
      ) : null}
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
    </Show>
  )
}
