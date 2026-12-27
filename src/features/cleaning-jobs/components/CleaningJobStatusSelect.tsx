import { useState } from 'react'
import { Flex, message, Popover, Tooltip } from 'antd'
import { CancelJobModal } from '@/features/cleaning-jobs/components/CancelJobModal'
import { canTransitionToCancelled } from '@/features/cleaning-jobs/utils/cleaningJobStatusRules'
import { useSetCleaningJobStatus } from '@/features/cleaning-jobs/hooks/useSetCleaningJobStatus'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { DONE_CLEANING_STATUS_ID } from '@/shared/recurring-job/recurringTypes'
import { CANCELLED_CLEANING_STATUS_ID } from '@/shared/status-stepper/lifecycleStatus'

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
  schedule?: string
  timeZone?: string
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
  schedule,
  timeZone = 'UTC',
  onMarkedDone,
}: Props) {
  const [open, setOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const { mutate, isPending } = useSetCleaningJobStatus()

  const allowCancel = canTransitionToCancelled(statusId, statusName)

  const choose = (newStatusId: string) => {
    if (newStatusId === CANCELLED_CLEANING_STATUS_ID && !allowCancel) return
    setOpen(false)
    if (newStatusId === statusId) return
    if (newStatusId === CANCELLED_CLEANING_STATUS_ID) {
      setCancelOpen(true)
      return
    }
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
      {statuses.map((status) => {
        const disabled = isPending || (status.id === CANCELLED_CLEANING_STATUS_ID && !allowCancel)
        const button = (
          <button
            key={status.id}
            type="button"
            disabled={disabled}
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
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled && !isPending ? 0.45 : 1,
              borderRadius: 4,
              outline: status.id === statusId ? '1px solid #d9d9d9' : 'none',
            }}
          >
            <ColorMotifTag motif={status.color_motif}>{status.name}</ColorMotifTag>
          </button>
        )
        return status.id === CANCELLED_CLEANING_STATUS_ID && !allowCancel ? (
          <Tooltip
            key={status.id}
            title="Only Booked, Confirmed, or In Progress jobs can be cancelled"
          >
            {button}
          </Tooltip>
        ) : (
          button
        )
      })}
    </Flex>
  )

  return (
    <>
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
      <CancelJobModal
        job={cancelOpen ? { id: jobId, clientName, schedule } : null}
        timeZone={timeZone}
        submitting={isPending}
        onConfirm={(reason) => {
          mutate(
            {
              jobId,
              expectedStatusId: statusId,
              newStatusId: CANCELLED_CLEANING_STATUS_ID,
              cancellationReason: reason,
            },
            {
              onSuccess: () => {
                setCancelOpen(false)
              },
              onError: (err) => {
                void message.error(err instanceof Error ? err.message : 'Status change failed')
              },
            },
          )
        }}
        onClose={() => {
          setCancelOpen(false)
        }}
      />
    </>
  )
}
