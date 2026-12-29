import { Flex, Spin, Typography, theme } from 'antd'
import { formatHours } from '@/features/cleaning-jobs/utils/hoursFormat'
import { ColorMotifTag } from '@/shared/color-motif/ColorMotifTag'
import { formatSchedule } from '@/shared/time-zone/timeZone'
import type { CleaningJobHourDuration } from '@/types/db'

interface Props {
  originalHours: number | undefined
  extensions: readonly CleaningJobHourDuration[]
  timeZone: string
  loading?: boolean
  emptyText?: string
}

interface ExtensionTimelineItem {
  id: string
  previousHours: number
  newHours: number
  delta: number
  reason: string
  createdAt: string
}

function buildTimelineItems(
  originalHours: number,
  extensions: readonly CleaningJobHourDuration[],
): ExtensionTimelineItem[] {
  return extensions
    .map((entry, index) => {
      const previousHours =
        index === 0 ? originalHours : (extensions[index - 1]?.new_hours ?? originalHours)
      const delta = Number((entry.new_hours - previousHours).toFixed(2))
      return {
        id: entry.id,
        previousHours,
        newHours: entry.new_hours,
        delta,
        reason: entry.reason,
        createdAt: entry.created_at,
      }
    })
    .reverse()
}

/**
 * Displays the chronological extension history (rendered newest-first) for a cleaning job,
 * shared by ExtendHoursModal and CleaningJobShow.
 */
export function HourExtensionHistory({
  originalHours,
  extensions,
  timeZone,
  loading = false,
  emptyText = 'No hour extensions',
}: Props) {
  const { token } = theme.useToken()

  if (loading) {
    return <Spin size="small" />
  }

  if (extensions.length === 0 || originalHours === undefined) {
    return <Typography.Text type="secondary">{emptyText}</Typography.Text>
  }

  const items = buildTimelineItems(originalHours, extensions)

  return (
    <Flex vertical>
      {items.map((item, index) => (
        <div
          key={item.id}
          style={{
            paddingTop: index === 0 ? 0 : 10,
            paddingBottom: index === items.length - 1 ? 0 : 10,
            borderTop: index === 0 ? 'none' : `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <Flex justify="space-between" align="center" wrap gap={6}>
            <Flex align="center" gap={8} wrap>
              <span
                aria-hidden="true"
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  backgroundColor: index === 0 ? token.colorPrimary : token.colorTextQuaternary,
                  flexShrink: 0,
                }}
              />
              <Typography.Text strong>
                {`${formatHours(item.previousHours)} → ${formatHours(item.newHours)}`}
              </Typography.Text>
              <ColorMotifTag motif="magenta" style={{ marginInlineEnd: 0 }}>
                {`+${formatHours(item.delta)}`}
              </ColorMotifTag>
            </Flex>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {formatSchedule(item.createdAt, timeZone)}
            </Typography.Text>
          </Flex>
          <Typography.Paragraph
            type="secondary"
            style={{ marginTop: 4, marginBottom: 0, paddingInlineStart: 15 }}
          >
            {item.reason}
          </Typography.Paragraph>
        </div>
      ))}
    </Flex>
  )
}
