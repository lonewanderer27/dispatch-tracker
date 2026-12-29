import { Card, DatePicker, Flex, Segmented, Select, Typography } from 'antd'
import dayjs from 'dayjs'
import '@/features/dashboard/components/DashboardFilterBar.css'
import {
  DASHBOARD_PERIOD_KEYS,
  DASHBOARD_PERIOD_LABELS,
  formatComparisonCaption,
  type DashboardPeriodKey,
  type DashboardQuery,
  type ResolvedDateWindow,
} from '@/features/dashboard/utils/dashboardPeriod'

interface Props {
  query: DashboardQuery
  window: ResolvedDateWindow
  onChange: (next: DashboardQuery) => void
}

const DATE_FORMAT = 'YYYY-MM-DD'
const PERIOD_OPTIONS = DASHBOARD_PERIOD_KEYS.map((key) => ({
  value: key,
  label: DASHBOARD_PERIOD_LABELS[key],
}))

/** URL-synced dashboard period toggle (Segmented on wide screens, Select on phones) + comparison label. */
export function DashboardFilterBar({ query, window, onChange }: Props) {
  const choosePeriod = (period: DashboardPeriodKey) => {
    if (period === 'custom') {
      onChange({
        period: 'custom',
        dateFrom: query.dateFrom ?? window.dateFrom,
        dateTo: query.dateTo ?? window.dateTo,
      })
      return
    }
    onChange({ period, dateFrom: null, dateTo: null })
  }

  return (
    <Card size="small" style={{ marginBottom: 16 }} styles={{ body: { padding: '10px 12px' } }}>
      <Flex justify="space-between" align="center" wrap gap={8}>
        <Flex wrap gap="small" align="center" style={{ maxWidth: '100%' }}>
          <div className="dashboard-dates-wide" style={{ maxWidth: '100%', overflowX: 'auto' }}>
            <Segmented<DashboardPeriodKey>
              aria-label="Dashboard period"
              value={query.period}
              options={PERIOD_OPTIONS}
              onChange={choosePeriod}
            />
          </div>
          <Select<DashboardPeriodKey>
            className="dashboard-dates-narrow"
            aria-label="Dashboard period"
            value={query.period}
            options={PERIOD_OPTIONS}
            style={{ width: '100%' }}
            onChange={choosePeriod}
          />
          {query.period === 'custom' && (
            <DatePicker.RangePicker
              aria-label="Custom dashboard date range"
              allowClear={false}
              classNames={{ popup: { root: 'dashboard-range-popup' } }}
              value={[
                dayjs(query.dateFrom ?? window.dateFrom),
                dayjs(query.dateTo ?? window.dateTo),
              ]}
              onChange={(dates) => {
                const dateFrom = dates?.[0]?.format(DATE_FORMAT) ?? null
                const dateTo = dates?.[1]?.format(DATE_FORMAT) ?? null
                if (dateFrom && dateTo) {
                  onChange({ period: 'custom', dateFrom, dateTo })
                }
              }}
            />
          )}
        </Flex>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {formatComparisonCaption(window)}
        </Typography.Text>
      </Flex>
    </Card>
  )
}
