import { useState } from 'react'
import { CalendarOutlined } from '@ant-design/icons'
import { Alert, App, DatePicker, Form, Modal, Typography } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useNavigate } from 'react-router'
import { useRescheduleCleaningJob } from '@/features/cleaning-jobs/hooks/useRescheduleCleaningJob'
import { todayInTimeZone } from '@/shared/date-range/dateRange'
import { isScheduleInPast, wallClockToIso } from '@/shared/recurring-job/suggestNextSchedule'
import { formatSchedule } from '@/shared/time-zone/timeZone'

export interface RescheduleTargetJob {
  id: string
  clientName: string
  schedule: string
}

interface Props {
  job: RescheduleTargetJob | null
  timeZone: string
  onClose: () => void
}

interface FormValues {
  schedule?: Dayjs
}

/**
 * Modal for rescheduling a Cancelled cleaning job into a new Booked job at a chosen future date
 * and time. Leaves cleaners unassigned and opens the newly created job's edit page.
 */
export function RescheduleJobModal({ job, ...props }: Props) {
  if (!job) return null
  return <RescheduleJobModalContent key={job.id} job={job} {...props} />
}

interface ContentProps extends Omit<Props, 'job'> {
  job: RescheduleTargetJob
}

function RescheduleJobModalContent({ job, timeZone, onClose }: ContentProps) {
  const [form] = Form.useForm<FormValues>()
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { mutateAsync, isPending } = useRescheduleCleaningJob()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function handleFinish(values: FormValues) {
    if (!values.schedule || !values.schedule.isValid() || isPending) return
    setErrorMessage(null)
    try {
      const newJobId = await mutateAsync({
        sourceJobId: job.id,
        schedule: wallClockToIso(values.schedule, timeZone),
        timeZone,
      })
      void message.success('Cleaning job rescheduled')
      onClose()
      void navigate(`/cleaning-jobs/edit/${newJobId}`)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to reschedule cleaning job')
    }
  }

  return (
    <Modal
      open
      title="Reschedule cleaning job"
      okText="Reschedule"
      okButtonProps={{
        icon: <CalendarOutlined />,
        loading: isPending,
      }}
      cancelButtonProps={{ disabled: isPending }}
      onCancel={onClose}
      onOk={() => {
        form.submit()
      }}
      destroyOnHidden
    >
      <Form<FormValues>
        form={form}
        layout="vertical"
        requiredMark={false}
        onFinish={(values) => {
          void handleFinish(values)
        }}
      >
        <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
          Creates a new <strong>Booked</strong> job for <strong>{job.clientName}</strong>{' '}
          (originally {formatSchedule(job.schedule, timeZone)}) with cleaners unassigned.
        </Typography.Paragraph>

        <Form.Item
          label="New date and time"
          name="schedule"
          extra={`Times in ${timeZone}`}
          rules={[
            { required: true, message: 'Choose the new date and time' },
            {
              validator(_, value: Dayjs | null | undefined) {
                if (!value) return Promise.resolve()
                if (!value.isValid()) {
                  return Promise.reject(new Error('Enter a valid date and time'))
                }
                if (isScheduleInPast(value, timeZone)) {
                  return Promise.reject(
                    new Error('Rescheduled date and time cannot be in the past'),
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

        {errorMessage ? (
          <Alert type="error" showIcon message={errorMessage} style={{ marginTop: 8 }} />
        ) : null}
      </Form>
    </Modal>
  )
}
