import { useState, type ReactNode } from 'react'
import { Button, Checkbox, Flex, message, Popover } from 'antd'
import { useSetCleaningJobCleaners } from '@/features/cleaning-jobs/hooks/useSetCleaningJobCleaners'
import './CleaningJobAssigneesSelect.css'
import { PreferredStar } from '@/features/cleaning-jobs/components/PreferredStar'

export interface CleanerChoice {
  id: string
  name: string
  /** The client's preferred cleaner: shown with the star. */
  preferred?: boolean
}

interface Props {
  jobId: string
  /** The job's client: the star on a cleaner marks them as preferred for this client. */
  clientId?: string
  clientName: string
  /** The cleaners on the job when the list was loaded; the change is refused if they have moved on. */
  assigned: CleanerChoice[]
  /** Every cleaner a job can take. */
  cleaners: CleanerChoice[]
  /** The cell's content as the list shows it, which stays the same when the popup opens. */
  children: ReactNode
}

/**
 * The Assignee cell for a user who may change jobs. The cell shows the cleaners as they always
 * were; a click opens a popup with a checkbox per cleaner. Save applies the picked cleaners, Cancel
 * closes the popup without a change.
 */
export function CleaningJobAssigneesSelect({
  jobId,
  clientId,
  clientName,
  assigned,
  cleaners,
  children,
}: Props) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const { mutate, isPending } = useSetCleaningJobCleaners()

  const handleOpenChange = (next: boolean) => {
    if (next) setPicked(assigned.map((cleaner) => cleaner.id))
    setOpen(next)
  }

  const save = () => {
    mutate(
      {
        jobId,
        expectedCleanerIds: assigned.map((cleaner) => cleaner.id),
        cleanerIds: picked,
      },
      {
        onSuccess: () => {
          setOpen(false)
        },
        onError: (err) => {
          void message.error(err instanceof Error ? err.message : 'Assignee change failed')
        },
      },
    )
  }

  const content = (
    <Flex vertical gap="small" style={{ width: 240 }}>
      <Checkbox.Group
        value={picked}
        onChange={(values) => {
          setPicked(values)
        }}
        options={cleaners.map((cleaner) => ({
          value: cleaner.id,
          label: (
            <span
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span>{cleaner.name}</span>
              <PreferredStar
                clientId={clientId}
                cleanerId={cleaner.id}
                preferred={Boolean(cleaner.preferred)}
              />
            </span>
          ),
        }))}
        className="assignee-checkboxes"
      />
      <Flex justify="flex-end" gap="small">
        <Button
          size="small"
          onClick={() => {
            setOpen(false)
          }}
        >
          Cancel
        </Button>
        <Button size="small" type="primary" loading={isPending} onClick={save}>
          Save
        </Button>
      </Flex>
    </Flex>
  )

  return (
    <Popover
      open={open}
      onOpenChange={handleOpenChange}
      trigger="click"
      placement="bottomLeft"
      title="Change assignees"
      content={content}
    >
      <button
        type="button"
        aria-label={`Change assignees of ${clientName}`}
        style={{
          display: 'block',
          width: '100%',
          background: 'none',
          border: 'none',
          padding: 0,
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        {children}
      </button>
    </Popover>
  )
}
