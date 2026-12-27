import { useEffect } from 'react'
import { Form, Input, Modal, Typography } from 'antd'
import { formatSchedule } from '@/shared/time-zone/timeZone'

export interface CancelTargetJob {
  id: string
  clientName: string
  schedule?: string
}

interface Props {
  job: CancelTargetJob | null
  timeZone: string
  submitting?: boolean
  onConfirm: (reason: string | null) => void | Promise<void>
  onClose: () => void
}

interface FormValues {
  reason?: string
}

/**
 * Confirmation modal shown before cancelling a cleaning job. Lets the user enter an optional
 * cancellation reason and explains that cancelled jobs become locked and can be rescheduled once.
 */
export function CancelJobModal({ job, timeZone, submitting = false, onConfirm, onClose }: Props) {
  const [form] = Form.useForm<FormValues>()

  useEffect(() => {
    if (!job) return
    form.resetFields()
  }, [form, job])

  async function handleFinish(values: FormValues) {
    if (!job || submitting) return
    const trimmed = values.reason?.trim() ?? ''
    await onConfirm(trimmed.length > 0 ? trimmed : null)
  }

  return (
    <Modal
      open={job !== null}
      title={job ? `Cancel ${job.clientName}'s cleaning job?` : 'Cancel cleaning job?'}
      okText="Cancel job"
      okButtonProps={{ danger: true }}
      cancelText="Keep job"
      confirmLoading={submitting}
      destroyOnHidden
      onOk={() => {
        form.submit()
      }}
      onCancel={onClose}
    >
      {job?.schedule ? (
        <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
          Scheduled: {formatSchedule(job.schedule, timeZone)}
        </Typography.Paragraph>
      ) : null}
      <Typography.Paragraph>
        Cancelling cannot be undone. Cancelled cleaning jobs cannot be edited, though they can be
        rescheduled once into a new Booked job.
      </Typography.Paragraph>
      <Form<FormValues>
        form={form}
        layout="vertical"
        onFinish={(values) => void handleFinish(values)}
      >
        <Form.Item name="reason" label="Cancellation reason">
          <Input.TextArea rows={3} maxLength={500} placeholder="Why it was cancelled (optional)" />
        </Form.Item>
      </Form>
    </Modal>
  )
}
