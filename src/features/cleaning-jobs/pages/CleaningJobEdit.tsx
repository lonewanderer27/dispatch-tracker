import { useEffect, useRef, useState } from 'react'
import { Edit, useSelect } from '@refinedev/antd'
import { useCan, useInvalidate, useOne } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarOutlined } from '@ant-design/icons'
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Grid,
  Input,
  Row,
  Select,
  Space,
  Typography,
} from 'antd'
import { useNavigate, useParams } from 'react-router'
import { updateCleaningJob } from '@/features/cleaning-jobs/api/updateCleaningJob'
import { CancelJobModal } from '@/features/cleaning-jobs/components/CancelJobModal'
import { RescheduleJobModal } from '@/features/cleaning-jobs/components/RescheduleJobModal'
import {
  canTransitionToCancelled,
  isHoursEditableStatus,
  isJobCancelled,
} from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
import { CANCELLED_CLEANING_STATUS_ID } from '@/shared/status-stepper/lifecycleStatus'
import { ContactChannelFields } from '@/features/cleaning-jobs/components/ContactChannelFields'
import { JobCleanersFields } from '@/features/cleaning-jobs/components/JobCleanersFields'
import { JobDetailFields } from '@/features/cleaning-jobs/components/JobDetailFields'
import { JobNotesField } from '@/features/cleaning-jobs/components/JobNotesField'
import { JobPetsField } from '@/features/cleaning-jobs/components/JobPetsField'
import { JobRecurringFields } from '@/features/cleaning-jobs/components/JobRecurringFields'
import { JobWhenFields } from '@/features/cleaning-jobs/components/JobWhenFields'
import { PreferredMark } from '@/features/cleaning-jobs/components/PreferredMark'
import { useCleaningJobHourDurations } from '@/features/cleaning-jobs/hooks/useCleaningJobHourDurations'
import { useSaveReady } from '@/features/cleaning-jobs/hooks/useSaveReady'
import { cleaningJobKeys } from '@/features/cleaning-jobs/utils/cleaningJobKeys'
import {
  contactLabel,
  FIELD_COL,
  propertyLabel,
} from '@/features/cleaning-jobs/utils/createJobForm'
import {
  EDIT_JOB_SELECT,
  jobToFormValues,
  unwrapRecurringJob,
  type EditJobFormValues,
  type EditJobRow,
} from '@/features/cleaning-jobs/utils/editJobForm'
import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'
import { PostDoneChecksModal } from '@/shared/post-done-checks/PostDoneChecksModal'
import { usePostDoneChecks } from '@/shared/post-done-checks/usePostDoneChecks'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'
import {
  buildUpdateJobPayload,
  type UpdateCleaningJobPayload,
} from '@/features/cleaning-jobs/utils/editJobPayload'
import { jobSaveErrorMessage } from '@/features/cleaning-jobs/utils/jobSaveError'
import { supabase } from '@/shared/supabase'
import { usePreferredTimeZone } from '@/shared/time-zone/usePreferredTimeZone'
import type { CleaningStatus, Contact, Tables } from '@/types/db'

export function CleaningJobEdit() {
  const { id } = useParams<{ id: string }>()
  const [form] = Form.useForm<EditJobFormValues>()
  const screens = Grid.useBreakpoint()
  const isTwoCol = screens.xxl === true
  const { timeZone, isLoaded } = usePreferredTimeZone()
  const navigate = useNavigate()
  const { data: canCreateJob } = useCan({ resource: 'cleaning_jobs', action: 'create' })
  const postDoneChecks = usePostDoneChecks(timeZone)
  // Static message.error does not render under React 19; use the App instance.
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const invalidate = useInvalidate()
  const [saving, setSaving] = useState(false)
  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const [pendingCancelPayload, setPendingCancelPayload] = useState<UpdateCleaningJobPayload | null>(
    null,
  )
  // True from the moment a save starts until it settles, so two quick clicks run one save.
  const savingRef = useRef(false)

  const { result: job, query } = useOne<EditJobRow>({
    resource: 'cleaning_jobs',
    id,
    meta: { select: EDIT_JOB_SELECT },
    queryOptions: { enabled: id !== undefined },
  })
  const hourDurations = useCleaningJobHourDurations(id)
  const latestDuration = (hourDurations.data ?? []).at(-1)

  // The job as saved is filled into the form once, when it and the time zone have loaded. Save
  // waits for that: a save before then would send empty cleaners and remove the saved ones.
  const [filled, setFilled] = useState(false)
  const filledRef = useRef(false)
  useEffect(() => {
    if (job === undefined || !isLoaded || filledRef.current) return
    filledRef.current = true
    form.setFieldsValue(jobToFormValues(job, timeZone))
    setFilled(true)
  }, [job, isLoaded, timeZone, form])

  const isCancelled = isJobCancelled({ cleaning_status_id: job?.cleaning_status_id })
  const isHoursLocked = Boolean(job && !isHoursEditableStatus(job.cleaning_status_id))
  const formValues = Form.useWatch([], form)
  const formReady = useSaveReady(form, formValues)
  const canSave = formReady && filled && !isCancelled

  const schedule = Form.useWatch('schedule', form)
  const contactId = Form.useWatch('contact_id', form)
  const clientId = job?.client_id
  const companyId = job?.clients?.company_id
  const companyName = job?.clients?.companies?.name
  // The cleaners saved on the job. One who left the company stays listed, locked.
  const keptCleaners = (job?.cleaning_job_assignments ?? []).flatMap((row) =>
    row.cleaners ? [row.cleaners] : [],
  )
  const { selectProps: statusSelectProps } = useSelect<CleaningStatus>({
    resource: 'cleaning_statuses',
    optionLabel: 'name',
    optionValue: 'id',
    sorters: [{ field: 'sort_order', order: 'asc' }],
    pagination: { mode: 'off' },
  })
  const allowCancel = canTransitionToCancelled(job?.cleaning_status_id)
  const statusOptions = (statusSelectProps.options ?? []).map((opt) => ({
    ...opt,
    disabled: !isCancelled && opt.value === CANCELLED_CLEANING_STATUS_ID && !allowCancel,
  }))
  // The client's own contacts and properties. Nothing loads until the job has.
  const { selectProps: contactSelectProps } = useSelect<Contact>({
    resource: 'contacts',
    optionLabel: (contact) => contactLabel(contact),
    optionValue: 'id',
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    pagination: { mode: 'off' },
    queryOptions: { enabled: Boolean(clientId) },
  })
  const { selectProps: propertySelectProps } = useSelect<Tables<'properties'>>({
    resource: 'properties',
    optionLabel: (property) => propertyLabel(property),
    optionValue: 'id',
    filters: clientId ? [{ field: 'client_id', operator: 'eq', value: clientId }] : [],
    pagination: { mode: 'off' },
    queryOptions: { enabled: Boolean(clientId) },
  })

  // The job is saved with its cleaning types and cleaners by update_cleaning_job.
  async function persistJob(payload: UpdateCleaningJobPayload) {
    if (id === undefined || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      const markedDoneNow =
        job?.cleaning_status_id !== DONE_CLEANING_STATUS_ID &&
        payload.cleaning_status_id === DONE_CLEANING_STATUS_ID
      await updateCleaningJob(supabase, id, payload)
      await queryClient.invalidateQueries({ queryKey: cleaningJobKeys.all })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
      void message.success('Cleaning job saved')
      if (markedDoneNow) {
        await postDoneChecks.runPostDoneChecks(id, {
          onComplete: () => {
            void navigate('/cleaning-jobs')
          },
        })
      } else {
        void navigate('/cleaning-jobs')
      }
    } catch (error) {
      void message.error(jobSaveErrorMessage(error, 'change'))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  // The job is saved with its cleaning types and cleaners by update_cleaning_job.
  async function onFinish(values: EditJobFormValues) {
    if (id === undefined || savingRef.current) return
    let payload: UpdateCleaningJobPayload
    try {
      payload = buildUpdateJobPayload(values, timeZone)
    } catch {
      // The form's own validation should have stopped this; say so rather than do nothing.
      void message.error('Check the form and try again.')
      return
    }
    if (!isCancelled && payload.cleaning_status_id === CANCELLED_CLEANING_STATUS_ID) {
      setPendingCancelPayload(payload)
      return
    }
    await persistJob(payload)
  }

  return (
    <Edit
      resource="cleaning_jobs"
      recordItemId={id}
      title="Edit cleaning job"
      canDelete={false}
      isLoading={query.isLoading}
      saveButtonProps={{
        onClick: () => {
          form.submit()
        },
        disabled: !canSave,
        loading: saving,
      }}
    >
      {isCancelled ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="This cleaning job was cancelled"
          description={
            job?.cancellation_reason
              ? `Cancelled cleaning jobs cannot be edited. Reason: ${job.cancellation_reason}`
              : 'Cancelled cleaning jobs cannot be edited.'
          }
          action={
            <Space>
              <Button
                size="small"
                onClick={() => {
                  if (id) void navigate(`/cleaning-jobs/show/${id}`)
                }}
              >
                View job
              </Button>
              {job?.rescheduled_to_job_id ? (
                <Button
                  size="small"
                  type="primary"
                  icon={<CalendarOutlined />}
                  onClick={() => {
                    if (job.rescheduled_to_job_id) {
                      void navigate(`/cleaning-jobs/show/${job.rescheduled_to_job_id}`)
                    }
                  }}
                >
                  View rescheduled job
                </Button>
              ) : canCreateJob?.can === true && job ? (
                <Button
                  size="small"
                  type="primary"
                  icon={<CalendarOutlined />}
                  onClick={() => {
                    setRescheduleOpen(true)
                  }}
                >
                  Reschedule
                </Button>
              ) : null}
            </Space>
          }
        />
      ) : canSave ? null : (
        <Typography.Paragraph type="secondary" role="status" aria-live="polite">
          Fill in the required fields to save.
        </Typography.Paragraph>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isTwoCol ? 'minmax(0, 15fr) minmax(0, 9fr)' : 'minmax(0, 1fr)',
          gridTemplateRows: isTwoCol ? 'auto 1fr' : undefined,
          columnGap: 24,
          rowGap: 0,
          alignItems: 'start',
          maxWidth: 1600,
        }}
      >
        <Form
          form={form}
          layout="vertical"
          disabled={isCancelled}
          onFinish={(values) => void onFinish(values)}
          onValuesChange={(changed: Partial<EditJobFormValues>) => {
            if ('recurring_type_id' in changed && !changed.recurring_type_id) {
              form.setFieldsValue({ effective_from: undefined, effective_to: undefined })
            }
          }}
          style={{ display: 'contents' }}
        >
          <div style={{ gridColumn: 1, gridRow: isTwoCol ? '1 / span 2' : 1 }}>
            <Divider orientation="left" orientationMargin={0}>
              When and what
            </Divider>
            <JobWhenFields
              timeZone={timeZone}
              middle={
                <Form.Item
                  label="Status"
                  name="cleaning_status_id"
                  rules={[{ required: true, message: 'Choose a status' }]}
                >
                  <Select {...statusSelectProps} options={statusOptions} placeholder="Status" />
                </Form.Item>
              }
            />
            <JobRecurringFields />

            <Divider orientation="left" orientationMargin={0}>
              Client
            </Divider>
            <Row gutter={[24, 0]}>
              <Col {...FIELD_COL}>
                <Form.Item label="Company" extra="A job stays with its company and client.">
                  <Input value={companyName ?? ''} readOnly />
                </Form.Item>
              </Col>
              <Col {...FIELD_COL}>
                <Form.Item label="Client">
                  <Input value={job?.clients?.name ?? ''} readOnly />
                </Form.Item>
              </Col>
              <Col {...FIELD_COL}>
                <Form.Item
                  label="Contact"
                  name="contact_id"
                  rules={[{ required: true, message: 'Choose the contact' }]}
                >
                  <Select {...contactSelectProps} placeholder="Contact" />
                </Form.Item>
              </Col>
              <ContactChannelFields contactId={contactId} />
            </Row>

            <Divider orientation="left" orientationMargin={0}>
              Job details
            </Divider>
            <Row gutter={[24, 0]}>
              <Col {...FIELD_COL}>
                <Form.Item
                  label="Property"
                  name="property_id"
                  rules={[{ required: true, message: 'Choose the property' }]}
                >
                  <Select {...propertySelectProps} placeholder="Property" />
                </Form.Item>
              </Col>
              <JobDetailFields
                hoursLocked={isHoursLocked}
                extendedHours={latestDuration?.new_hours}
                originalHours={job?.hours}
              />
              <JobPetsField />
              <JobNotesField />
            </Row>
          </div>
          <div style={{ gridColumn: isTwoCol ? 2 : 1, gridRow: isTwoCol ? 1 : 2 }}>
            <JobCleanersFields
              companyId={companyId}
              clientId={clientId}
              keptCleaners={keptCleaners}
              schedule={schedule}
              timeZone={isLoaded ? timeZone : undefined}
              extra={
                <>
                  Cleaners who work for {companyName ?? 'the company'}. A cleaner who has left it
                  stays on the job and cannot be removed. <PreferredMark /> marks the preferred
                  cleaners of the client
                </>
              }
            />
          </div>
        </Form>
        {(() => {
          const savedRecurring = unwrapRecurringJob(job?.recurring_cleaning_jobs)
          if (isCancelled || !job || !savedRecurring?.recurring_types || !isLoaded) return null
          return (
            <Card
              title="Duplicate recurring clean"
              size="small"
              style={{
                gridColumn: isTwoCol ? 2 : 1,
                gridRow: isTwoCol ? 2 : 3,
                marginTop: 8,
              }}
            >
              <ScheduleNextCleaningJob
                key={job.id}
                sourceJobId={job.id}
                sourceSchedule={job.schedule}
                clientName={job.clients?.name}
                recurringType={savedRecurring.recurring_types}
                effectivePeriod={savedRecurring.effective_period}
                nextCleaningJobId={savedRecurring.next_cleaning_job_id}
                timeZone={timeZone}
                canSchedule={canCreateJob?.can === true}
                showSummary={false}
              />
            </Card>
          )
        })()}
      </div>
      <CancelJobModal
        job={
          pendingCancelPayload && job
            ? {
                id: job.id,
                clientName: job.clients?.name ?? '',
                schedule: pendingCancelPayload.schedule,
              }
            : null
        }
        timeZone={timeZone}
        submitting={saving}
        onConfirm={async (reason) => {
          if (!pendingCancelPayload) return
          const payload = { ...pendingCancelPayload, cancellation_reason: reason }
          setPendingCancelPayload(null)
          await persistJob(payload)
        }}
        onClose={() => {
          setPendingCancelPayload(null)
        }}
      />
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
      <PostDoneChecksModal {...postDoneChecks.modalProps} />
    </Edit>
  )
}
