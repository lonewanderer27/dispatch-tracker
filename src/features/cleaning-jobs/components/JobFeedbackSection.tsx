import { PlusOutlined } from '@ant-design/icons'
import { useCan } from '@refinedev/core'
import { Alert, Button, Empty, Flex, List, Rate, Skeleton, Typography } from 'antd'
import { useState } from 'react'
import { FeedbackModal } from '@/features/cleaning-jobs/components/FeedbackModal'
import { useClientFeedbacks } from '@/features/cleaning-jobs/hooks/useClientFeedbacks'
import { formatSchedule } from '@/shared/time-zone/timeZone'

const PREVIEW_COUNT = 3

interface Props {
  jobId: string | undefined
  clientName: string
  timeZone: string
  hideHeading?: boolean
  readOnly?: boolean
}

/**
 * The Feedback section of the Show page: the average and count, the newest feedbacks (3, then
 * Show all) and an Add button. Every read and write goes through FeedbackModal, so an item opens the
 * modal at that feedback and Add opens it on the New feedback form.
 */
export function JobFeedbackSection({
  jobId,
  clientName,
  timeZone,
  hideHeading = false,
  readOnly = false,
}: Props) {
  const { data, isLoading, error } = useClientFeedbacks(jobId)
  const { data: canCreate } = useCan({ resource: 'cleaning_feedbacks', action: 'create' })
  const [showAll, setShowAll] = useState(false)
  // `key` makes the modal start fresh each time it is opened.
  const [modal, setModal] = useState<{ index: number; mode: 'view' | 'new'; key: number } | null>(
    null,
  )

  const rows = data ?? []
  const average =
    rows.length === 0 ? 0 : rows.reduce((sum, row) => sum + row.rating, 0) / rows.length
  const visible = showAll ? rows : rows.slice(0, PREVIEW_COUNT)
  const mayAdd = canCreate?.can === true && !readOnly

  function open(index: number, mode: 'view' | 'new') {
    setModal((previous) => ({ index, mode, key: (previous?.key ?? 0) + 1 }))
  }

  const addButton = (primary: boolean) => (
    <Button
      type={primary ? 'primary' : 'default'}
      icon={<PlusOutlined />}
      onClick={() => {
        open(0, 'new')
      }}
    >
      Add feedback
    </Button>
  )

  let content
  if (isLoading) {
    content = <Skeleton active paragraph={{ rows: 2 }} />
  } else if (error) {
    content = <Alert type="error" showIcon message={error.message} />
  } else if (rows.length === 0) {
    content = (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="No feedback yet"
        style={{ marginBlock: 8 }}
      >
        {mayAdd && addButton(true)}
      </Empty>
    )
  } else {
    content = (
      <>
        <Flex justify="space-between" align="center" wrap gap={8} style={{ marginBottom: 8 }}>
          <Flex align="center" gap={8}>
            <Rate disabled allowHalf value={Math.round(average * 2) / 2} />
            <Typography.Text strong>{average.toFixed(1)}</Typography.Text>
            <Typography.Text type="secondary">
              · {rows.length} {rows.length === 1 ? 'feedback' : 'feedbacks'}
            </Typography.Text>
          </Flex>
          {mayAdd && addButton(false)}
        </Flex>
        <List
          dataSource={visible}
          renderItem={(item, index) => (
            <List.Item style={{ padding: 0 }}>
              <Button
                type="text"
                block
                aria-label={`Feedback ${String(index + 1)} of ${String(rows.length)}, ${String(item.rating)} out of 5 stars`}
                style={{
                  height: 'auto',
                  padding: '12px 8px',
                  textAlign: 'left',
                  whiteSpace: 'normal',
                  display: 'block',
                }}
                onClick={() => {
                  open(index, 'view')
                }}
              >
                <Flex align="center" gap={8}>
                  <Rate disabled value={item.rating} style={{ fontSize: 14 }} />
                  <Typography.Text type="secondary">
                    {formatSchedule(item.created_at, timeZone)}
                  </Typography.Text>
                </Flex>
                {item.feedback === null ? (
                  <Typography.Text type="secondary">No comment</Typography.Text>
                ) : (
                  <Typography.Paragraph
                    ellipsis={{ rows: 3 }}
                    style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}
                  >
                    {item.feedback}
                  </Typography.Paragraph>
                )}
              </Button>
            </List.Item>
          )}
        />
        {rows.length > PREVIEW_COUNT && (
          <Button
            type="link"
            onClick={() => {
              setShowAll(!showAll)
            }}
          >
            {showAll ? 'Show fewer' : `Show all ${String(rows.length)}`}
          </Button>
        )}
      </>
    )
  }

  return (
    <>
      {hideHeading ? null : (
        <Typography.Title level={5} style={{ marginTop: 24 }}>
          Feedback
        </Typography.Title>
      )}
      {content}
      {modal && jobId && (
        <FeedbackModal
          key={modal.key}
          job={{ id: jobId, client_name: clientName }}
          timeZone={timeZone}
          initialIndex={modal.index}
          initialMode={modal.mode}
          readOnly={readOnly}
          onClose={() => {
            setModal(null)
          }}
        />
      )}
    </>
  )
}
