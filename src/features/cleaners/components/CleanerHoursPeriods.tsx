import { Flex, Tag, Typography, theme } from 'antd'
import {
  formatEffectivePeriod,
  formatHoursLabel,
  periodStatus,
  sortCleanerHours,
} from '@/features/cleaners/utils/cleanerHours'
import type { CleanerHoursSummary } from '@/types/db'

const STATUS_TAG: Record<'current' | 'upcoming' | 'past', { color?: string; label: string }> = {
  current: { color: 'green', label: 'Current' },
  upcoming: { color: 'blue', label: 'Upcoming' },
  past: { label: 'Past' },
}

interface Props {
  periods: readonly CleanerHoursSummary[]
  todayIso: string
}

/** Displays a cleaner's recorded capacity periods sorted chronologically with status badges. */
export function CleanerHoursPeriods({ periods, todayIso }: Props) {
  const { token } = theme.useToken()
  if (periods.length === 0) return null
  const sorted = sortCleanerHours(periods)

  return (
    <Flex vertical style={{ marginBottom: 16 }}>
      <Typography.Text type="secondary" style={{ fontSize: 12, marginBottom: 4 }}>
        Recorded periods
      </Typography.Text>
      {sorted.map((entry, index) => {
        const status = periodStatus(entry.effective_period, todayIso)
        const badge = status ? STATUS_TAG[status] : null
        return (
          <Flex
            key={entry.id}
            justify="space-between"
            align="center"
            gap={8}
            style={{
              padding: '6px 0',
              borderTop: index === 0 ? undefined : `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <Typography.Text type={status === 'past' ? 'secondary' : undefined}>
              {formatEffectivePeriod(entry.effective_period)}
            </Typography.Text>
            <Flex align="center" gap={8}>
              {badge && (
                <Tag bordered={false} color={badge.color} style={{ marginInlineEnd: 0 }}>
                  {badge.label}
                </Tag>
              )}
              <Typography.Text strong style={{ minWidth: 48, textAlign: 'right' }}>
                {formatHoursLabel(entry.hours)}
              </Typography.Text>
            </Flex>
          </Flex>
        )
      })}
    </Flex>
  )
}
