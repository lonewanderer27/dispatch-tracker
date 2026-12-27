import { LeftOutlined, RightOutlined } from '@ant-design/icons'
import { useCan } from '@refinedev/core'
import {
  Alert,
  Button,
  ConfigProvider,
  Empty,
  Flex,
  Grid,
  Input,
  Modal,
  Rate,
  Skeleton,
  Space,
  theme,
  Tooltip,
  Typography,
} from 'antd'
import { useEffect, useState } from 'react'
import { useClientFeedbacks } from '@/features/cleaning-jobs/hooks/useClientFeedbacks'
import { useCreateClientFeedback } from '@/features/cleaning-jobs/hooks/useCreateClientFeedback'
import { useUpdateClientFeedback } from '@/features/cleaning-jobs/hooks/useUpdateClientFeedback'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import type { CleaningJobListRow } from '@/types/db'

interface Props {
  /** The job the feedback belongs to; the modal is open while it is set. */
  job: Pick<CleaningJobListRow, 'id' | 'client_name'> | null
  timeZone: string
  onClose: () => void
  /** The feedback to show first (0 is the newest). */
  initialIndex?: number
  /** Open straight into the New feedback form. */
  initialMode?: 'view' | 'new'
  /** Disables creating or editing feedback (used on Cancelled jobs). */
  readOnly?: boolean
}

type Mode = 'view' | 'edit' | 'new'

/**
 * One feedback of a job at a time, newest first, opened from the Feedback column. Back (newer) and
 * Next (older) step through them, with the stars as the title. Update edits the shown feedback
 * and New feedback adds one; a job with no feedback opens straight into New feedback. Mount it
 * with `key={job?.id}` so its state resets for each job.
 */
export function FeedbackModal({
  job,
  timeZone,
  onClose,
  initialIndex = 0,
  initialMode = 'view',
  readOnly = false,
}: Props) {
  const { data, isLoading, error } = useClientFeedbacks(job?.id)
  const { data: canCreate } = useCan({ resource: 'cleaning_feedbacks', action: 'create' })
  const { data: canUpdate } = useCan({ resource: 'cleaning_feedbacks', action: 'edit' })
  const create = useCreateClientFeedback()
  const update = useUpdateClientFeedback()
  const screens = Grid.useBreakpoint()
  const { token } = theme.useToken()
  const [confirmModal, confirmHolder] = Modal.useModal()
  const [index, setIndex] = useState(initialIndex)
  const [chosenMode, setChosenMode] = useState<Mode>(initialMode)
  const [rating, setRating] = useState(0)
  const [text, setText] = useState('')

  const feedbacks = data ?? []
  const last = Math.max(feedbacks.length - 1, 0)
  const position = Math.min(index, last)
  const current = feedbacks[position]
  const allowCreate = canCreate?.can === true && !readOnly
  const allowUpdate = canUpdate?.can === true && !readOnly
  const noFeedback = !isLoading && !error && feedbacks.length === 0
  const mode: Mode = chosenMode === 'view' && noFeedback && allowCreate ? 'new' : chosenMode
  const editing = mode !== 'view'
  const saving = create.isPending || update.isPending
  const saveError = create.error ?? update.error
  const baseRating = mode === 'edit' ? (current?.rating ?? 0) : 0
  const baseText = mode === 'edit' ? (current?.feedback ?? '') : ''
  const dirty = editing && (rating !== baseRating || text !== baseText)
  const canStep = !editing && feedbacks.length > 1

  function goTo(next: number) {
    setIndex(Math.min(Math.max(next, 0), last))
  }

  // Left and Right arrows step through the feedbacks while the modal only shows one.
  useEffect(() => {
    if (job === null || !canStep) return
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return
      if (event.key === 'ArrowLeft') setIndex((value) => Math.max(value - 1, 0))
      if (event.key === 'ArrowRight') setIndex((value) => Math.min(value + 1, last))
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [job, canStep, last])

  function confirmDiscard(then: () => void) {
    if (!dirty) {
      then()
      return
    }
    confirmModal.confirm({
      title: 'Discard changes?',
      okText: 'Discard',
      cancelText: 'Keep editing',
      onOk: then,
    })
  }

  function startEdit() {
    if (!current) return
    setRating(current.rating)
    setText(current.feedback ?? '')
    setChosenMode('edit')
  }

  function startNew() {
    setRating(0)
    setText('')
    setChosenMode('new')
  }

  function cancel() {
    confirmDiscard(() => {
      create.reset()
      update.reset()
      if (noFeedback) onClose()
      else setChosenMode('view')
    })
  }

  function save() {
    if (!job || rating < 1 || saving) return
    const feedback = text.trim() === '' ? null : text.trim()
    if (mode === 'new') {
      create.mutate(
        { cleaningJobId: job.id, rating, feedback },
        {
          onSuccess: () => {
            setIndex(0)
            setChosenMode('view')
          },
        },
      )
    } else if (current) {
      update.mutate(
        { id: current.id, rating, feedback },
        {
          onSuccess: () => {
            setChosenMode('view')
          },
        },
      )
    }
  }

  const compact = screens.sm === false
  const label = current
    ? `Feedback ${String(position + 1)} of ${String(feedbacks.length)}, ${String(current.rating)} out of 5 stars`
    : 'Feedback'

  const title = editing ? (
    mode === 'new' ? (
      'New feedback'
    ) : (
      'Edit feedback'
    )
  ) : (
    <Flex
      justify={canStep ? 'space-between' : 'center'}
      align="center"
      role="group"
      aria-label={label}
      style={{ marginRight: 24 }}
    >
      {canStep && (
        <Tooltip title="Newer">
          <Button
            aria-label="Back"
            icon={<LeftOutlined />}
            disabled={position <= 0}
            onClick={() => {
              goTo(position - 1)
            }}
          >
            {compact ? null : 'Back'}
          </Button>
        </Tooltip>
      )}
      <Rate disabled value={current?.rating ?? 0} />
      {canStep && (
        <Tooltip title="Older">
          <Button
            aria-label="Next"
            disabled={position >= last}
            onClick={() => {
              goTo(position + 1)
            }}
          >
            {compact ? null : 'Next'} <RightOutlined />
          </Button>
        </Tooltip>
      )}
    </Flex>
  )

  const buttons = editing ? (
    <Space>
      <Button onClick={cancel} disabled={saving}>
        Cancel
      </Button>
      <Button type="primary" onClick={save} loading={saving} disabled={rating < 1}>
        Save
      </Button>
    </Space>
  ) : (
    <Space>
      {allowCreate && <Button onClick={startNew}>New feedback</Button>}
      {current && allowUpdate && !error && (
        <Button type="primary" onClick={startEdit}>
          Update
        </Button>
      )}
    </Space>
  )

  const footer = (
    <Flex justify="space-between" align="center">
      <Typography.Text type="secondary">
        {!editing && current ? `${String(position + 1)} of ${String(feedbacks.length)}` : ''}
      </Typography.Text>
      {buttons}
    </Flex>
  )

  let body
  if (editing) {
    body = (
      <Flex vertical gap={20}>
        {saveError && <Alert type="error" showIcon message={saveError.message} />}
        <Flex vertical gap={8}>
          <Typography.Text strong>Rating</Typography.Text>
          <ConfigProvider theme={{ components: { Rate: { starBg: token.colorTextQuaternary } } }}>
            <Rate allowClear={false} value={rating} onChange={setRating} style={{ fontSize: 28 }} />
          </ConfigProvider>
          {rating < 1 && <Typography.Text type="secondary">Pick a rating to save</Typography.Text>}
        </Flex>
        <Flex vertical gap={8}>
          <Typography.Text strong>Feedback</Typography.Text>
          <Input.TextArea
            autoFocus
            rows={5}
            value={text}
            placeholder="What did the client say about the clean?"
            onChange={(event) => {
              setText(event.target.value)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) save()
            }}
          />
        </Flex>
      </Flex>
    )
  } else if (isLoading) {
    body = <Skeleton active paragraph={{ rows: 2 }} />
  } else if (error) {
    body = <Alert type="error" showIcon message={error.message} />
  } else if (current) {
    body = (
      <>
        <div>
          {current.feedback ?? <Typography.Text type="secondary">No comment</Typography.Text>}
        </div>
        <Typography.Text type="secondary">
          {formatSchedule(current.created_at, timeZone)}
        </Typography.Text>
      </>
    )
  } else {
    body = <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No feedback yet" />
  }

  return (
    <Modal
      open={job !== null}
      styles={{ footer: { marginTop: 24 } }}
      title={title}
      footer={footer}
      maskClosable={!editing}
      onCancel={() => {
        confirmDiscard(onClose)
      }}
    >
      {job && (
        <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
          {job.client_name}
        </Typography.Text>
      )}
      {body}
      {confirmHolder}
    </Modal>
  )
}
