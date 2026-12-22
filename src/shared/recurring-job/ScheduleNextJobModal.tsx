import { Button, Modal } from 'antd'
import type { RecurringJobCheckRecord } from '@/shared/recurring-job/recurringTypes'
import { ScheduleNextCleaningJob } from '@/shared/recurring-job/ScheduleNextCleaningJob'

export interface ScheduleNextJobModalProps {
  record: RecurringJobCheckRecord | null
  timeZone: string
  canSchedule: boolean
  onClose: () => void
  onEditNavigate?: () => void
}

/**
 * Modal presented by post-Done checks when a completed recurring job does not yet have a follow-up
 * cleaning job scheduled. Wraps `ScheduleNextCleaningJob`.
 */
export function ScheduleNextJobModal({
  record,
  timeZone,
  canSchedule,
  onClose,
  onEditNavigate,
}: ScheduleNextJobModalProps) {
  return (
    <Modal
      open={record !== null}
      title="Schedule next recurring clean"
      footer={null}
      destroyOnHidden
      onCancel={onClose}
    >
      {record ? (
        <ScheduleNextCleaningJob
          key={record.cleaning_job_id}
          sourceJobId={record.cleaning_job_id}
          sourceSchedule={record.cleaning_jobs.schedule}
          clientName={record.cleaning_jobs.clients?.name}
          recurringType={record.recurring_types}
          effectivePeriod={record.effective_period}
          nextCleaningJobId={record.next_cleaning_job_id}
          timeZone={timeZone}
          canSchedule={canSchedule}
          onEditNavigate={onEditNavigate ?? onClose}
          secondaryAction={<Button onClick={onClose}>Close</Button>}
        />
      ) : null}
    </Modal>
  )
}
