import { CalendarOutlined, EditOutlined, FileTextOutlined } from '@ant-design/icons'
import { EditButton, Show } from '@refinedev/antd'
import { useCan, useOne } from '@refinedev/core'
import { Alert, Button, Card, Col, Divider, Flex, Row, Space, Tag, Typography, theme } from 'antd'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { EditJobRecurringModal } from '@/features/cleaning-jobs/components/EditJobRecurringModal'
import { ExtendHoursModal } from '@/features/cleaning-jobs/components/ExtendHoursModal'
import { HourExtensionHistory } from '@/features/cleaning-jobs/components/HourExtensionHistory'
import { JobFeedbackSection } from '@/features/cleaning-jobs/components/JobFeedbackSection'
import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'
import { useCleaningJobHourDurations } from '@/features/cleaning-jobs/hooks/useCleaningJobHourDurations'
import { useCompleteAddress } from '@/features/cleaning-jobs/hooks/useCompleteAddress'
import {
  isJobCancelled,
  isJobInProgress,
} from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
import { formatHours } from '@/features/cleaning-jobs/utils/hoursFormat'
import { contactName } from '@/features/cleaning-jobs/utils/createJobForm'
import { unwrapRecurringJob, type EditJobRow } from '@/features/cleaning-jobs/utils/editJobForm'
import { formatEffectivePeriod } from '@/shared/date-range/dateRange'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'
import { invoiceCreateUrl } from '@/features/cleaning-jobs/utils/invoiceCreateUrl'
import { SHOW_JOB_SELECT } from '@/features/cleaning-jobs/utils/showJobQuery'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { CompanyTag } from '@/shared/company/CompanyTag'
import { ContactMethods } from '@/shared/contact/ContactMethods'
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
const CARD_BODY_STYLE = { body: { padding: '14px 18px' } } as const
const SIDE_CARD_STYLES = {
  header: { paddingInline: 18 },
  body: { padding: '14px 18px' },
} as const

function SectionTitle({ children, bottom = 0 }: { children: string; bottom?: number }) {
  return (
    <Typography.Title level={5} style={{ marginTop: 0, marginBottom: bottom }}>
      {children}
    </Typography.Title>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Flex vertical gap={2}>
      <Typography.Text type="secondary" style={{ fontSize: 12, lineHeight: 1.2 }}>
        {label}
      </Typography.Text>
      <Typography.Text strong style={{ fontSize: 16, lineHeight: 1.25 }}>
        {value}
      </Typography.Text>
    </Flex>
  )
}

function FieldItem({
  label,
  gap = 4,
  children,
}: {
  label: string
  gap?: number
  children: ReactNode
}) {
  return (
    <Flex vertical gap={gap}>
      <Typography.Text type="secondary" style={{ fontSize: 12, lineHeight: 1.2 }}>
        {label}
      </Typography.Text>
      <div>{children}</div>
    </Flex>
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

/**
 * Every field of one job, read-only: a unified overview + lifecycle stepper card at the top, a
 * consolidated client/job/notes card on the left, and recurring scheduling + feedback on the right.
 * Edit is in the header.
 */
export function CleaningJobShow() {
  const { id } = useParams()
  const { token } = theme.useToken()
  const { timeZone } = usePreferredTimeZone()
  const { data: canCreateInvoice } = useCan({ resource: 'invoices', action: 'create' })
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
  const { data: canEditJob } = useCan({ resource: 'cleaning_jobs', action: 'edit' })
  const { data: canExtendHours } = useCan({
    resource: 'cleaning_jobs_hour_durations',
    action: 'create',
  })
  const invoiceCheck = useInvoiceCreationCheck()
  const jobPrefillOptions = useJobInvoicePrefillOptions()
  const { result: job, query } = useOne<ShowJobRow>({
    resource: 'cleaning_jobs',
    id,
    meta: { select: SHOW_JOB_SELECT },
    queryOptions: { enabled: id !== undefined },
  })
  const address = useCompleteAddress(job?.property_id)
  const hourDurations = useCleaningJobHourDurations(id)
  const [linkedInvoices, setLinkedInvoices] = useState<ExistingJobInvoice[]>([])
  const [recurringModalOpen, setRecurringModalOpen] = useState(false)
  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const [extendHoursOpen, setExtendHoursOpen] = useState(false)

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
  const isCancelled = isJobCancelled({
    cleaning_status_id: job?.cleaning_status_id,
    status_name: job?.cleaning_statuses?.name,
  })
  const isInProgress = isJobInProgress({
    cleaning_status_id: job?.cleaning_status_id,
    status_name: job?.cleaning_statuses?.name,
  })
  const durations = hourDurations.data ?? []
  const latestDuration = durations.at(-1)
  const effectiveHours = latestDuration ? latestDuration.new_hours : job?.hours
  const hasExtensions = Boolean(job && latestDuration && latestDuration.new_hours !== job.hours)
  const canInvoice =
    !isCancelled &&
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
          {isCancelled ? (
            job?.rescheduled_to_job_id ? (
              <Link to={`/cleaning-jobs/show/${job.rescheduled_to_job_id}`}>
                <Button type="primary" icon={<CalendarOutlined />}>
                  View rescheduled job
                </Button>
              </Link>
            ) : canCreateJob?.can === true && job ? (
              <Button
                type="primary"
                icon={<CalendarOutlined />}
                onClick={() => {
                  setRescheduleOpen(true)
                }}
              >
                Reschedule
              </Button>
            ) : null
          ) : (
            <>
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
                          total_rate: job.total_rate,
                          effective_hours: effectiveHours ?? job.hours,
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
                            total_rate: job.total_rate,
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
            </>
          )}
        </Space>
      }
    >
      {(() => {
        const recurring = unwrapRecurringJob(job?.recurring_cleaning_jobs)
        const assignedCleaners = (job?.cleaning_job_assignments ?? [])
          .map((row) => (row.cleaners ? cleanerFullName(row.cleaners) : ''))
          .filter(Boolean)
        const notesText = job?.description?.trim() ? job.description : null
        const petsText = job?.pets?.trim() ? job.pets : null

        return (
          <Flex vertical gap={12} style={{ maxWidth: 1440 }}>
            {isCancelled ? (
              <Alert
                type="warning"
                showIcon
                message="This cleaning job was cancelled and cannot be edited."
                description={
                  job?.cancellation_reason ? `Reason: ${job.cancellation_reason}` : undefined
                }
                action={
                  job?.rescheduled_to_job_id ? (
                    <Link to={`/cleaning-jobs/show/${job.rescheduled_to_job_id}`}>
                      <Button size="small" type="link">
                        View rescheduled job
                      </Button>
                    </Link>
                  ) : undefined
                }
              />
            ) : null}
            <Card styles={CARD_BODY_STYLE}>
              <Flex vertical gap={10}>
                <Flex justify="space-between" align="center" wrap gap={12}>
                  <Flex align="center" gap={10} wrap style={{ minWidth: 0 }}>
                    <Typography.Title level={4} style={{ margin: 0 }}>
                      {job ? formatSchedule(job.schedule, timeZone) : '-'}
                    </Typography.Title>
                    {job?.cleaning_statuses ? (
                      <ColorMotifTag
                        motif={job.cleaning_statuses.color_motif}
                        style={{ marginInlineEnd: 0 }}
                      >
                        {job.cleaning_statuses.name}
                      </ColorMotifTag>
                    ) : null}
                  </Flex>

                  <Flex
                    align="center"
                    gap={16}
                    wrap={false}
                    style={{
                      flexShrink: 0,
                      padding: '6px 14px',
                      borderRadius: token.borderRadiusLG,
                      background: token.colorFillAlter,
                      border: `1px solid ${token.colorBorderSecondary}`,
                    }}
                  >
                    <Metric label="Total rate" value={job ? CAD.format(job.total_rate) : '-'} />
                    <Divider type="vertical" style={{ height: 26, margin: 0 }} />
                    <Flex align="flex-end" gap={8}>
                      <Metric
                        label="Hours"
                        value={
                          job && effectiveHours !== undefined ? formatHours(effectiveHours) : '-'
                        }
                      />
                      {hasExtensions && job ? (
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          {`(orig. ${formatHours(job.hours)})`}
                        </Typography.Text>
                      ) : null}
                      {isInProgress && canExtendHours?.can === true && job ? (
                        <Button
                          type="link"
                          size="small"
                          style={{ paddingInline: 4, height: 'auto' }}
                          onClick={() => {
                            setExtendHoursOpen(true)
                          }}
                        >
                          Extend
                        </Button>
                      ) : null}
                    </Flex>
                  </Flex>
                </Flex>

                <Flex align="flex-start" wrap style={{ rowGap: 10, columnGap: 24 }}>
                  {job?.clients?.companies ? (
                    <FieldItem label="Company">
                      <CompanyTag company={job.clients.companies} style={{ marginInlineEnd: 0 }} />
                    </FieldItem>
                  ) : null}

                  <FieldItem label="Cleaning types">
                    {(job?.cleaning_job_cleaning_types ?? []).length > 0 ? (
                      <Flex wrap gap={6}>
                        {(job?.cleaning_job_cleaning_types ?? []).map((row, index) =>
                          row.cleaning_types ? (
                            <ColorMotifTag
                              key={index}
                              motif={row.cleaning_types.color_motif}
                              style={{ marginInlineEnd: 0 }}
                            >
                              {row.cleaning_types.name}
                            </ColorMotifTag>
                          ) : null,
                        )}
                      </Flex>
                    ) : (
                      <Typography.Text type="secondary">-</Typography.Text>
                    )}
                  </FieldItem>

                  <FieldItem label="Recurring">
                    <Flex wrap align="center" gap={8}>
                      {!recurring?.recurring_types ? (
                        <ColorMotifTag motif="default" style={{ marginInlineEnd: 0 }}>
                          One-Time
                        </ColorMotifTag>
                      ) : (
                        <>
                          <ColorMotifTag
                            motif={recurring.recurring_types.color_motif}
                            style={{ marginInlineEnd: 0 }}
                          >
                            {recurring.recurring_types.name}
                          </ColorMotifTag>
                          {recurring.effective_period ? (
                            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                              {formatEffectivePeriod(recurring.effective_period)}
                            </Typography.Text>
                          ) : null}
                        </>
                      )}
                      {!isCancelled && canEditJob?.can === true && job ? (
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          style={{ paddingInline: 4, height: 'auto' }}
                          onClick={() => {
                            setRecurringModalOpen(true)
                          }}
                        >
                          {recurring?.recurring_types ? 'Edit' : 'Set recurring'}
                        </Button>
                      ) : null}
                    </Flex>
                  </FieldItem>
                </Flex>
              </Flex>

              {job ? (
                <>
                  <Divider style={{ marginBlock: 12 }} />
                  <StatusStepper
                    bare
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
                  />
                </>
              ) : null}
            </Card>

            <Row gutter={[16, 12]}>
              <Col xs={24} lg={14} xl={15} style={{ minWidth: 0 }}>
                <Card styles={CARD_BODY_STYLE}>
                  <SectionTitle bottom={8}>Client</SectionTitle>
                  <Row gutter={[16, 8]}>
                    <Col xs={24} sm={12} style={{ minWidth: 0 }}>
                      <FieldItem label="Client" gap={2}>
                        {job?.clients?.name ? (
                          <Link
                            to={`/clients/show/${job.client_id}`}
                            style={{ overflowWrap: 'anywhere' }}
                          >
                            {job.clients.name}
                          </Link>
                        ) : (
                          '-'
                        )}
                      </FieldItem>
                    </Col>
                    <Col xs={24} sm={12} style={{ minWidth: 0 }}>
                      <FieldItem label="Contact" gap={2}>
                        {job?.contacts ? (
                          <Flex vertical gap={2} style={{ minWidth: 0 }}>
                            <Typography.Text style={{ overflowWrap: 'anywhere' }}>
                              {contactName(job.contacts)}
                            </Typography.Text>
                            <ContactMethods methods={job.contacts} />
                          </Flex>
                        ) : (
                          '-'
                        )}
                      </FieldItem>
                    </Col>
                  </Row>

                  <Divider style={{ marginBlock: 10 }} />

                  <SectionTitle bottom={8}>Job details</SectionTitle>
                  <Row gutter={[16, 8]}>
                    <Col span={24} style={{ minWidth: 0 }}>
                      <FieldItem label="Property address" gap={2}>
                        <AddressLink address={address.data} />
                      </FieldItem>
                    </Col>
                    <Col xs={24} sm={12} style={{ minWidth: 0 }}>
                      <FieldItem label="Cleaners" gap={2}>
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
                      </FieldItem>
                    </Col>
                    <Col xs={24} sm={12} style={{ minWidth: 0 }}>
                      <FieldItem label="Pets" gap={2}>
                        {petsText ? (
                          <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                            {petsText}
                          </span>
                        ) : (
                          <Typography.Text type="secondary">-</Typography.Text>
                        )}
                      </FieldItem>
                    </Col>
                    {visibleInvoices.length > 0 ? (
                      <Col span={24} style={{ minWidth: 0 }}>
                        <FieldItem label="Invoices" gap={2}>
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
                        </FieldItem>
                      </Col>
                    ) : null}
                  </Row>

                  <Divider style={{ marginBlock: 10 }} />

                  <SectionTitle bottom={4}>Notes</SectionTitle>
                  <Typography.Paragraph
                    type={notesText ? undefined : 'secondary'}
                    style={{
                      whiteSpace: 'pre-wrap',
                      overflowWrap: 'anywhere',
                      marginBottom: 0,
                    }}
                  >
                    {notesText ?? 'No notes'}
                  </Typography.Paragraph>
                </Card>
              </Col>

              <Col xs={24} lg={10} xl={9} style={{ minWidth: 0 }}>
                <Flex vertical gap={12}>
                  {!isCancelled && job && recurring?.recurring_types ? (
                    <Card
                      size="small"
                      styles={SIDE_CARD_STYLES}
                      title={<SectionTitle>Duplicate recurring clean</SectionTitle>}
                    >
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

                  <Card
                    size="small"
                    styles={SIDE_CARD_STYLES}
                    title={<SectionTitle>Hour extensions</SectionTitle>}
                  >
                    {hourDurations.error ? (
                      <Alert type="error" showIcon message={hourDurations.error.message} />
                    ) : (
                      <HourExtensionHistory
                        originalHours={job?.hours}
                        extensions={durations}
                        loading={hourDurations.isLoading}
                        timeZone={timeZone}
                      />
                    )}
                  </Card>

                  <Card
                    size="small"
                    styles={SIDE_CARD_STYLES}
                    title={<SectionTitle>Feedback</SectionTitle>}
                  >
                    <JobFeedbackSection
                      hideHeading
                      jobId={id}
                      clientName={job?.clients?.name ?? ''}
                      timeZone={timeZone}
                      readOnly={isCancelled}
                    />
                  </Card>
                </Flex>
              </Col>
            </Row>
          </Flex>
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
      <RescheduleJobModal
        key={rescheduleOpen && job ? job.id : 'closed'}
        job={
          rescheduleOpen && job
            ? {
                id: job.id,
                clientName: job.clients?.name ?? '',
                schedule: job.schedule,
              }
            : null
        }
        timeZone={timeZone}
        onClose={() => {
          setRescheduleOpen(false)
        }}
      />
      <ExtendHoursModal
        job={
          extendHoursOpen && job && effectiveHours !== undefined
            ? {
                id: job.id,
                clientName: job.clients?.name ?? '',
                schedule: job.schedule,
                originalHours: job.hours,
                currentHours: effectiveHours,
              }
            : null
        }
        timeZone={timeZone}
        onClose={() => {
          setExtendHoursOpen(false)
        }}
      />
      <ExistingInvoicesModal {...invoiceCheck.modalProps} />
    </Show>
  )
}
