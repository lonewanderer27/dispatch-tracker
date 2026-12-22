import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { CalendarOutlined, CheckCircleOutlined, EditOutlined } from '@ant-design/icons'
import { useInvalidate } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Button, DatePicker, Flex, Form, Space, Typography, theme } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { Link } from 'react-router'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { formatEffectivePeriod, todayInTimeZone } from '@/shared/date-range/dateRange'
import type { RecurringTypeInfo } from '@/shared/recurring-job/recurringTypes'
import { scheduleNextCleaningJob } from '@/shared/recurring-job/scheduleNextJob'
import {
  isScheduleInPast,
  isScheduleWithinEffectivePeriod,
  suggestNextSchedule,
  wallClockToIso,
} from '@/shared/recurring-job/suggestNextSchedule'
import { supabase } from '@/shared/supabase'
import { formatSchedule } from '@/shared/time-zone/timeZone'

export interface ScheduleNextCleaningJobProps {
  sourceJobId: string
  sourceSchedule: string
  clientName?: string
  recurringType: RecurringTypeInfo
  effectivePeriod: string | null
  nextCleaningJobId: string | null
  timeZone: string
  canSchedule: boolean
  showSummary?: boolean
  onScheduled?: (newJobId: string) => void
  onEditNavigate?: () => void
  secondaryAction?: ReactNode
  /** Optional action rendered alongside the primary submit button on the right. */
  beforeSubmitAction?: ReactNode
  /** Optional actions rendered below the confirmation alert once scheduled. */
  afterScheduledAction?: ReactNode
}

interface FormValues {
  schedule?: Dayjs
}

/**
 * Reusable component for duplicating a recurring cleaning job to its next occurrence.
 * Pre-fills the suggested date/time (except for `recurring`), rejects past dates and dates not
 * after the source job, warns if outside `effectivePeriod`, leaves cleaners unassigned by default,
 * and links to the Edit page of the scheduled cleaning job.
 */
export function ScheduleNextCleaningJob({
  sourceJobId,
  sourceSchedule,
  clientName,
  recurringType,
  effectivePeriod,
  nextCleaningJobId,
  timeZone,
  canSchedule,
  showSummary = true,
  onScheduled,
  onEditNavigate,
  secondaryAction,
  beforeSubmitAction,
  afterScheduledAction,
}: ScheduleNextCleaningJobProps) {
  const { token } = theme.useToken()
  const [form] = Form.useForm<FormValues>()
  const invalidate = useInvalidate()
  const queryClient = useQueryClient()
  const [createdJobId, setCreatedJobId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const scheduledId = nextCleaningJobId ?? createdJobId
  const suggested = useMemo(
    () => suggestNextSchedule(sourceSchedule, recurringType.code, timeZone),
    [sourceSchedule, recurringType.code, timeZone],
  )
  const pickedSchedule = Form.useWatch('schedule', form)

  useEffect(() => {
    form.setFieldsValue({ schedule: suggested })
  }, [form, sourceJobId, suggested])

  const outsideEffectivePeriod =
    pickedSchedule !== undefined &&
    pickedSchedule.isValid() &&
    !isScheduleWithinEffectivePeriod(pickedSchedule, effectivePeriod)

  const handleFinish = async (values: FormValues) => {
    if (!values.schedule || !values.schedule.isValid() || submitting) return
    setSubmitting(true)
    setErrorMessage(null)
    try {
      const newJobId = await scheduleNextCleaningJob(supabase, {
        sourceJobId,
        schedule: wallClockToIso(values.schedule, timeZone),
        timeZone,
      })
      await queryClient.invalidateQueries({ queryKey: ['cleaning-jobs'] })
      await invalidate({ resource: 'cleaning_jobs', invalidates: ['list', 'detail'] })
      setCreatedJobId(newJobId)
      onScheduled?.(newJobId)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to schedule next clean')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Flex vertical gap={12}>
      {showSummary ? (
        <Flex
          vertical
          gap={4}
          style={{
            padding: '10px 12px',
            borderRadius: 8,
            background: token.colorFillAlter,
          }}
        >
          <Flex align="center" gap={8} wrap>
            <ColorMotifTag motif={recurringType.color_motif}>{recurringType.name}</ColorMotifTag>
            {effectivePeriod ? (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {formatEffectivePeriod(effectivePeriod)}
              </Typography.Text>
            ) : null}
          </Flex>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {clientName ? `${clientName} · ` : ''}
            {formatSchedule(sourceSchedule, timeZone)}
          </Typography.Text>
        </Flex>
      ) : null}

      {scheduledId !== null ? (
        <Flex vertical gap={12}>
          <Alert
            type="success"
            showIcon
            icon={<CheckCircleOutlined />}
            message={
              createdJobId !== null
                ? 'Next cleaning job scheduled.'
                : 'The next cleaning job is already scheduled.'
            }
            description={
              <Flex vertical gap={6}>
                <span>Cleaners are left unassigned by default.</span>
                <Link to={`/cleaning-jobs/edit/${scheduledId}`} onClick={onEditNavigate}>
                  <Space size={4}>
                    <EditOutlined />
                    <span>Edit next cleaning job</span>
                  </Space>
                </Link>
              </Flex>
            }
          />
          {afterScheduledAction}
        </Flex>
      ) : !canSchedule ? (
        <Flex vertical gap={12}>
          <Typography.Text type="secondary">No next cleaning job scheduled yet.</Typography.Text>
          {secondaryAction}
        </Flex>
      ) : (
        <Form<FormValues>
          form={form}
          layout="vertical"
          requiredMark={false}
          initialValues={{ schedule: suggested }}
          onFinish={(values) => {
            void handleFinish(values)
          }}
        >
          <Form.Item
            label="Next date and time"
            name="schedule"
            extra={`Times in ${timeZone} · Cleaners left unassigned`}
            style={{ marginBottom: 12 }}
            rules={[
              { required: true, message: 'Choose the next date and time' },
              {
                validator(_, value: Dayjs | null | undefined) {
                  if (!value) return Promise.resolve()
                  if (!value.isValid()) {
                    return Promise.reject(new Error('Enter a valid date and time'))
                  }
                  if (isScheduleInPast(value, timeZone)) {
                    return Promise.reject(new Error('Next date and time cannot be in the past'))
                  }
                  const pickedMs = Date.parse(wallClockToIso(value, timeZone))
                  const sourceMs = Date.parse(sourceSchedule)
                  if (
                    Number.isFinite(pickedMs) &&
                    Number.isFinite(sourceMs) &&
                    pickedMs <= sourceMs
                  ) {
                    return Promise.reject(
                      new Error('Next date and time must be after the current cleaning job'),
                    )
                  }
                  return Promise.resolve()
                },
              },
            ]}
          >
            <DatePicker
              showTime={{ minuteStep: 15 }}
              format="ddd D MMM YYYY, h:mm A"
              disabledDate={(current) => current.isBefore(dayjs(todayInTimeZone(timeZone)), 'day')}
              style={{ width: '100%' }}
            />
          </Form.Item>

          {outsideEffectivePeriod && effectivePeriod ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              message={`This date is outside the effective period (${formatEffectivePeriod(effectivePeriod)}). Scheduling will extend the effective period to include ${pickedSchedule.format('MMM D, YYYY')}.`}
            />
          ) : null}

          {errorMessage ? (
            <Alert type="error" showIcon style={{ marginBottom: 12 }} message={errorMessage} />
          ) : null}

          {secondaryAction !== undefined || beforeSubmitAction !== undefined ? (
            <Flex justify="space-between" align="center" wrap gap={8}>
              <Space wrap>{secondaryAction}</Space>
              <Space wrap>
                {beforeSubmitAction}
                <Button
                  type="primary"
                  htmlType="submit"
                  icon={<CalendarOutlined />}
                  loading={submitting}
                >
                  Schedule next clean
                </Button>
              </Space>
            </Flex>
          ) : (
            <Button
              type="primary"
              htmlType="submit"
              icon={<CalendarOutlined />}
              loading={submitting}
            >
              Schedule next clean
            </Button>
          )}
        </Form>
      )}
    </Flex>
  )
}
