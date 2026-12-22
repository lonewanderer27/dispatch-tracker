import { useState } from 'react'
import { Flex, message, Popover } from 'antd'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { useSetCleaningJobStatus } from '@/features/cleaning-jobs/hooks/useSetCleaningJobStatus'
import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'

export interface CleaningStatusChoice {
  id: string
  name: string
  color_motif: string
}

interface Props {
  jobId: string
  clientName: string
  /** The status the job has when the list was loaded; the change is refused if it has moved on. */
  statusId: string
  statusName: string
  statusColor: string
  /** Every status, in life-cycle order. */
  statuses: CleaningStatusChoice[]
  onMarkedDone?: (jobId: string) => void
}

/**
 * The Status cell for a user who may change jobs. It always shows the status as its tag, so the row
 * keeps its height. A click opens a popup listing every status as a tag; picking one changes the job
 * and closes the popup.
 */
export function CleaningJobStatusSelect({
  jobId,
  clientName,
  statusId,
  statusName,
  statusColor,
  statuses,
  onMarkedDone,
}: Props) {
  const [open, setOpen] = useState(false)
  const { mutate, isPending } = useSetCleaningJobStatus()

  const choose = (newStatusId: string) => {
    setOpen(false)
    if (newStatusId === statusId) return
    mutate(
      { jobId, expectedStatusId: statusId, newStatusId },
      {
        onSuccess: () => {
          if (newStatusId === DONE_CLEANING_STATUS_ID) {
            onMarkedDone?.(jobId)
          }
        },
        onError: (err) => {
          void message.error(err instanceof Error ? err.message : 'Status change failed')
        },
      },
    )
  }

  const content = (
    <Flex vertical gap={6} style={{ minWidth: 150 }}>
      {statuses.map((status) => (
        <button
          key={status.id}
          type="button"
          disabled={isPending}
          aria-label={status.name}
          aria-current={status.id === statusId ? 'true' : undefined}
          onClick={() => {
            choose(status.id)
          }}
          style={{
            background: 'none',
            border: 'none',
            padding: 4,
            textAlign: 'left',
            cursor: 'pointer',
            borderRadius: 4,
            outline: status.id === statusId ? '1px solid #d9d9d9' : 'none',
          }}
        >
          <ColorMotifTag motif={status.color_motif}>{status.name}</ColorMotifTag>
        </button>
      ))}
    </Flex>
  )

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="bottomLeft"
      title="Change status"
      content={content}
    >
      <button
        type="button"
        aria-label={`Change status of ${clientName}`}
        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
      >
        <ColorMotifTag motif={statusColor}>{statusName}</ColorMotifTag>
      </button>
    </Popover>
  )
}
