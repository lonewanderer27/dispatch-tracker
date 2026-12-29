import { useState } from 'react'
import { ClockCircleOutlined } from '@ant-design/icons'
import {
  Alert,
  App,
  Button,
  Divider,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Typography,
  theme,
} from 'antd'
import { HourExtensionHistory } from '@/features/cleaning-jobs/components/HourExtensionHistory'
import { useCleaningJobHourDurations } from '@/features/cleaning-jobs/hooks/useCleaningJobHourDurations'
import { useExtendCleaningJobHours } from '@/features/cleaning-jobs/hooks/useExtendCleaningJobHours'
import {
  CUSTOM_REASON_VALUE,
  EXTENSION_HOUR_SUGGESTIONS,
  EXTENSION_REASON_OPTIONS,
  formatExtendDelta,
  formatHours,
} from '@/features/cleaning-jobs/utils/hoursFormat'
import { formatSchedule } from '@/shared/time-zone/timeZone'

export interface ExtendHoursTargetJob {
  id: string
  clientName: string
  schedule: string
  originalHours: number
  currentHours: number
}

interface Props {
  job: ExtendHoursTargetJob | null
  timeZone: string
  onClose: () => void
}

interface FormValues {
  extendBy?: number | null
  reasonPreset?: string
  customReason?: string
}

/**
 * Modal shown for an In Progress job so operations can view current/original hours,
 * extend by suggested or arbitrary hours with a preset or custom reason, and inspect history.
 */
export function ExtendHoursModal({ job, ...props }: Props) {
  if (!job) return null
  return <ExtendHoursModalContent key={job.id} job={job} {...props} />
}

interface ContentProps extends Omit<Props, 'job'> {
  job: ExtendHoursTargetJob
}

function ExtendHoursModalContent({ job, timeZone, onClose }: ContentProps) {
  const { token } = theme.useToken()
  const [form] = Form.useForm<FormValues>()
  const { message } = App.useApp()
  const { mutateAsync, isPending } = useExtendCleaningJobHours()
  const durationsQuery = useCleaningJobHourDurations(job.id, true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const durations = durationsQuery.data ?? []
  const latestDuration = durations.at(-1)
  const currentAssignedHours = latestDuration ? latestDuration.new_hours : job.currentHours
  const watchedExtendBy = Form.useWatch('extendBy', form)
  const watchedReasonPreset = Form.useWatch('reasonPreset', form)
  const isCustomReason = watchedReasonPreset === CUSTOM_REASON_VALUE
  const previewTotal =
    typeof watchedExtendBy === 'number' && Number.isFinite(watchedExtendBy) && watchedExtendBy > 0
      ? Number((currentAssignedHours + watchedExtendBy).toFixed(2))
      : null

  async function handleFinish(values: FormValues) {
    if (isPending || typeof values.extendBy !== 'number') return
    const resolvedReason =
      values.reasonPreset === CUSTOM_REASON_VALUE
        ? (values.customReason?.trim() ?? '')
        : (values.reasonPreset ?? '')
    if (!resolvedReason) return

    setErrorMessage(null)
    try {
      await mutateAsync({
        jobId: job.id,
        extendBy: values.extendBy,
        reason: resolvedReason,
        expectedHours: currentAssignedHours,
      })
      void message.success('Cleaning hours extended')
      onClose()
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to extend cleaning hours')
    }
  }

  return (
    <Modal
      open
      title={
        <Flex align="center" gap={8}>
          <ClockCircleOutlined style={{ color: token.colorPrimary }} />
          <span>{`Extend hours for ${job.clientName}`}</span>
        </Flex>
      }
      okText="Extend hours"
      okButtonProps={{ loading: isPending }}
      cancelButtonProps={{ disabled: isPending }}
      onCancel={onClose}
      onOk={() => {
        form.submit()
      }}
      destroyOnHidden
      width={540}
    >
      <Typography.Paragraph type="secondary" style={{ marginBottom: 14 }}>
        Scheduled: {formatSchedule(job.schedule, timeZone)}
      </Typography.Paragraph>

      <Flex
        align="center"
        style={{
          padding: '10px 14px',
          marginBottom: 16,
          borderRadius: token.borderRadiusLG,
          background: token.colorFillAlter,
          border: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <Flex vertical gap={2} style={{ flex: 1, minWidth: 0 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Original hours
          </Typography.Text>
          <Typography.Text strong style={{ fontSize: 16 }}>
            {formatHours(job.originalHours)}
          </Typography.Text>
        </Flex>
        <Divider type="vertical" style={{ height: 32, marginInline: 12 }} />
        <Flex vertical gap={2} style={{ flex: 1, minWidth: 0 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Current hours
          </Typography.Text>
          <Typography.Text strong style={{ fontSize: 16 }}>
            {formatHours(currentAssignedHours)}
          </Typography.Text>
        </Flex>
        <Divider type="vertical" style={{ height: 32, marginInline: 12 }} />
        <Flex vertical gap={2} style={{ flex: 1, minWidth: 0 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            New total
          </Typography.Text>
          <Typography.Text
            strong
            style={{
              fontSize: 16,
              color: previewTotal !== null ? token.colorSuccess : token.colorTextQuaternary,
            }}
          >
            {previewTotal !== null ? formatHours(previewTotal) : '—'}
          </Typography.Text>
        </Flex>
      </Flex>

      <Form<FormValues>
        form={form}
        layout="vertical"
        onFinish={(values) => {
          void handleFinish(values)
        }}
      >
        <Form.Item
          label="Extend by (hours)"
          name="extendBy"
          extra={
            <Flex wrap gap={6} style={{ marginTop: 8 }}>
              {EXTENSION_HOUR_SUGGESTIONS.map((delta) => (
                <Button
                  key={delta}
                  size="small"
                  shape="round"
                  type={watchedExtendBy === delta ? 'primary' : 'default'}
                  onClick={() => {
                    form.setFieldValue('extendBy', delta)
                  }}
                >
                  {formatExtendDelta(delta)}
                </Button>
              ))}
            </Flex>
          }
          rules={[
            {
              required: true,
              type: 'number',
              min: 0.25,
              max: 24,
              message: 'Enter hours to add from 0.25 to 24',
            },
          ]}
        >
          <InputNumber
            min={0.25}
            max={24}
            step={0.5}
            precision={2}
            placeholder="e.g. 1.5"
            style={{ width: '100%' }}
          />
        </Form.Item>

        <Form.Item
          label="Reason"
          name="reasonPreset"
          rules={[{ required: true, message: 'Select a reason' }]}
        >
          <Select
            placeholder="Choose why hours are being extended"
            options={[...EXTENSION_REASON_OPTIONS]}
            onChange={(value: string) => {
              if (value !== CUSTOM_REASON_VALUE) {
                form.setFieldValue('customReason', undefined)
              }
            }}
          />
        </Form.Item>

        {isCustomReason ? (
          <Form.Item
            label="Custom reason"
            name="customReason"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Enter a custom reason',
              },
            ]}
          >
            <Input.TextArea
              rows={3}
              maxLength={500}
              showCount
              placeholder="Describe why extra hours are needed"
            />
          </Form.Item>
        ) : null}

        {errorMessage ? (
          <Alert type="error" showIcon message={errorMessage} style={{ marginBottom: 12 }} />
        ) : null}
      </Form>

      <Typography.Text
        type="secondary"
        strong
        style={{ display: 'block', fontSize: 12, marginBottom: 8 }}
      >
        Extension history
      </Typography.Text>
      <div
        style={{
          padding: '10px 14px',
          borderRadius: token.borderRadiusLG,
          background: token.colorFillAlter,
          border: `1px solid ${token.colorBorderSecondary}`,
          maxHeight: 200,
          overflowY: 'auto',
        }}
      >
        {durationsQuery.error ? (
          <Alert type="error" showIcon message={durationsQuery.error.message} />
        ) : (
          <HourExtensionHistory
            originalHours={job.originalHours}
            extensions={durations}
            loading={durationsQuery.isLoading}
            timeZone={timeZone}
            emptyText="No previous extensions"
          />
        )}
      </div>
    </Modal>
  )
}
