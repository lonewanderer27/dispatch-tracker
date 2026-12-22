import { useEffect, useState, type ReactNode } from 'react'
import { CalendarOutlined, CheckCircleOutlined, EditOutlined } from '@ant-design/icons'
import { useInvalidate } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Button, DatePicker, Flex, Form, Space, Typography } from 'antd'
import type { Dayjs } from 'dayjs'
import { Link } from 'react-router'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { formatEffectivePeriod } from '@/shared/date-range/dateRange'
import type { RecurringTypeInfo } from '@/shared/recurring-job/recurringTypes'
import { scheduleNextCleaningJob } from '@/shared/recurring-job/scheduleNextJob'
import {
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
  onScheduled?: (newJobId: string) => void
  onEditNavigate?: () => void
  secondaryAction?: ReactNode
}

interface FormValues {
  schedule?: Dayjs
}

/**
 * Reusable component for duplicating a recurring cleaning job to its next occurrence.
 * Pre-fills the suggested date/time (except for `recurring`), leaves cleaners unassigned by default,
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
  onScheduled,
  onEditNavigate,
  secondaryAction,
}: ScheduleNextCleaningJobProps) {
  const [form] = Form.useForm<FormValues>()
  const invalidate = useInvalidate()
  const queryClient = useQueryClient()
  const [createdJobId, setCreatedJobId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const scheduledId = nextCleaningJobId ?? createdJobId
  const suggested = suggestNextSchedule(sourceSchedule, recurringType.code, timeZone)
  const pickedSchedule = Form.useWatch('schedule', form)

  useEffect(() => {
    form.setFieldsValue({ schedule: suggested })
  }, [form, sourceJobId, recurringType.code, sourceSchedule, timeZone, suggested])

  const outsideEffectivePeriod =
    pickedSchedule !== undefined &&
    !isScheduleWithinEffectivePeriod(pickedSchedule, effectivePeriod)

  const handleFinish = async (values: FormValues) => {
    if (!values.schedule || submitting) return
    setSubmitting(true)
    setErrorMessage(null)
    try {
      const newJobId = await scheduleNextCleaningJob(supabase, {
        sourceJobId,
        schedule: wallClockToIso(values.schedule, timeZone),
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
      <Flex align="center" gap={8} wrap>
        <ColorMotifTag motif={recurringType.color_motif}>{recurringType.name}</ColorMotifTag>
        {effectivePeriod ? (
          <Typography.Text type="secondary">
            Effective: {formatEffectivePeriod(effectivePeriod)}
          </Typography.Text>
        ) : null}
      </Flex>

      <Typography.Text type="secondary">
        {clientName ? `${clientName} · ` : ''}
        Current clean: {formatSchedule(sourceSchedule, timeZone)}
      </Typography.Text>

      {scheduledId !== null ? (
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
      ) : !canSchedule ? (
        <Typography.Text type="secondary">No next cleaning job scheduled yet.</Typography.Text>
      ) : (
        <Form<FormValues>
          form={form}
          layout="vertical"
          initialValues={{ schedule: suggested }}
          onFinish={(values) => {
            void handleFinish(values)
          }}
        >
          <Form.Item
            label="Next date and time"
            name="schedule"
            extra={`Times are in ${timeZone}. Cleaners will be left unassigned; use Edit on the new job to assign cleaners or update details.`}
            rules={[{ required: true, message: 'Choose the next date and time' }]}
          >
            <DatePicker
              showTime={{ minuteStep: 15 }}
              format="ddd D MMM YYYY, h:mm A"
              style={{ width: '100%' }}
            />
          </Form.Item>

          {outsideEffectivePeriod && effectivePeriod ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              message={`This date is outside the effective period (${formatEffectivePeriod(effectivePeriod)}).`}
            />
          ) : null}

          {errorMessage ? (
            <Alert type="error" showIcon style={{ marginBottom: 12 }} message={errorMessage} />
          ) : null}

          <Space>
            <Button
              type="primary"
              htmlType="submit"
              icon={<CalendarOutlined />}
              loading={submitting}
            >
              Schedule next clean
            </Button>
            {secondaryAction}
          </Space>
        </Form>
      )}
    </Flex>
  )
}
