import { Flex, Tag, Typography } from 'antd'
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
  if (periods.length === 0) return null
  const sorted = sortCleanerHours(periods)

  return (
    <Flex
      vertical
      gap={6}
      style={{
        marginBottom: 16,
        padding: '8px 12px',
        borderRadius: 6,
        border: '1px solid var(--ant-color-border-secondary, #f0f0f0)',
      }}
    >
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Recorded periods
      </Typography.Text>
      {sorted.map((entry) => {
        const status = periodStatus(entry.effective_period, todayIso)
        const badge = status ? STATUS_TAG[status] : null
        return (
          <Flex key={entry.id} justify="space-between" align="center" gap={8}>
            <Typography.Text type={status === 'past' ? 'secondary' : undefined}>
              {formatEffectivePeriod(entry.effective_period)}
            </Typography.Text>
            <Flex align="center" gap={6}>
              {badge && <Tag color={badge.color}>{badge.label}</Tag>}
              <Typography.Text strong>{formatHoursLabel(entry.hours)}</Typography.Text>
            </Flex>
          </Flex>
        )
      })}
    </Flex>
  )
}
