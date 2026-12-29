import { Alert, Card, Empty, Skeleton, Tag, Typography } from 'antd'
import type { ReactNode } from 'react'

interface Props {
  title: string
  subtitle: string
  snapshot?: boolean
  isLoading: boolean
  error: Error | null
  isEmpty: boolean
  emptyText?: string
  height?: number
  children: ReactNode
}

/** Shared wrapper for every dashboard chart: uniform header, snapshot tag, loading, error and empty states. */
export function DashboardChartCard({
  title,
  subtitle,
  snapshot = false,
  isLoading,
  error,
  isEmpty,
  emptyText = 'No data in this period',
  height = 240,
  children,
}: Props) {
  return (
    <Card
      size="small"
      title={title}
      extra={
        snapshot ? (
          <Tag
            bordered={false}
            color="blue"
            style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: '18px', paddingInline: 6 }}
          >
            Snapshot
          </Tag>
        ) : undefined
      }
      style={{ height: '100%' }}
    >
      <Typography.Text
        type="secondary"
        style={{ display: 'block', fontSize: 12, marginBottom: 12 }}
      >
        {subtitle}
      </Typography.Text>
      {error ? (
        <Alert type="error" showIcon message="Chart failed to load" description={error.message} />
      ) : isLoading ? (
        <Skeleton active paragraph={{ rows: 5 }} />
      ) : isEmpty ? (
        <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />
        </div>
      ) : (
        <div style={{ height, width: '100%', minWidth: 0 }}>{children}</div>
      )}
    </Card>
  )
}
