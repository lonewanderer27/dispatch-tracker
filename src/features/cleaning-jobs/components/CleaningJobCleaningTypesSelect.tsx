import { useState, type ReactNode } from 'react'
import { Button, Checkbox, Flex, message, Popover } from 'antd'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { useSetCleaningJobCleaningTypes } from '@/features/cleaning-jobs/hooks/useSetCleaningJobCleaningTypes'

export interface CleaningTypeChoice {
  id: string
  name: string
  color_motif: string
}

interface Props {
  jobId: string
  clientName: string
  /** The types on the job when the list was loaded; the change is refused if they have moved on. */
  assignedIds: string[]
  /** Every cleaning type, in name order. */
  types: CleaningTypeChoice[]
  /** The cell's content as the list shows it, which stays the same when the popup opens. */
  children: ReactNode
}

/**
 * The Cleaning Type cell for a user who may change jobs. The cell shows the types as they always
 * were; a click opens a popup with a checkbox per type. A job keeps at least one type, so Save stays
 * off until one is picked.
 */
export function CleaningJobCleaningTypesSelect({
  jobId,
  clientName,
  assignedIds,
  types,
  children,
}: Props) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const { mutate, isPending } = useSetCleaningJobCleaningTypes()

  const handleOpenChange = (next: boolean) => {
    if (next) setPicked(assignedIds)
    setOpen(next)
  }

  const save = () => {
    mutate(
      { jobId, expectedTypeIds: assignedIds, typeIds: picked },
      {
        onSuccess: () => {
          setOpen(false)
        },
        onError: (err) => {
          void message.error(err instanceof Error ? err.message : 'Cleaning type change failed')
        },
      },
    )
  }

  const content = (
    <Flex vertical gap="small" style={{ minWidth: 200 }}>
      <Checkbox.Group
        value={picked}
        onChange={(values) => {
          setPicked(values)
        }}
        options={types.map((type) => ({
          value: type.id,
          label: <ColorMotifTag motif={type.color_motif}>{type.name}</ColorMotifTag>,
        }))}
        style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}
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
        <Button
          size="small"
          type="primary"
          loading={isPending}
          disabled={picked.length === 0}
          onClick={save}
        >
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
      title="Change cleaning type"
      content={content}
    >
      <button
        type="button"
        aria-label={`Change cleaning type of ${clientName}`}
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
