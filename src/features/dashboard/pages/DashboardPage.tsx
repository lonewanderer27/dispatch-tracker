import { Typography } from 'antd'
import { DashboardBreakdownCharts } from '@/features/dashboard/components/DashboardBreakdownCharts'
import { DashboardFilterBar } from '@/features/dashboard/components/DashboardFilterBar'
import { DashboardKpiRow } from '@/features/dashboard/components/DashboardKpiRow'
import { DashboardPulseCharts } from '@/features/dashboard/components/DashboardPulseCharts'
import { DashboardWorklists } from '@/features/dashboard/components/DashboardWorklists'
import { useDashboardUrlQuery } from '@/features/dashboard/hooks/useDashboardUrlQuery'

const SECTION_LABEL_STYLE = {
  display: 'block',
  fontSize: 12,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  marginBottom: 8,
} as const

export function DashboardPage() {
  const { query, window, timeZone, setQuery } = useDashboardUrlQuery()

  return (
    <div>
      <DashboardFilterBar query={query} window={window} onChange={setQuery} />
      <DashboardKpiRow window={window} timeZone={timeZone} />
      <Typography.Text type="secondary" strong style={SECTION_LABEL_STYLE}>
        Action queue
      </Typography.Text>
      <DashboardWorklists timeZone={timeZone} />
      <Typography.Text type="secondary" strong style={SECTION_LABEL_STYLE}>
        Operations &amp; cash flow
      </Typography.Text>
      <DashboardPulseCharts window={window} timeZone={timeZone} />
      <DashboardBreakdownCharts window={window} timeZone={timeZone} />
    </div>
  )
}
